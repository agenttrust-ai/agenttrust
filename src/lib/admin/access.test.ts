import { describe, expect, it } from "vitest";
import { evaluateAdminAccess, primaryAuthTime, type AdminClaims } from "./access";
import { ADMIN_REAUTH_HOURS, maskEmail, roleAtLeast } from "./roles";

const NOW = new Date("2026-12-16T12:00:00Z");
const secondsAgo = (s: number) => Math.floor(NOW.getTime() / 1000) - s;
const HOUR = 60 * 60;

const claims = (overrides: Partial<AdminClaims> = {}): AdminClaims => ({
  sub: "11111111-1111-1111-1111-111111111111",
  email: "admin@agenttrust.test",
  aal: "aal2",
  amr: [
    { method: "password", timestamp: secondsAgo(HOUR) },
    { method: "totp", timestamp: secondsAgo(HOUR - 60) },
  ],
  ...overrides,
});
const member = (role = "admin", revokedAt: Date | null = null) => ({ role, revokedAt });
const decide = (c: AdminClaims | null, m: ReturnType<typeof member> | null, minRole: "viewer" | "reviewer" | "admin" = "viewer") =>
  evaluateAdminAccess({ claims: c, membership: m, minRole, now: NOW });

describe("evaluateAdminAccess", () => {
  it("lets an active member with a recent password sign-in and a second factor in", () => {
    expect(decide(claims(), member("reviewer"), "reviewer")).toEqual({
      ok: true,
      userId: "11111111-1111-1111-1111-111111111111",
      email: "admin@agenttrust.test",
      role: "reviewer",
    });
  });

  it("answers not_found — never a hint — for no session, no membership, revoked or unknown roles", () => {
    expect(decide(null, member())).toEqual({ ok: false, reason: "not_found" });
    expect(decide(claims(), null)).toEqual({ ok: false, reason: "not_found" });
    expect(decide(claims(), member("admin", new Date("2026-12-01")))).toEqual({ ok: false, reason: "not_found" });
    expect(decide(claims(), member("owner"))).toEqual({ ok: false, reason: "not_found" });
  });

  it("answers not_found when the role is below the one required", () => {
    expect(decide(claims(), member("viewer"), "reviewer")).toEqual({ ok: false, reason: "not_found" });
    expect(decide(claims(), member("reviewer"), "admin")).toEqual({ ok: false, reason: "not_found" });
    expect(decide(claims(), member("admin"), "admin").ok).toBe(true);
  });

  it("rejects a session without a second factor", () => {
    expect(decide(claims({ aal: "aal1" }), member())).toEqual({ ok: false, reason: "mfa_required", role: "admin" });
    expect(decide(claims({ aal: undefined }), member())).toEqual({ ok: false, reason: "mfa_required", role: "admin" });
  });

  it(`rejects a password sign-in older than ${ADMIN_REAUTH_HOURS} hours, even with a fresh second factor`, () => {
    const stale = claims({
      amr: [
        { method: "password", timestamp: secondsAgo(ADMIN_REAUTH_HOURS * HOUR + 60) },
        { method: "totp", timestamp: secondsAgo(60) },
      ],
    });
    expect(decide(stale, member())).toEqual({ ok: false, reason: "reauth_required", role: "admin" });
    const justInside = claims({ amr: [{ method: "password", timestamp: secondsAgo(ADMIN_REAUTH_HOURS * HOUR - 60) }] });
    expect(decide(justInside, member()).ok).toBe(true);
  });

  it("asks to sign in again when the token doesn't say when the password was used", () => {
    expect(decide(claims({ amr: undefined }), member()).ok).toBe(false);
    expect(decide(claims({ amr: ["pwd", "otp"] }), member())).toMatchObject({ reason: "reauth_required" });
    expect(decide(claims({ amr: [{ method: "totp", timestamp: secondsAgo(60) }] }), member())).toMatchObject({
      reason: "reauth_required",
    });
  });
});

describe("helpers", () => {
  it("primaryAuthTime ignores second factors", () => {
    expect(primaryAuthTime(claims())).toBe(secondsAgo(HOUR) * 1000);
  });

  it("ranks roles viewer < reviewer < admin", () => {
    expect(roleAtLeast("admin", "viewer")).toBe(true);
    expect(roleAtLeast("viewer", "admin")).toBe(false);
    expect(roleAtLeast("reviewer", "reviewer")).toBe(true);
  });

  it("masks an email down to its first letter and domain", () => {
    expect(maskEmail("jane.doe@acme.com")).toBe("j•••@acme.com");
    expect(maskEmail("not-an-email")).toBe("•••");
  });
});
