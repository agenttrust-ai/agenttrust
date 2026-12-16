import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";
import { MfaSetup, MfaVerifyForm } from "@/components/admin/mfa-forms";

export const metadata: Metadata = { title: "Two-factor authentication — Admin", robots: { index: false, follow: false } };

/**
 * Where an admin without a second factor in this session lands: set up
 * TOTP the first time, or enter a code. Members only, with a recent
 * password sign-in (requireAdmin); everyone else gets a 404.
 */
export default async function AdminSecurityPage() {
  await requireAdmin("viewer", { allowWithoutMfa: true });
  const supabase = await createClient();
  const [{ data: claims }, { data: factors }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.auth.mfa.listFactors(),
  ]);
  const hasSecondFactor = claims?.claims?.aal === "aal2";
  const totp = factors?.totp[0] ?? null;

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-title">Two-factor authentication</h1>
        <p className="mt-2 text-sm text-muted">
          The admin area needs a code from an authenticator app in every session, on top of your password.
        </p>
      </div>
      {hasSecondFactor ? (
        <p className="text-sm">
          Two-factor authentication is on for this session.{" "}
          <Link href="/admin" className="text-accent underline-offset-4 hover:underline">
            Go to the admin overview
          </Link>
        </p>
      ) : totp ? (
        <MfaVerifyForm factorId={totp.id} />
      ) : (
        <MfaSetup />
      )}
    </div>
  );
}
