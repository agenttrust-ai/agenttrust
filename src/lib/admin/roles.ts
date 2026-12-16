/**
 * Admin roles, lowest to highest. Must match the CHECK constraints on
 * admin_members.role and admin_audit_log.actor_role (migration 0014).
 *
 * - viewer: read-only — funnel counts and the request list, emails masked.
 * - reviewer: viewer, plus changing a request's contact status and notes.
 * - admin: everything, including seeing an email address (audited) and
 *   recording commercial signals.
 */
export const ADMIN_ROLES = ["viewer", "reviewer", "admin"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export function isAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

/** Whether `role` includes everything `required` may do. */
export function roleAtLeast(role: AdminRole, required: AdminRole): boolean {
  return ADMIN_ROLES.indexOf(role) >= ADMIN_ROLES.indexOf(required);
}

/** Admins must have signed in with their password within this window. */
export const ADMIN_REAUTH_HOURS = 12;

/** "jane.doe@acme.com" → "j•••@acme.com". Shown wherever the full address isn't needed. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "•••";
  return `${email[0]}•••${email.slice(at)}`;
}
