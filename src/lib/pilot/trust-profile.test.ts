import { describe, expect, it } from "vitest";
import { SAMPLE_TRUST_PROFILE } from "./sample-profile";
import {
  EVIDENCE_LABELS,
  EVIDENCE_STATUSES,
  findProhibitedClaims,
  isReservedExampleDomain,
  PILOT_PRICING_COPY,
  summarizeEvidence,
  validateTrustProfile,
  type TrustProfile,
  type TrustProfileItem,
} from "./trust-profile";

const item = (over: Partial<TrustProfileItem> = {}): TrustProfileItem => ({
  id: "x",
  topic: "Data retention",
  claim: "Data is kept for 30 days.",
  status: "self_reported",
  reviewedOn: "2026-12-01",
  ...over,
});

const profile = (items: TrustProfileItem[], over: Partial<TrustProfile> = {}): TrustProfile => ({
  company: "Example Co",
  product: "Example",
  domain: "app.example",
  summary: "A fictional product.",
  isDemonstration: true,
  reviewedOn: "2026-12-14",
  items,
  ...over,
});

describe("evidence labels", () => {
  it("uses exactly the five approved labels, in order", () => {
    expect(EVIDENCE_STATUSES.map((s) => EVIDENCE_LABELS[s].label)).toEqual([
      "Domain Ownership Verified",
      "Self-reported",
      "Observed",
      "Evidence Reviewed",
      "Not provided",
    ]);
  });

  it("says domain ownership is not about security, and never uses a positive tone", () => {
    const domain = EVIDENCE_LABELS.domain_ownership_verified;
    expect(domain.limit).toMatch(/nothing about the product's security/);
    for (const s of EVIDENCE_STATUSES) expect(EVIDENCE_LABELS[s].tone).not.toBe("positive");
  });

  it("explains every label's limit without overclaiming", () => {
    for (const s of EVIDENCE_STATUSES) {
      const { meaning, limit } = EVIDENCE_LABELS[s];
      expect(meaning.length).toBeGreaterThan(0);
      expect(limit.length).toBeGreaterThan(0);
      expect(findProhibitedClaims(`${meaning} ${limit}`)).toEqual([]);
    }
  });
});

describe("findProhibitedClaims", () => {
  it.each([
    "This vendor is certified.",
    "SOC 2 certification included.",
    "Your data is guaranteed private.",
    "The product is safe to use.",
    "Our platform is fully secure.",
    "We are fully compliant with GDPR.",
    "Independently audited every year.",
    "Endorsed by AgentTrust.",
    "Trusted by AgentTrust.",
  ])("flags %j", (text) => {
    expect(findProhibitedClaims(text).length).toBeGreaterThan(0);
  });

  it.each([
    "A Trust Profile is not a security certification, audit, endorsement or guarantee.",
    "This does not mean the product is secure.",
    "Reading a document is not an audit.",
    "Data is kept for 30 days.",
    "Security contact published at security.txt.",
  ])("allows %j", (text) => {
    expect(findProhibitedClaims(text)).toEqual([]);
  });
});

describe("isReservedExampleDomain", () => {
  it.each(["notes.example", "example.com", "app.example.org", "EXAMPLE.NET."])("accepts %s", (d) => {
    expect(isReservedExampleDomain(d)).toBe(true);
  });
  it.each(["notes.ai", "example.co", "myexample.com", "example.com.evil.io"])("rejects %s", (d) => {
    expect(isReservedExampleDomain(d)).toBe(false);
  });
});

describe("validateTrustProfile", () => {
  it("accepts the sample profile", () => {
    expect(validateTrustProfile(SAMPLE_TRUST_PROFILE)).toEqual({ ok: true, errors: [] });
  });

  it("requires a source for Observed, Evidence Reviewed and Domain Ownership Verified", () => {
    for (const status of ["observed", "evidence_reviewed"] as const) {
      const r = validateTrustProfile(profile([item({ status })]));
      expect(r.errors.join()).toMatch(/needs a source/);
    }
    const r = validateTrustProfile(profile([item({ id: "d", kind: "domain", status: "domain_ownership_verified" })]));
    expect(r.errors.join()).toMatch(/needs a source/);
  });

  it("allows Domain Ownership Verified only on the domain item", () => {
    const r = validateTrustProfile(
      profile([item({ status: "domain_ownership_verified", source: { label: "DNS TXT record" } })]),
    );
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/only for the domain item/);
  });

  it("rejects a Not provided item that cites a source", () => {
    const r = validateTrustProfile(profile([item({ status: "not_provided", source: { label: "x" } })]));
    expect(r.errors.join()).toMatch(/cannot cite a source/);
  });

  it("rejects invalid or future review dates", () => {
    expect(validateTrustProfile(profile([item({ reviewedOn: "2026-13-01" })])).ok).toBe(false);
    expect(validateTrustProfile(profile([item({ reviewedOn: "2026-12-20" })])).errors.join()).toMatch(
      /after the profile's review date/,
    );
    expect(validateTrustProfile(profile([item()], { reviewedOn: "Dec 14" })).ok).toBe(false);
  });

  it("requires a demonstration to use a reserved example domain", () => {
    const r = validateTrustProfile(profile([item()], { domain: "real-startup.ai" }));
    expect(r.errors.join()).toMatch(/reserved example domain/);
    expect(validateTrustProfile(profile([item()], { domain: "real-startup.ai", isDemonstration: false })).ok).toBe(true);
  });

  it("rejects duplicate ids, unknown labels, empty profiles and prohibited wording", () => {
    expect(validateTrustProfile(profile([item(), item()])).errors.join()).toMatch(/duplicate id/);
    expect(
      validateTrustProfile(profile([item({ status: "certified" as unknown as TrustProfileItem["status"] })])).ok,
    ).toBe(false);
    expect(validateTrustProfile(profile([])).errors.join()).toMatch(/no items/);
    expect(validateTrustProfile(profile([item({ claim: "The product is fully secure." })])).errors.join()).toMatch(
      /prohibited wording "secure"/,
    );
    expect(validateTrustProfile(profile([item()], { summary: "A certified vendor." })).ok).toBe(false);
  });
});

describe("summarizeEvidence", () => {
  it("counts every label in legend order", () => {
    expect(summarizeEvidence(SAMPLE_TRUST_PROFILE)).toEqual([
      { status: "domain_ownership_verified", count: 1 },
      { status: "self_reported", count: 1 },
      { status: "observed", count: 2 },
      { status: "evidence_reviewed", count: 1 },
      { status: "not_provided", count: 1 },
    ]);
  });
});

describe("sample profile", () => {
  it("is a fictional demonstration on a reserved domain, using every label", () => {
    expect(SAMPLE_TRUST_PROFILE.isDemonstration).toBe(true);
    expect(isReservedExampleDomain(SAMPLE_TRUST_PROFILE.domain)).toBe(true);
    expect(new Set(SAMPLE_TRUST_PROFILE.items.map((i) => i.status))).toEqual(new Set(EVIDENCE_STATUSES));
  });

  it("marks every source as illustrative", () => {
    for (const i of SAMPLE_TRUST_PROFILE.items)
      if (i.source) expect(i.source.label).toMatch(/\(illustrative\)$/);
  });
});

describe("pilot pricing copy", () => {
  it("is exactly the approved sentence", () => {
    expect(PILOT_PRICING_COPY).toBe(
      "Free pilot. Proposed pricing after the pilot: $29/month. No payment required during the pilot.",
    );
  });
});
