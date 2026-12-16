import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import { ADMIN_REAUTH_HOURS } from "@/lib/admin/roles";
import { logout } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sign in again — Admin", robots: { index: false, follow: false } };

/** Shown to a member whose password sign-in is too old for the admin area. */
export default async function AdminReauthPage() {
  await requireAdmin("viewer", { membershipOnly: true });
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-title">Sign in again</h1>
      <p className="text-sm text-muted">
        The admin area needs a password sign-in from the last {ADMIN_REAUTH_HOURS} hours. Sign out, sign in
        again, then open /admin and enter a code from your authenticator app.
      </p>
      <form action={logout}>
        <Button type="submit">Sign out</Button>
      </form>
    </div>
  );
}
