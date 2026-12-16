CREATE TABLE "pilot_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_name" text NOT NULL,
	"website_url" text NOT NULL,
	"website_host" text NOT NULL,
	"work_email" text NOT NULL,
	"email_normalized" text NOT NULL,
	"contact_name" text,
	"contact_role" text,
	"product_category" text,
	"pain_frequency" text,
	"pain_note" text,
	"interest_pilot_profile" boolean DEFAULT false NOT NULL,
	"interest_badge" boolean DEFAULT false NOT NULL,
	"interest_pricing" boolean DEFAULT false NOT NULL,
	"consent_to_contact" boolean NOT NULL,
	"consented_at" timestamp with time zone NOT NULL,
	"submission_count" integer DEFAULT 1 NOT NULL,
	"first_submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pilot_applications_consent_given" CHECK ("pilot_applications"."consent_to_contact" = true),
	CONSTRAINT "pilot_applications_some_interest" CHECK ("pilot_applications"."interest_pilot_profile" or "pilot_applications"."interest_badge" or "pilot_applications"."interest_pricing"),
	CONSTRAINT "pilot_applications_product_category_valid" CHECK ("pilot_applications"."product_category" is null or "pilot_applications"."product_category" in ('ai_assistant', 'meeting_notes', 'customer_support', 'sales_marketing', 'developer_tools', 'data_analytics', 'other')),
	CONSTRAINT "pilot_applications_pain_frequency_valid" CHECK ("pilot_applications"."pain_frequency" is null or "pilot_applications"."pain_frequency" in ('every_deal', 'most_deals', 'some_deals', 'rarely', 'not_sure')),
	CONSTRAINT "pilot_applications_lengths" CHECK (char_length("pilot_applications"."company_name") between 2 and 100
        and char_length("pilot_applications"."website_url") <= 2048
        and char_length("pilot_applications"."website_host") <= 253
        and char_length("pilot_applications"."work_email") <= 254
        and char_length("pilot_applications"."email_normalized") <= 254
        and coalesce(char_length("pilot_applications"."contact_name"), 0) <= 80
        and coalesce(char_length("pilot_applications"."contact_role"), 0) <= 80
        and coalesce(char_length("pilot_applications"."pain_note"), 0) <= 280),
	CONSTRAINT "pilot_applications_submission_count_positive" CHECK ("pilot_applications"."submission_count" >= 1)
);
--> statement-breakpoint
CREATE TABLE "pilot_funnel_daily" (
	"day" date NOT NULL,
	"event" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pilot_funnel_daily_day_event_pk" PRIMARY KEY("day","event"),
	CONSTRAINT "pilot_funnel_daily_event_valid" CHECK ("pilot_funnel_daily"."event" in ('view_home', 'view_pilot', 'view_sample', 'form_start', 'form_submit')),
	CONSTRAINT "pilot_funnel_daily_count_nonnegative" CHECK ("pilot_funnel_daily"."count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "pilot_applications_email_host_idx" ON "pilot_applications" USING btree ("email_normalized","website_host");--> statement-breakpoint
CREATE INDEX "pilot_applications_last_submitted_idx" ON "pilot_applications" USING btree ("last_submitted_at");--> statement-breakpoint
-- Server-written only: RLS on with no policies denies the anon and
-- authenticated roles, and they get no table privileges at all. This matters
-- more than usual here — Supabase grants anon/authenticated every privilege
-- on new public tables by default, and the publishable key is public, so
-- without this a pilot request (work email included) would be readable
-- through the Supabase Data API.
ALTER TABLE "pilot_applications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "pilot_applications" FROM "anon", "authenticated";--> statement-breakpoint
ALTER TABLE "pilot_funnel_daily" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "pilot_funnel_daily" FROM "anon", "authenticated";
