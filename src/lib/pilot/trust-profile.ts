/**
 * Trust Profiles for the AI SaaS pilot (/pilot): what a vendor publishes
 * about itself, with every claim labelled by how AgentTrust knows it.
 *
 * Isolated from the agent-monitoring product: no database, no network, no
 * shared state. A label describes where a claim's evidence comes from —
 * never that a vendor is safe, secure, certified or compliant.
 */

/**
 * The pilot's pricing line, exactly as approved. Kept here rather than in the
 * page, since a Next.js page module may only export its page and metadata.
 */
export const PILOT_PRICING_COPY =
  "Free pilot. Proposed pricing after the pilot: $29/month. No payment required during the pilot.";

export type EvidenceStatus =
  | "domain_ownership_verified"
  | "self_reported"
  | "observed"
  | "evidence_reviewed"
  | "not_provided";

export type EvidenceTone = "info" | "caution" | "neutral";

/** Every label, in the order the legend shows them. */
export const EVIDENCE_STATUSES: EvidenceStatus[] = [
  "domain_ownership_verified",
  "self_reported",
  "observed",
  "evidence_reviewed",
  "not_provided",
];

/**
 * Customer-facing wording for each label. `meaning` is shown wherever the
 * label is explained; `limit` says what the label does not establish.
 */
export const EVIDENCE_LABELS: Record<
  EvidenceStatus,
  { label: string; meaning: string; limit: string; tone: EvidenceTone; requiresSource: boolean }
> = {
  domain_ownership_verified: {
    label: "Domain Ownership Verified",
    meaning: "The company proved it controls this domain by publishing a token we asked for.",
    limit: "It says nothing about the product's security, data handling or quality.",
    tone: "info",
    requiresSource: true,
  },
  self_reported: {
    label: "Self-reported",
    meaning: "The company told us this. We have not checked it.",
    limit: "Treat it as the company's own statement.",
    tone: "caution",
    requiresSource: false,
  },
  observed: {
    label: "Observed",
    meaning: "We saw this on a public source, cited here, on the review date shown.",
    limit: "It may have changed since, and a public page is not proof of practice.",
    tone: "neutral",
    requiresSource: true,
  },
  evidence_reviewed: {
    label: "Evidence Reviewed",
    meaning: "The company shared a document and we read it on the review date shown.",
    limit: "Reading a document is not an audit and does not confirm it is followed.",
    tone: "neutral",
    requiresSource: true,
  },
  not_provided: {
    label: "Not provided",
    meaning: "The company has not shared this information.",
    limit: "Missing information is not evidence either way.",
    tone: "neutral",
    requiresSource: false,
  },
};

export type EvidenceSource = {
  /** What the source is, e.g. "Public privacy policy" or "DNS TXT record". */
  label: string;
  /** Present for public sources; documents shared privately have none. */
  url?: string;
};

export type TrustProfileItem = {
  id: string;
  topic: string;
  claim: string;
  status: EvidenceStatus;
  /** ISO date (YYYY-MM-DD) the item was last reviewed. */
  reviewedOn: string;
  source?: EvidenceSource;
  /** Only the domain item may carry `domain_ownership_verified`. */
  kind?: "domain";
};

