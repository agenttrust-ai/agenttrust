"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { requireAdmin } from "./auth";
import { recordAdminAudit } from "./audit";

/**
 * Two-factor (TOTP) setup and verification for admin accounts, through
 * Supabase Auth's MFA API. Both actions run requireAdmin themselves —
 * allowing a session without a second factor (that's the point), but never
 * a non-member or a stale sign-in. The TOTP secret and QR code are returned
 * to the admin's own browser once and never logged or stored by us.
 */

export type EnrollResult =
  | { ok: true; factorId: string; qrCodeUrl: string; secret: string }
  | { ok: false; message: string };

/** Supabase returns the QR code as SVG markup (or, in some versions, a data URI). */
function qrCodeDataUrl(qrCode: string): string {
  return qrCode.startsWith("data:") ? qrCode : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrCode)}`;
}

export async function startTotpEnrollment(): Promise<EnrollResult> {
  await requireAdmin("viewer", { allowWithoutMfa: true });
  const supabase = await createClient();

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { ok: false, message: "Couldn't start setup. Reload the page and try again." };
  if (factors.totp.length > 0) {
    return { ok: false, message: "Two-factor authentication is already set up. Reload the page to enter a code." };
  }
  // A setup that was started but never finished blocks a new one; remove it.
  for (const factor of factors.all) {
    if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "AgentTrust admin" });
  if (error || !data) return { ok: false, message: "Couldn't start setup. Reload the page and try again." };
  return { ok: true, factorId: data.id, qrCodeUrl: qrCodeDataUrl(data.totp.qr_code), secret: data.totp.secret };
}

export type VerifyState = { message: string } | undefined;

export async function verifyTotp(_prev: VerifyState, form: FormData): Promise<VerifyState> {
  const admin = await requireAdmin("viewer", { allowWithoutMfa: true });
  const factorId = String(form.get("factor_id") ?? "");
  const code = String(form.get("code") ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) return { message: "Enter the 6-digit code from your authenticator app." };

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  // Only one of this account's own TOTP factors.
  const factor = factors?.all.find((f) => f.id === factorId && f.factor_type === "totp");
  if (!factor) return { message: "That setup has expired. Reload the page and start again." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { message: "That code didn't work. Wait for a new code and try again." };

  await recordAdminAudit(db, admin, {
    action: factor.status === "verified" ? "admin.mfa_verified" : "admin.mfa_enrolled",
    targetType: "admin",
    targetId: admin.userId,
  });
  redirect("/admin");
}
