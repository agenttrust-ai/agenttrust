CREATE TABLE "pilot_application_reviews" (
	"application_id" uuid PRIMARY KEY NOT NULL,
	"contact_status" text DEFAULT 'not_contacted' NOT NULL,
	"notes" text,
	"profile_publish_consent_at" timestamp with time zone,
	"verbal_willingness_to_pay_at" timestamp with time zone,
	"written_commitment_at" timestamp with time zone,
	"payment_received_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	CONSTRAINT "pilot_application_reviews_contact_status_valid" CHECK ("pilot_application_reviews"."contact_status" in ('not_contacted', 'contacted', 'replied', 'call_held', 'declined')),
	CONSTRAINT "pilot_application_reviews_notes_length" CHECK (coalesce(char_length("pilot_application_reviews"."notes"), 0) <= 4000)
);
--> statement-breakpoint
ALTER TABLE "pilot_application_reviews" ADD CONSTRAINT "pilot_application_reviews_application_id_pilot_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."pilot_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Server-only, like the requests themselves: RLS on with no policies, and
-- no privileges for anon/authenticated (Supabase grants new public tables
-- to them by default, and the publishable key is public).
ALTER TABLE "pilot_application_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "pilot_application_reviews" FROM "anon", "authenticated";