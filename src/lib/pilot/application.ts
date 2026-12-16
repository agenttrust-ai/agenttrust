import "server-only";
import { isIP } from "node:net";
import { lt, sql } from "drizzle-orm";
import { z } from "zod";
import { pilotApplications } from "@/lib/db/schema";
import type { AppDatabase } from "@/lib/db/rls";
import type { ScopedRateLimit } from "@/lib/api/anonymous-rate-limit";
import {
  FIELD,
  INTERESTS,
  LIMITS,
  PAIN_FREQUENCIES,
  PRODUCT_CATEGORIES,
  type Interest,
  type PainFrequency,
  type PilotFormField,
  type ProductCategory,
} from "./application-options";

/** A request is deleted this long after its last submission (see the privacy policy). */
export const PILOT_APPLICATION_RETENTION_DAYS = 365;

/** A person types for longer than this; a script usually doesn't. */
export const MIN_FILL_MS = 2_500;

export const FORM_RATE_LIMIT: ScopedRateLimit = { scope: "pilot-form", perIp: 3, scopeWide: 30 };

export type PilotApplication = {
  companyName: string;
  websiteUrl: string;
  websiteHost: string;
  workEmail: string;
  emailNormalized: string;
  contactName: string | null;
  contactRole: string | null;
  productCategory: ProductCategory | null;
  painFrequency: PainFrequency | null;
  painNote: string | null;
  interests: Interest[];
};

const RESERVED_SUFFIX = /(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/;

/**
 * A vendor's public website: https, a real public hostname, no credentials.
 * Stored without query or fragment. The host (without "www.") identifies
 * the product for duplicate requests.
 */
export function normalizeWebsite(input: string): { url: string; host: string } | null {
  let raw = input.trim();
  if (!raw || raw.length > LIMITS.websiteUrl) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname.includes(".") || hostname.startsWith("[") || isIP(hostname) || RESERVED_SUFFIX.test(hostname)) {
    return null;
  }
  const path = url.pathname === "/" ? "" : url.pathname;
  return { url: `https://${hostname}${path}`.slice(0, LIMITS.websiteUrl), host: hostname.replace(/^www\./, "") };
}

/** Single-line free text: control characters removed, whitespace collapsed. */
function cleanLine(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim() : "";
}

const optionalLine = (max: number, label: string) =>
  z.string().max(max, { error: `${label} can be at most ${max} characters.` }).transform((v) => v || null);

const schema = z.object({
  companyName: z
    .string()
    .min(LIMITS.companyName.min, { error: "Enter your company's name." })
    .max(LIMITS.companyName.max, { error: `Company name can be at most ${LIMITS.companyName.max} characters.` }),
  website: z.string().min(1, { error: "Enter your product's website." }),
  email: z
    .string()
    .min(1, { error: "Enter your work email." })
    .max(LIMITS.email, { error: "That email address is too long." })
    .pipe(z.email({ error: "Enter a valid email address." })),
  contactName: optionalLine(LIMITS.contactName, "Name"),
  contactRole: optionalLine(LIMITS.contactRole, "Role"),
  productCategory: z
    .enum(PRODUCT_CATEGORIES.map((c) => c.value) as [ProductCategory, ...ProductCategory[]], {
      error: "Choose a category from the list.",
    })
    .nullable(),
  painFrequency: z
    .enum(PAIN_FREQUENCIES.map((f) => f.value) as [PainFrequency, ...PainFrequency[]], {
      error: "Choose an answer from the list.",
    })
    .nullable(),
  painNote: optionalLine(LIMITS.painNote, "This note"),
  interest: z
    .array(z.enum(INTERESTS.map((i) => i.value) as [Interest, ...Interest[]]))
    .min(1, { error: "Choose at least one option." }),
  consent: z.literal(true, { error: "We need your permission to email you about the pilot." }),
});

export type ParseResult =
  | { ok: true; application: PilotApplication }
  | {
      ok: false;
      fieldErrors: Partial<Record<PilotFormField, string>>;
      values: Partial<Record<PilotFormField, string | string[]>>;
    };

/** What the visitor entered, cleaned, to refill the form. Never the honeypot or timing fields. */
export function readFormValues(form: FormData) {
  return {
    companyName: cleanLine(form.get(FIELD.companyName)),
    website: cleanLine(form.get(FIELD.website)),
    email: cleanLine(form.get(FIELD.email)),
    contactName: cleanLine(form.get(FIELD.contactName)),
    contactRole: cleanLine(form.get(FIELD.contactRole)),
    productCategory: cleanLine(form.get(FIELD.productCategory)),
    painFrequency: cleanLine(form.get(FIELD.painFrequency)),
    painNote: cleanLine(form.get(FIELD.painNote)),
    interest: [...new Set(form.getAll(FIELD.interest).map(cleanLine).filter(Boolean))],
  };
}

