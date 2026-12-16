import { ADMIN_REAUTH_HOURS, isAdminRole, roleAtLeast, type AdminRole } from "./roles";

/**
 * The admin access rule, as a pure function so every branch is testable.
 * `requireAdmin` (auth.ts) feeds it the verified JWT claims and the
 * caller's admin_members row, and turns the decision into a response.
 */

/** The JWT claims this rule reads (a subset of Supabase's JwtPayload). */
export type AdminClaims = {
  sub: string;
  email?: string;
  aal?: string;
  amr?: ({ method: string; timestamp: number } | string)[];
};

export type AdminMembership = { role: string; revokedAt: Date | null } | null;

export type AdminAccessDecision =
  | { ok: true; userId: string; email: string | null; role: AdminRole }
  /** Not signed in, not a member, revoked, or below the required role: indistinguishable from a missing page. */
  | { ok: false; reason: "not_found" }
  /** A member whose password sign-in is older than ADMIN_REAUTH_HOURS (or unknown). */
  | { ok: false; reason: "reauth_required"; role: AdminRole }
  /** A member signed in without a second factor in this session. */
  | { ok: false; reason: "mfa_required"; role: AdminRole };

/** Second factors: they upgrade a session to aal2 but don't count as signing in again. */
const SECOND_FACTOR_METHODS = new Set(["totp", "mfa/totp", "mfa/phone", "mfa/webauthn"]);

/**
 * When the session last proved the user's primary credential (password,
 * magic link…), in ms since epoch — or null when the token doesn't say.
 */
export function primaryAuthTime(claims: AdminClaims): number | null {
  const times = (claims.amr ?? [])
    .filter((entry): entry is { method: string; timestamp: number } => typeof entry === "object" && entry !== null)
    .filter((entry) => !SECOND_FACTOR_METHODS.has(entry.method) && Number.isFinite(entry.timestamp))
    .map((entry) => entry.timestamp * 1000);
  return times.length > 0 ? Math.max(...times) : null;
}

export function evaluateAdminAccess(input: {
  claims: AdminClaims | null;
  membership: AdminMembership;
  minRole: AdminRole;
  now: Date;
}): AdminAccessDecision {
  const { claims, membership, minRole, now } = input;
  if (!claims?.sub) return { ok: false, reason: "not_found" };
  if (!membership || membership.revokedAt !== null || !isAdminRole(membership.role)) {
    return { ok: false, reason: "not_found" };
  }
  const role = membership.role;
  if (!roleAtLeast(role, minRole)) return { ok: false, reason: "not_found" };

  const signedInAt = primaryAuthTime(claims);
  if (signedInAt === null || now.getTime() - signedInAt > ADMIN_REAUTH_HOURS * 60 * 60 * 1000) {
    return { ok: false, reason: "reauth_required", role };
  }
  if (claims.aal !== "aal2") return { ok: false, reason: "mfa_required", role };

  return { ok: true, userId: claims.sub, email: claims.email ?? null, role };
}
