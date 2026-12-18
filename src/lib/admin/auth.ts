import "server-only";
import { loggableError } from "@/lib/db/safe-error";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { adminMembers } from "@/lib/db/schema";
import { withDbErrorNormalization, type AppDatabase } from "@/lib/db/rls";
import { evaluateAdminAccess, type AdminClaims, type AdminMembership } from "./access";
import type { AdminRole } from "./roles";

export type AdminSession = { userId: string; email: string | null; role: AdminRole };

/** The caller's active (not revoked) admin_members row, or null. */
export async function getActiveAdminMembership(database: AppDatabase, userId: string): Promise<AdminMembership> {
  const [row] = await withDbErrorNormalization(() =>
    database
      .select({ role: adminMembers.role, revokedAt: adminMembers.revokedAt })
      .from(adminMembers)
      .where(and(eq(adminMembers.userId, userId), isNull(adminMembers.revokedAt)))
      .limit(1),
  );
  return row ?? null;
}

/** Verified claims for this request (signature checked), or null. Cached per render. */
const getVerifiedClaims = cache(async (): Promise<AdminClaims | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  return data.claims as AdminClaims;
});

export type RequireAdminOptions = {
  /**
   * Only for the MFA setup page: let a member through before their session
   * has a second factor (still requires a recent password sign-in).
   */
  allowWithoutMfa?: boolean;
  /**
   * Only for the admin layout and the re-authentication page: membership
   * alone, so a non-member never sees any admin UI, while each page still
   * runs the full check itself.
   */
  membershipOnly?: boolean;
};

/**
 * The one server-side gate for every admin page, server action and route.
 * Call it in each of them — a layout check alone doesn't re-run on
 * navigation, and server actions are reachable by direct POST. A caller
 * who isn't an active member with the required role gets a 404, exactly
 * like a missing page; a member with a stale sign-in is sent to sign in
 * again; one without a second factor is sent to set one up.
 */
export async function requireAdmin(minRole: AdminRole = "viewer", options: RequireAdminOptions = {}): Promise<AdminSession> {
  const claims = await getVerifiedClaims();
  let membership: AdminMembership = null;
  if (claims?.sub) {
    try {
      membership = await getActiveAdminMembership(db, claims.sub);
    } catch (error) {
      // Fail closed: an unreachable database never lets anyone in.
      console.error("Admin membership check failed:", loggableError(error));
      notFound();
    }
  }
  const decision = evaluateAdminAccess({ claims, membership, minRole, now: new Date() });

  if (decision.ok) return { userId: decision.userId, email: decision.email, role: decision.role };
  if (decision.reason === "not_found") notFound();

  const session: AdminSession = { userId: claims!.sub, email: claims!.email ?? null, role: decision.role };
  if (options.membershipOnly) return session;
  if (decision.reason === "reauth_required") redirect("/admin/reauth");
  if (options.allowWithoutMfa) return session;
  redirect("/admin/security");
}
