import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb } from "@/lib/db/test-harness";
import type { AppDatabase } from "@/lib/db/rls";
import { pilotApplications } from "@/lib/db/schema";
import { FIELD } from "./application-options";
import {
  MIN_FILL_MS,
  PILOT_APPLICATION_RETENTION_DAYS,
  looksAutomated,
  normalizeWebsite,
  parsePilotApplication,
  savePilotApplication,
  sweepExpiredPilotApplications,
  type PilotApplication,
} from "./application";

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  }
  return data;
}

const VALID = {
  [FIELD.companyName]: "Acme AI",
  [FIELD.website]: "acme-ai.com",
  [FIELD.email]: "Ops@Acme-AI.com",
  [FIELD.interest]: ["pilot_profile", "pricing"],
  [FIELD.consent]: "on",
};

describe("normalizeWebsite", () => {
  it("accepts a public site, with or without a scheme, and stores https without query or fragment", () => {
    expect(normalizeWebsite("acme-ai.com")).toEqual({ url: "https://acme-ai.com", host: "acme-ai.com" });
    expect(normalizeWebsite("http://WWW.Acme-AI.com/product?ref=x#top")).toEqual({
      url: "https://www.acme-ai.com/product",
      host: "acme-ai.com",
    });
  });

  it("rejects anything that isn't a public website", () => {
    for (const input of [
      "",
      "localhost",
      "https://localhost:3000",
      "http://10.0.0.1",
      "https://[::1]/",
      "ftp://acme-ai.com",
      "javascript:alert(1)",
      "https://user:pass@acme-ai.com",
      "https://intranet",
      "https://app.internal",
      "https://notes.example",
      `https://${"a".repeat(2050)}.com`,
    ]) {
      expect(normalizeWebsite(input), input).toBeNull();
    }
  });
});

describe("parsePilotApplication", () => {
  it("normalizes a valid request", () => {
    const result = parsePilotApplication(form({ ...VALID, [FIELD.contactName]: "  Kim \n Lee ", [FIELD.productCategory]: "meeting_notes" }));
    expect(result).toEqual({
      ok: true,
      application: {
        companyName: "Acme AI",
        websiteUrl: "https://acme-ai.com",
        websiteHost: "acme-ai.com",
        workEmail: "Ops@Acme-AI.com",
        emailNormalized: "ops@acme-ai.com",
        contactName: "Kim Lee",
        contactRole: null,
        productCategory: "meeting_notes",
        painFrequency: null,
        painNote: null,
        interests: ["pilot_profile", "pricing"],
      } satisfies PilotApplication,
    });
  });

  it("reports each missing or invalid field, and keeps what was entered", () => {
    const result = parsePilotApplication(
      form({
        [FIELD.companyName]: "A",
        [FIELD.website]: "localhost",
        [FIELD.email]: "not-an-email",
        [FIELD.productCategory]: "crypto",
        [FIELD.painNote]: "x".repeat(281),
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.fieldErrors).sort()).toEqual(
      ["companyName", "consent", "email", "interest", "painNote", "productCategory", "website"].sort(),
    );
    expect(result.fieldErrors.consent).toMatch(/permission to email you/);
    expect(result.values.companyName).toBe("A");
    expect(result.values).not.toHaveProperty(FIELD.honeypot);
  });

  it("requires consent and at least one interest", () => {
    const noConsent = parsePilotApplication(form({ ...VALID, [FIELD.consent]: "" }));
    const noInterest = parsePilotApplication(form({ ...VALID, [FIELD.interest]: [] }));
    expect(noConsent.ok).toBe(false);
    if (!noConsent.ok) expect(noConsent.fieldErrors.consent).toMatch(/permission to email you/);
    expect(noInterest.ok).toBe(false);
    if (!noInterest.ok) expect(noInterest.fieldErrors.interest).toBe("Choose at least one option.");
  });

  it("rejects unknown interests rather than storing them", () => {
    const result = parsePilotApplication(form({ ...VALID, [FIELD.interest]: ["pilot_profile", "free_money"] }));
    expect(result.ok).toBe(false);
  });

  it("strips control characters from free text", () => {
    const result = parsePilotApplication(form({ ...VALID, [FIELD.painNote]: "Security\u0000 review\u0007 every week" }));
    expect(result.ok && result.application.painNote).toBe("Security review every week");
  });
});

describe("looksAutomated", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  const startedAt = (ms: number) => String(now.getTime() - ms);

  it("passes a person who took a few seconds", () => {
    expect(looksAutomated(form({ ...VALID, [FIELD.startedAt]: startedAt(MIN_FILL_MS + 1) }), now)).toBe(false);
  });

  it("catches a filled honeypot, an instant post, and a missing or forged start time", () => {
    expect(looksAutomated(form({ [FIELD.honeypot]: "555-0100", [FIELD.startedAt]: startedAt(60_000) }), now)).toBe(true);
    expect(looksAutomated(form({ [FIELD.startedAt]: startedAt(500) }), now)).toBe(true);
    expect(looksAutomated(form({}), now)).toBe(true);
    expect(looksAutomated(form({ [FIELD.startedAt]: "soon" }), now)).toBe(true);
  });
});