export type TrustProfile = {
  company: string;
  product: string;
  domain: string;
  summary: string;
  /** True for the fictional sample: every claim and state is illustrative. */
  isDemonstration: boolean;
  /** ISO date of the most recent review across the profile. */
  reviewedOn: string;
  items: TrustProfileItem[];
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Hostnames reserved for documentation (RFC 2606), so a demo can't name a real company. */
export function isReservedExampleDomain(domain: string): boolean {
  const host = domain.toLowerCase().replace(/\.$/, "");
  return (
    host === "example" ||
    host.endsWith(".example") ||
    ["example.com", "example.net", "example.org"].some((d) => host === d || host.endsWith(`.${d}`))
  );
}

/**
 * Phrases that would present a vendor as certified, guaranteed or proven
 * safe. A supporting check only: it catches common wording, not every way
 * to overclaim, so every profile still needs a human review.
 */
const PROHIBITED: { phrase: string; pattern: RegExp }[] = [
  { phrase: "certified", pattern: /\bcertif(?:ied|ication|ies|y)\b/i },
  { phrase: "guaranteed", pattern: /\bguarantee[sd]?\b/i },
  { phrase: "safe", pattern: /\b(?:is|are|100%|fully|proven|verified|totally)\s+safe\b|\bsafe\s+to\s+use\b/i },
  { phrase: "secure", pattern: /\b(?:is|are|fully|proven|verified|totally|100%)\s+secure\b/i },
  { phrase: "compliant", pattern: /\b(?:fully\s+)?compliant\b/i },
  { phrase: "audited", pattern: /\baudited\b/i },
  { phrase: "endorsed", pattern: /\bendorse[sd]?\b/i },
  { phrase: "trusted by AgentTrust", pattern: /\btrusted\s+by\s+agenttrust\b/i },
];

/** Negations that make a match a disclaimer, e.g. "not a security certification". */
const NEGATION = /\b(?:not|no|never|nor|without|isn't|aren't|doesn't|don't|cannot|can't)\b[^.;:]{0,80}$/i;

export type ProhibitedClaim = { phrase: string; excerpt: string };

export function findProhibitedClaims(text: string): ProhibitedClaim[] {
  const found: ProhibitedClaim[] = [];
  for (const { phrase, pattern } of PROHIBITED) {
    const global = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
    for (const match of text.matchAll(global)) {
      const before = text.slice(Math.max(0, match.index - 100), match.index);
      if (NEGATION.test(before)) continue;
      found.push({
        phrase,
        excerpt: text.slice(Math.max(0, match.index - 30), match.index + match[0].length + 30).trim(),
      });
    }
  }
  return found;
}

export type ValidationResult = { ok: boolean; errors: string[] };

/** Checks a profile against the labelling rules before it is shown. */
export function validateTrustProfile(profile: TrustProfile): ValidationResult {
  const errors: string[] = [];
  if (!isValidIsoDate(profile.reviewedOn)) errors.push(`profile: reviewedOn "${profile.reviewedOn}" is not a YYYY-MM-DD date`);
  if (profile.isDemonstration && !isReservedExampleDomain(profile.domain))
    errors.push(`profile: a demonstration must use a reserved example domain, not "${profile.domain}"`);
  if (profile.items.length === 0) errors.push("profile: has no items");

  const ids = new Set<string>();
  for (const item of profile.items) {
    const where = `item "${item.id}"`;
    if (ids.has(item.id)) errors.push(`${where}: duplicate id`);
    ids.add(item.id);
    if (!EVIDENCE_STATUSES.includes(item.status)) errors.push(`${where}: unknown status "${item.status}"`);
    if (!isValidIsoDate(item.reviewedOn)) errors.push(`${where}: reviewedOn "${item.reviewedOn}" is not a YYYY-MM-DD date`);
    else if (isValidIsoDate(profile.reviewedOn) && item.reviewedOn > profile.reviewedOn)
      errors.push(`${where}: reviewed after the profile's review date`);
    if (EVIDENCE_LABELS[item.status]?.requiresSource && !item.source)
      errors.push(`${where}: "${EVIDENCE_LABELS[item.status].label}" needs a source`);
    if (item.status === "domain_ownership_verified" && item.kind !== "domain")
      errors.push(`${where}: Domain Ownership Verified is only for the domain item`);
    if (item.status === "not_provided" && item.source)
      errors.push(`${where}: "Not provided" cannot cite a source`);
    for (const claim of findProhibitedClaims(`${item.topic}. ${item.claim}`))
      errors.push(`${where}: prohibited wording "${claim.phrase}" in "${claim.excerpt}"`);
  }
  for (const claim of findProhibitedClaims(profile.summary))
    errors.push(`profile summary: prohibited wording "${claim.phrase}" in "${claim.excerpt}"`);

  return { ok: errors.length === 0, errors };
}

/** How many items carry each label, in legend order. */
export function summarizeEvidence(profile: TrustProfile): { status: EvidenceStatus; count: number }[] {
  return EVIDENCE_STATUSES.map((status) => ({
    status,
    count: profile.items.filter((item) => item.status === status).length,
  }));
}
