import "server-only";
import { headers } from "next/headers";
import { adminAuditLog } from "@/lib/db/schema";
import type { AppDatabase } from "@/lib/db/rls";
import { extractTrustedClientIp, hashIpForRateLimit } from "@/lib/api/anonymous-rate-limit";
import type { AdminSession } from "./auth";

/**
 * Admin actions recorded in admin_audit_log. Details never include personal
 * data from a request — field names, statuses and flags only.
 */
export type AdminAuditAction =
  | "admin.mfa_enrolled"
  | "admin.mfa_verified"
  | "application.email_revealed"
  | "application.status_changed"
  | "application.notes_changed"
  | "application.signal_changed";

export type AdminAuditEntry = {
  action: AdminAuditAction;
  targetType?: "application" | "admin";
  targetId?: string;
  details?: Record<string, string | number | boolean | null>;
};

/** The day's keyed IP hash (the rate limiter's), never the raw address. */
async function currentIpHash(): Promise<string | null> {
  try {
    const ip = extractTrustedClientIp(new Request("https://getagenttrust.com/admin", { headers: await headers() }));
    if (!ip) return null;
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    return hashIpForRateLimit(ip, startOfDay);
  } catch {
    return null;
  }
}

/**
 * Appends one audit entry. Pass the same transaction as the change it
 * records, so the change and its record succeed or fail together.
 */
export async function recordAdminAudit(database: AppDatabase, actor: AdminSession, entry: AdminAuditEntry): Promise<void> {
  await database.insert(adminAuditLog).values({
    actorId: actor.userId,
    actorRole: actor.role,
    action: entry.action,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    details: entry.details ?? {},
    ipHash: await currentIpHash(),
  });
}