describe("savePilotApplication (PGlite)", () => {
  let client: PGlite;
  let db: AppDatabase;
  const NOW = new Date("2026-12-16T12:00:00Z");

  beforeEach(async () => {
    ({ client, db } = await createTestDb());
  });

  afterEach(async () => {
    await client.close();
  });

  const app = (overrides: Partial<PilotApplication> = {}): PilotApplication => {
    const parsed = parsePilotApplication(form(VALID));
    if (!parsed.ok) throw new Error("fixture invalid");
    return { ...parsed.application, ...overrides };
  };

  it("saves a new request with consent recorded", async () => {
    expect(await savePilotApplication(db, app(), NOW)).toEqual({ isNew: true });
    const [row] = await db.select().from(pilotApplications);
    expect(row).toMatchObject({
      companyName: "Acme AI",
      websiteHost: "acme-ai.com",
      emailNormalized: "ops@acme-ai.com",
      interestPilotProfile: true,
      interestBadge: false,
      interestPricing: true,
      consentToContact: true,
      submissionCount: 1,
    });
    expect(row.consentedAt.toISOString()).toBe(NOW.toISOString());
  });

  it("updates a repeat request from the same email for the same site, and counts it", async () => {
    await savePilotApplication(db, app(), NOW);
    const later = new Date(NOW.getTime() + 60_000);
    expect(await savePilotApplication(db, app({ companyName: "Acme AI Inc.", workEmail: "OPS@acme-ai.com", interests: ["badge"] }), later)).toEqual({
      isNew: false,
    });
    const rows = await db.select().from(pilotApplications);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ companyName: "Acme AI Inc.", submissionCount: 2, interestBadge: true, interestPilotProfile: false });
    expect(rows[0].firstSubmittedAt.toISOString()).toBe(NOW.toISOString());
    expect(rows[0].lastSubmittedAt.toISOString()).toBe(later.toISOString());
  });

  it("keeps separate rows for a different website", async () => {
    await savePilotApplication(db, app(), NOW);
    await savePilotApplication(db, app({ websiteHost: "acme-notes.com", websiteUrl: "https://acme-notes.com" }), NOW);
    expect(await db.select().from(pilotApplications)).toHaveLength(2);
  });

  it("deletes requests a year after their last submission, and only those", async () => {
    const old = new Date(NOW.getTime() - (PILOT_APPLICATION_RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000);
    await savePilotApplication(db, app({ websiteHost: "old.com", websiteUrl: "https://old.com" }), old);
    await savePilotApplication(db, app(), NOW);
    expect(await sweepExpiredPilotApplications(db, NOW)).toBe(1);
    const rows = await db.select().from(pilotApplications);
    expect(rows.map((r) => r.websiteHost)).toEqual(["acme-ai.com"]);
  });
});