/** Validates and normalizes a submitted form. Never reads the honeypot or timing fields. */
export function parsePilotApplication(form: FormData): ParseResult {
  const values = readFormValues(form);
  const parsed = schema.safeParse({
    ...values,
    productCategory: values.productCategory || null,
    painFrequency: values.painFrequency || null,
    consent: form.get(FIELD.consent) === "on",
  });

  const fieldErrors: Partial<Record<PilotFormField, string>> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as PilotFormField;
      fieldErrors[key] ??= issue.message;
    }
  }
  const website = normalizeWebsite(values.website);
  if (values.website && !website) {
    fieldErrors.website = "Enter your product's public website, for example https://yourproduct.com.";
  }

  if (!parsed.success || !website) {
    return { ok: false, fieldErrors, values };
  }
  const data = parsed.data;
  return {
    ok: true,
    application: {
      companyName: data.companyName,
      websiteUrl: website.url,
      websiteHost: website.host,
      workEmail: data.email,
      emailNormalized: data.email.toLowerCase(),
      contactName: data.contactName,
      contactRole: data.contactRole,
      productCategory: data.productCategory,
      painFrequency: data.painFrequency,
      painNote: data.painNote,
      interests: data.interest,
    },
  };
}

/** When the form is shown (ms since epoch); compared with the submit time by `looksAutomated`. */
export function formShownAt(): number {
  return Date.now();
}

/** Bots fill the hidden field, or submit faster than a person can type. */
export function looksAutomated(form: FormData, now: Date): boolean {
  if (cleanLine(form.get(FIELD.honeypot))) return true;
  const startedAt = Number(form.get(FIELD.startedAt));
  if (!Number.isFinite(startedAt) || startedAt <= 0) return true;
  return now.getTime() - startedAt < MIN_FILL_MS;
}

/**
 * Saves a request. A repeat from the same work email for the same website
 * updates the existing row (latest answers win) and bumps its count, so the
 * table holds one row per vendor contact. Returns whether it was new.
 */
export async function savePilotApplication(
  db: AppDatabase,
  application: PilotApplication,
  now: Date = new Date(),
): Promise<{ isNew: boolean }> {
  const t = pilotApplications;
  const interests = new Set(application.interests);
  const [row] = await db
    .insert(t)
    .values({
      companyName: application.companyName,
      websiteUrl: application.websiteUrl,
      websiteHost: application.websiteHost,
      workEmail: application.workEmail,
      emailNormalized: application.emailNormalized,
      contactName: application.contactName,
      contactRole: application.contactRole,
      productCategory: application.productCategory,
      painFrequency: application.painFrequency,
      painNote: application.painNote,
      interestPilotProfile: interests.has("pilot_profile"),
      interestBadge: interests.has("badge"),
      interestPricing: interests.has("pricing"),
      consentToContact: true,
      consentedAt: now,
      firstSubmittedAt: now,
      lastSubmittedAt: now,
    })
    .onConflictDoUpdate({
      target: [t.emailNormalized, t.websiteHost],
      set: {
        companyName: sql`excluded.company_name`,
        websiteUrl: sql`excluded.website_url`,
        workEmail: sql`excluded.work_email`,
        contactName: sql`excluded.contact_name`,
        contactRole: sql`excluded.contact_role`,
        productCategory: sql`excluded.product_category`,
        painFrequency: sql`excluded.pain_frequency`,
        painNote: sql`excluded.pain_note`,
        interestPilotProfile: sql`excluded.interest_pilot_profile`,
        interestBadge: sql`excluded.interest_badge`,
        interestPricing: sql`excluded.interest_pricing`,
        consentedAt: sql`excluded.consented_at`,
        lastSubmittedAt: sql`excluded.last_submitted_at`,
        submissionCount: sql`${t.submissionCount} + 1`,
      },
    })
    .returning({ submissionCount: t.submissionCount });
  return { isNew: row?.submissionCount === 1 };
}

/** Deletes requests whose last submission is older than the retention period. */
export async function sweepExpiredPilotApplications(db: AppDatabase, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - PILOT_APPLICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(pilotApplications)
    .where(lt(pilotApplications.lastSubmittedAt, cutoff))
    .returning({ id: pilotApplications.id });
  return deleted.length;
}
