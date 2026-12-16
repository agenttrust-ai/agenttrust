import type { TrustProfile } from "./trust-profile";

/**
 * The one sample Trust Profile on /pilot/sample. Entirely fictional: the
 * company does not exist, `notes.example` is a reserved documentation
 * domain, and no label here was actually verified, observed or reviewed —
 * each shows what such a label would look like.
 */
export const SAMPLE_TRUST_PROFILE: TrustProfile = {
  company: "Example AI Notes, Inc.",
  product: "Example AI Notes",
  domain: "notes.example",
  summary:
    "A fictional AI meeting-notes product, used to show how a Trust Profile labels each claim by where its evidence comes from.",
  isDemonstration: true,
  reviewedOn: "2026-12-14",
  items: [
    {
      id: "domain",
      kind: "domain",
      topic: "Domain ownership",
      claim: "The company controls notes.example.",
      status: "domain_ownership_verified",
      reviewedOn: "2026-12-14",
      source: { label: "Verification token in a DNS TXT record (illustrative)" },
    },
    {
      id: "data-retention",
      topic: "Customer data retention",
      claim: "Meeting recordings are deleted 30 days after processing.",
      status: "self_reported",
      reviewedOn: "2026-12-12",
    },
    {
      id: "model-providers",
      topic: "AI model providers",
      claim: "The product sends transcripts to a third-party large language model provider named in its subprocessor list.",
      status: "observed",
      reviewedOn: "2026-12-12",
      source: { label: "Public subprocessor list (illustrative)", url: "https://notes.example/subprocessors" },
    },
    {
      id: "training-use",
      topic: "Training on customer data",
      claim: "Customer content is not used to train models, according to the company's data processing addendum.",
      status: "evidence_reviewed",
      reviewedOn: "2026-12-10",
      source: { label: "Data processing addendum shared by the company (illustrative)" },
    },
    {
      id: "security-contact",
      topic: "Security contact",
      claim: "A security reporting address is published at /.well-known/security.txt.",
      status: "observed",
      reviewedOn: "2026-12-12",
      source: { label: "security.txt file (illustrative)", url: "https://notes.example/.well-known/security.txt" },
    },
    {
      id: "incident-history",
      topic: "Incident disclosure",
      claim: "No public record of how past incidents were disclosed to customers.",
      status: "not_provided",
      reviewedOn: "2026-12-12",
    },
  ],
};
