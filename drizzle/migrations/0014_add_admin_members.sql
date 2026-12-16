CREATE TABLE "admin_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_hash" text,
	CONSTRAINT "admin_audit_log_actor_role_valid" CHECK ("admin_audit_log"."actor_role" in ('admin', 'reviewer', 'viewer')),
	CONSTRAINT "admin_audit_log_action_length" CHECK (char_length("admin_audit_log"."action") between 1 and 64)
);
--> statement-breakpoint
CREATE TABLE "admin_members" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"granted_by" uuid,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	CONSTRAINT "admin_members_role_valid" CHECK ("admin_members"."role" in ('admin', 'reviewer', 'viewer'))
);
--> statement-breakpoint
ALTER TABLE "admin_members" ADD CONSTRAINT "admin_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_audit_log_occurred_at_idx" ON "admin_audit_log" USING btree ("occurred_at" DESC NULLS LAST);--> statement-breakpoint
-- Server-only: RLS on with no policies, and no privileges for the client
-- roles. Supabase grants new public tables to anon/authenticated by
-- default and the publishable key is public, so without this anyone could
-- read the admin list, or add themselves to it, through the Data API.
ALTER TABLE "admin_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "admin_members" FROM "anon", "authenticated";--> statement-breakpoint
ALTER TABLE "admin_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON TABLE "admin_audit_log" FROM "anon", "authenticated";--> statement-breakpoint
-- The audit log is append-only for every role: rows can be added, never
-- changed or removed (only a superuser disabling the trigger could).
CREATE FUNCTION "public"."admin_audit_log_append_only"() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "admin_audit_log_no_change" BEFORE UPDATE OR DELETE ON "admin_audit_log"
  FOR EACH ROW EXECUTE FUNCTION "public"."admin_audit_log_append_only"();--> statement-breakpoint
CREATE TRIGGER "admin_audit_log_no_truncate" BEFORE TRUNCATE ON "admin_audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "public"."admin_audit_log_append_only"();