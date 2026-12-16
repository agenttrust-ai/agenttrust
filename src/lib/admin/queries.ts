import "server-only";
import { count, desc, eq, gte } from "drizzle-orm";
import { adminAuditLog, pilotApplicationReviews, pilotApplications, pilotFunnelDaily } from "@/lib/db/schema";
import { withDbErrorNormalization, type AppDatabase } from "@/lib/db/rls";
import { FUNNEL_EVENTS, type FunnelEvent } from "@/lib/pilot/funnel-events";
import { funnelDay } from "@/lib/pilot/funnel";
import { maskEmail } from "./roles";

/**
 * Read-only admin queries. Every caller must have passed requireAdmin with
 * the right role first; nothing here checks. The full work email never
 * leaves this module — lists and details carry a masked copy, and only the
 * audited reveal action (admin role) reads the real one.
 */

export type ApplicationSummary = {
  id: string;
  companyName: string;
  websiteHost: string;
  emailMasked: string;
  productCategory: string | null;
  interests: { pilotProfile: boolean; badge: boolean; pricing: boolean };
  submissionCount: number;
  firstSubmittedAt: Date;
  lastSubmittedAt: Date;
};

export type ApplicationDetail = ApplicationSummary & {
  websiteUrl: string;
  contactName: string | null;
  contactRole: string | null;
  painFrequency: string | null;
  painNote: string | null;
  consentedAt: Date;
};

const t = pilotApplications;
const summaryColumns = {
  id: t.id,
  companyName: t.companyName,
  websiteHost: t.websiteHost,
  workEmail: t.workEmail,
  productCategory: t.productCategory,
  interestPilotProfile: t.interestPilotProfile,
  interestBadge: t.interestBadge,
  interestPricing: t.interestPricing,
  submissionCount: t.submissionCount,
  firstSubmittedAt: t.firstSubmittedAt,
  lastSubmittedAt: t.lastSubmittedAt,
};

type SummaryRow = Pick<typeof pilotApplications.$inferSelect, keyof typeof summaryColumns>;

function toSummary(row: SummaryRow): ApplicationSummary {
  return {
    id: row.id,
    companyName: row.companyName,
    websiteHost: row.websiteHost,
    emailMasked: maskEmail(row.workEmail),
    productCategory: row.productCategory,
    interests: { pilotProfile: row.interestPilotProfile, badge: row.interestBadge, pricing: row.interestPricing },
    submissionCount: row.submissionCount,
    firstSubmittedAt: row.firstSubmittedAt,
    lastSubmittedAt: row.lastSubmittedAt,
  };
}

export async function listApplications(
  db: AppDatabase,
  limit = 200,
): Promise<(ApplicationSummary & { contactStatus: string })[]> {
  const rows = await withDbErrorNormalization(() =>
    db
      .select({ ...summaryColumns, contactStatus: pilotApplicationReviews.contactStatus })
      .from(t)
      .leftJoin(pilotApplicationReviews, eq(pilotApplicationReviews.applicationId, t.id))
      .orderBy(desc(t.lastSubmittedAt))
      .limit(limit),
  );
  return rows.map((row) => ({ ...toSummary(row), contactStatus: row.contactStatus ?? "not_contacted" }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getApplication(db: AppDatabase, id: string): Promise<ApplicationDetail | null> {
  if (!UUID.test(id)) return null;
  const [row] = await withDbErrorNormalization(() =>
    db
      .select({
        ...summaryColumns,
        websiteUrl: t.websiteUrl,
        contactName: t.contactName,
        contactRole: t.contactRole,
        painFrequency: t.painFrequency,
        painNote: t.painNote,
        consentedAt: t.consentedAt,
      })
      .from(t)
      .where(eq(t.id, id))
      .limit(1),
  );
  if (!row) return null;
  return {
    ...toSummary(row),
    websiteUrl: row.websiteUrl,
    contactName: row.contactName,
    contactRole: row.contactRole,
    painFrequency: row.painFrequency,
    painNote: row.painNote,
    consentedAt: row.consentedAt,
  };
}

export type FunnelDayRow = { day: string } & Record<FunnelEvent, number>;

/** The last `days` UTC days of funnel totals, newest first, zero-filled. Each event stays its own column. */
export async function funnelByDay(db: AppDatabase, days: number, now: Date = new Date()): Promise<FunnelDayRow[]> {
  const from = funnelDay(new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000));
  const rows = await withDbErrorNormalization(() =>
    db.select().from(pilotFunnelDaily).where(gte(pilotFunnelDaily.day, from)),
  );
  const result: FunnelDayRow[] = [];
  for (let i = 0; i < days; i++) {
    const day = funnelDay(new Date(now.getTime() - i * 24 * 60 * 60 * 1000));
    const empty = Object.fromEntries(FUNNEL_EVENTS.map((e) => [e, 0])) as Record<FunnelEvent, number>;
    result.push({ day, ...empty });
  }
  for (const row of rows) {
    const target = result.find((r) => r.day === row.day);
    if (target && (FUNNEL_EVENTS as readonly string[]).includes(row.event)) target[row.event as FunnelEvent] = row.count;
  }
  return result;
}

export async function applicationTotals(db: AppDatabase, now: Date = new Date()): Promise<{ total: number; lastSevenDays: number }> {
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [[all], [recent]] = await withDbErrorNormalization(() =>
    Promise.all([
      db.select({ n: count() }).from(t),
      db.select({ n: count() }).from(t).where(gte(t.firstSubmittedAt, weekAgo)),
    ]),
  );
  return { total: all?.n ?? 0, lastSevenDays: recent?.n ?? 0 };
}

export type AuditEntry = {
  occurredAt: Date;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: unknown;
};

export async function listAuditEntries(db: AppDatabase, limit = 200): Promise<AuditEntry[]> {
  return withDbErrorNormalization(() =>
    db
      .select({
        occurredAt: adminAuditLog.occurredAt,
        actorId: adminAuditLog.actorId,
        actorRole: adminAuditLog.actorRole,
        action: adminAuditLog.action,
        targetType: adminAuditLog.targetType,
        targetId: adminAuditLog.targetId,
        details: adminAuditLog.details,
      })
      .from(adminAuditLog)
      .orderBy(desc(adminAuditLog.occurredAt))
      .limit(limit),
  );
}
