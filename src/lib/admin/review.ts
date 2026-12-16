import "server-only";
import { eq, sql } from "drizzle-orm";
import { pilotApplicationReviews, pilotApplications } from "@/lib/db/schema";
import type { AppDatabase } from "@/lib/db/rls";
import type { CommercialSignal, ContactStatus } from "./review-options";

/** Server-side reads and writes for pilot_application_reviews. Callers check access first. */

export type ApplicationReview = {
  contactStatus: ContactStatus;
  notes: string | null;
  signals: Record<CommercialSignal, Date | null>;
  updatedAt: Date | null;
};

const SIGNAL_COLUMN = {
  profile_publish_consent: pilotApplicationReviews.profilePublishConsentAt,
  verbal_willingness_to_pay: pilotApplicationReviews.verbalWillingnessToPayAt,
  written_commitment: pilotApplicationReviews.writtenCommitmentAt,
  payment_received: pilotApplicationReviews.paymentReceivedAt,
} as const;

const SIGNAL_FIELD = {
  profile_publish_consent: "profilePublishConsentAt",
  verbal_willingness_to_pay: "verbalWillingnessToPayAt",
  written_commitment: "writtenCommitmentAt",
  payment_received: "paymentReceivedAt",
} as const satisfies Record<CommercialSignal, keyof typeof pilotApplicationReviews.$inferInsert>;

export const EMPTY_REVIEW: ApplicationReview = {
  contactStatus: "not_contacted",
  notes: null,
  signals: { profile_publish_consent: null, verbal_willingness_to_pay: null, written_commitment: null, payment_received: null },
  updatedAt: null,
};

export async function getReview(db: AppDatabase, applicationId: string): Promise<ApplicationReview> {
  const [row] = await db
    .select()
    .from(pilotApplicationReviews)
    .where(eq(pilotApplicationReviews.applicationId, applicationId))
    .limit(1);
  if (!row) return EMPTY_REVIEW;
  return {
    contactStatus: row.contactStatus as ContactStatus,
    notes: row.notes,
    signals: {
      profile_publish_consent: row.profilePublishConsentAt,
      verbal_willingness_to_pay: row.verbalWillingnessToPayAt,
      written_commitment: row.writtenCommitmentAt,
      payment_received: row.paymentReceivedAt,
    },
    updatedAt: row.updatedAt,
  };
}

export async function applicationExists(db: AppDatabase, applicationId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: pilotApplications.id })
    .from(pilotApplications)
    .where(eq(pilotApplications.id, applicationId))
    .limit(1);
  return Boolean(row);
}

type ReviewPatch = Partial<Pick<typeof pilotApplicationReviews.$inferInsert, "contactStatus" | "notes">> &
  Partial<Record<(typeof SIGNAL_FIELD)[CommercialSignal], Date | null>>;

/** Creates the review row on first change, or updates it. */
export async function upsertReview(db: AppDatabase, applicationId: string, actorId: string, patch: ReviewPatch, now: Date) {
  const set = { ...patch, updatedAt: now, updatedBy: actorId };
  await db
    .insert(pilotApplicationReviews)
    .values({ applicationId, ...set })
    .onConflictDoUpdate({ target: pilotApplicationReviews.applicationId, set });
}

export function signalPatch(signal: CommercialSignal, recorded: boolean, now: Date): ReviewPatch {
  return { [SIGNAL_FIELD[signal]]: recorded ? now : null };
}

/** Totals for the overview: each contact status and each signal counted on its own. */
export async function reviewTotals(db: AppDatabase): Promise<{
  byStatus: Record<ContactStatus, number>;
  bySignal: Record<CommercialSignal, number>;
}> {
  const [statusRows, [signals]] = await Promise.all([
    db
      .select({ status: pilotApplicationReviews.contactStatus, n: sql<number>`count(*)::int` })
      .from(pilotApplicationReviews)
      .groupBy(pilotApplicationReviews.contactStatus),
    db
      .select({
        profile_publish_consent: sql<number>`count(${SIGNAL_COLUMN.profile_publish_consent})::int`,
        verbal_willingness_to_pay: sql<number>`count(${SIGNAL_COLUMN.verbal_willingness_to_pay})::int`,
        written_commitment: sql<number>`count(${SIGNAL_COLUMN.written_commitment})::int`,
        payment_received: sql<number>`count(${SIGNAL_COLUMN.payment_received})::int`,
      })
      .from(pilotApplicationReviews),
  ]);
  const [{ n: applications } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(pilotApplications);
  const reviewed = statusRows.reduce((sum, row) => sum + row.n, 0);
  const byStatus = {
    not_contacted: applications - reviewed,
    contacted: 0,
    replied: 0,
    call_held: 0,
    declined: 0,
  } as Record<ContactStatus, number>;
  for (const row of statusRows) byStatus[row.status as ContactStatus] += row.n;
  return { byStatus, bySignal: signals };
}
