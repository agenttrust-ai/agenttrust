/**
 * The pilot request form's choices and limits, shared by the form (client)
 * and the server. The value lists must match the CHECK constraints on
 * pilot_applications (migration 0013).
 */
export const PRODUCT_CATEGORIES = [
  { value: "ai_assistant", label: "AI assistant or copilot" },
  { value: "meeting_notes", label: "Meeting notes or transcription" },
  { value: "customer_support", label: "Customer support" },
  { value: "sales_marketing", label: "Sales or marketing" },
  { value: "developer_tools", label: "Developer tools" },
  { value: "data_analytics", label: "Data or analytics" },
  { value: "other", label: "Other" },
] as const;

export const PAIN_FREQUENCIES = [
  { value: "every_deal", label: "In almost every deal" },
  { value: "most_deals", label: "In most deals" },
  { value: "some_deals", label: "In some deals" },
  { value: "rarely", label: "Rarely" },
  { value: "not_sure", label: "Not sure" },
] as const;

/** Each interest is stored and counted separately. The badge is planned, not available. */
export const INTERESTS = [
  { value: "pilot_profile", label: "A Trust Profile for our product in the pilot" },
  { value: "badge", label: "The badge, once it's available (planned)" },
  { value: "pricing", label: "Talking about pricing after the pilot" },
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]["value"];
export type PainFrequency = (typeof PAIN_FREQUENCIES)[number]["value"];
export type Interest = (typeof INTERESTS)[number]["value"];

export const LIMITS = {
  companyName: { min: 2, max: 100 },
  websiteUrl: 2048,
  email: 254,
  contactName: 80,
  contactRole: 80,
  painNote: 280,
} as const;

/** Form field names, so the form and the server can't drift apart. */
export const FIELD = {
  companyName: "company_name",
  website: "website",
  email: "work_email",
  contactName: "contact_name",
  contactRole: "contact_role",
  productCategory: "product_category",
  painFrequency: "pain_frequency",
  painNote: "pain_note",
  interest: "interest",
  consent: "consent",
  /** Honeypot: hidden from people and assistive tech; a filled value means a bot. */
  honeypot: "fax_number",
  /** When the form was rendered (ms since epoch), for the minimum fill time. */
  startedAt: "form_started_at",
} as const;

export type PilotFormField = "companyName" | "website" | "email" | "contactName" | "contactRole" | "productCategory" | "painFrequency" | "painNote" | "interest" | "consent";

export type PilotFormState =
  | { status: "success" }
  | {
      status: "error";
      message?: string;
      fieldErrors?: Partial<Record<PilotFormField, string>>;
      /** What the visitor entered, to refill the form (never the honeypot). */
      values?: Partial<Record<PilotFormField, string | string[]>>;
    }
  | undefined;
