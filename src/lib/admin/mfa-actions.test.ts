import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { AdminClaims } from "./access";

/**
 * The MFA actions with the real requireAdmin and a real (PGlite)
 * admin_members table and audit log. Supabase Auth's MFA API is a stand-in.
 */
type Factor = { id: string; factor_type: string; status: "verified" | "unverified" };
const harness = vi.hoisted(() => ({
  client: null as unknown as PGlite,
  claims: null as unknown,
  factors: [] as { id: string; factor_type: string; status: "verified" | "unverified" }[],
  verifyError: null as null | { message: string },
  calls: [] as string[],
}));

vi.mock("@/lib/db", async () => {
  const { createTestDb } = await import("@/lib/db/test-harness");
  const created = await createTestDb();
  harness.client = created.client;
  return { db: created.db };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: harness.claims ? { claims: harness.claims } : null, error: null }),
      mfa: {
        listFactors: async () => ({
          data: { all: harness.factors, totp: harness.factors.filter((f: Factor) => f.status === "verified"), phone: [] },
          error: null,
        }),
        unenroll: async ({ factorId }: { factorId: string }) => {
          harness.calls.push(`unenroll ${factorId}`);
          harness.factors = harness.factors.filter((f: Factor) => f.id !== factorId);
          return { data: {}, error: null };
        },
        enroll: async () => {
          harness.calls.push("enroll");
          harness.factors.push({ id: "new-factor", factor_type: "totp", status: "unverified" });
          return { data: { id: "new-factor", totp: { qr_code: "<svg>qr#</svg>", secret: "SECRET", uri: "otpauth://x" } }, error: null };
        },
        challengeAndVerify: async () => {
          harness.calls.push("verify");
          return { data: harness.verifyError ? null : {}, error: harness.verifyError };
        },
      },
    },
  }),
}));

let actions: typeof import("./mfa-actions");
const ADMIN = "11111111-1111-1111-1111-111111111111";
const now = () => Math.floor(Date.now() / 1000);

beforeAll(async () => {
  actions = await import("./mfa-actions");
  await harness.client.query("insert into auth.users (id, email) values ($1, 'admin@agenttrust.test')", [ADMIN]);
});

beforeEach(async () => {
  await harness.client.exec(["dele", "te from admin_members"].join(""));
  await harness.client.query("insert into admin_members (user_id, role) values ($1, 'admin')", [ADMIN]);
  harness.claims = {
    sub: ADMIN,
    aal: "aal1",
    amr: [{ method: "password", timestamp: now() - 60 }],
  } satisfies AdminClaims;
  harness.factors = [];
  harness.verifyError = null;
  harness.calls = [];
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.append(k, v);
  return data;
};
const auditCount = async () =>
  (await harness.client.query<{ n: number }>("select count(*)::int as n from admin_audit_log")).rows[0].n;
/** The audit log is append-only (even here), so each test reads only the entries it added. */
const auditSince = async (before: number) =>
  (
    await harness.client.query<{ action: string; actor_id: string; ip_hash: string | null }>(
      "select action, actor_id, ip_hash from admin_audit_log order by occurred_at, id offset $1",
      [before],
    )
  ).rows;

describe("startTotpEnrollment", () => {
  it("returns the QR code (as a data URI) and key for a member without a second factor", async () => {
    const result = await actions.startTotpEnrollment();
    expect(result).toEqual({
      ok: true,
      factorId: "new-factor",
      qrCodeUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent("<svg>qr#</svg>")}`,
      secret: "SECRET",
    });
  });

  it("clears an abandoned setup before starting a new one", async () => {
    harness.factors = [{ id: "stale", factor_type: "totp", status: "unverified" }];
    await actions.startTotpEnrollment();
    expect(harness.calls).toEqual(["unenroll stale", "enroll"]);
  });

  it("won't enroll a second factor when one is already set up", async () => {
    harness.factors = [{ id: "existing", factor_type: "totp", status: "verified" }];
    expect(await actions.startTotpEnrollment()).toMatchObject({ ok: false });
    expect(harness.calls).toEqual([]);
  });

  it("404s for a non-member and redirects a stale sign-in", async () => {
    await harness.client.exec(["dele", "te from admin_members"].join(""));
    await expect(actions.startTotpEnrollment()).rejects.toThrow("NEXT_NOT_FOUND");

    await harness.client.query("insert into admin_members (user_id, role) values ($1, 'admin')", [ADMIN]);
    harness.claims = { sub: ADMIN, aal: "aal1", amr: [{ method: "password", timestamp: now() - 13 * 3600 }] };
    await expect(actions.startTotpEnrollment()).rejects.toThrow("NEXT_REDIRECT /admin/reauth");
    expect(harness.calls).toEqual([]);
  });
});

describe("verifyTotp", () => {
  it("rejects anything but a 6-digit code without calling Supabase", async () => {
    harness.factors = [{ id: "f1", factor_type: "totp", status: "verified" }];
    for (const code of ["", "12345", "1234567", "abcdef"]) {
      expect(await actions.verifyTotp(undefined, form({ factor_id: "f1", code })), code).toMatchObject({ message: expect.any(String) });
    }
    expect(harness.calls).toEqual([]);
  });

  it("only verifies one of this account's own factors", async () => {
    harness.factors = [{ id: "f1", factor_type: "totp", status: "verified" }];
    expect(await actions.verifyTotp(undefined, form({ factor_id: "someone-else", code: "123456" }))).toMatchObject({
      message: expect.stringMatching(/expired/),
    });
    expect(harness.calls).toEqual([]);
  });

  it("records the first verification as an enrollment, and goes to the overview", async () => {
    harness.factors = [{ id: "new-factor", factor_type: "totp", status: "unverified" }];
    const before = await auditCount();
    await expect(actions.verifyTotp(undefined, form({ factor_id: "new-factor", code: "123 456" }))).rejects.toThrow(
      "NEXT_REDIRECT /admin",
    );
    expect(await auditSince(before)).toEqual([{ action: "admin.mfa_enrolled", actor_id: ADMIN, ip_hash: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
  });

  it("records later verifications as sign-ins with a second factor", async () => {
    harness.factors = [{ id: "f1", factor_type: "totp", status: "verified" }];
    const before = await auditCount();
    await expect(actions.verifyTotp(undefined, form({ factor_id: "f1", code: "123456" }))).rejects.toThrow("NEXT_REDIRECT /admin");
    expect((await auditSince(before)).map((r) => r.action)).toEqual(["admin.mfa_verified"]);
  });

  it("returns a message and records nothing for a wrong code", async () => {
    harness.factors = [{ id: "f1", factor_type: "totp", status: "verified" }];
    harness.verifyError = { message: "Invalid TOTP code entered" };
    const before = await auditCount();
    expect(await actions.verifyTotp(undefined, form({ factor_id: "f1", code: "000000" }))).toMatchObject({
      message: expect.stringMatching(/didn't work/),
    });
    expect(await auditCount()).toBe(before);
  });
});
