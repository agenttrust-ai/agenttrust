/**
 * How a pilot request is being handled. Shared by the admin screens and the
 * server actions. Must match the CHECK constraint on
 * pilot_application_reviews.contact_status (migration 0015).
 */
export const CONTACT_STATUSES = [
  { value: "not_contacted", label: "Not contacted" },
  { value: "contacted", label: "Contacted" },
  { value: "replied", label: "Replied" },
  { value: "call_held", label: "Call held" },
  { value: "declined", label: "Declined" },
] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number]["value"];

/**
 * Commercial signals, each recorded on its own — never folded into one
 * stage. A verbal yes is not a written commitment; neither is a payment.
 * The pilot itself takes no payment; `payment_received` is for after it.
 */
export const COMMERCIAL_SIGNALS = [
  { value: "profile_publish_consent", label: "Agreed to publish a profile" },
  { value: "verbal_willingness_to_pay", label: "Said they would pay (verbal)" },
  { value: "written_commitment", label: "Committed in writing" },
  { value: "payment_received", label: "Payment received" },
] as const;
export type CommercialSignal = (typeof COMMERCIAL_SIGNALS)[number]["value"];

export const NOTES_MAX = 4000;

export type ReviewActionState = { ok: true; message: string } | { ok: false; message: string } | undefined;
