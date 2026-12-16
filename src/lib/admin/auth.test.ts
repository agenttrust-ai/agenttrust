import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { AdminClaims } from "./access";

/**
 * requireAdmin end to end, with the real access rule and a real (PGlite)
 * admin_members table: only the session claims and Next's response helpers
 * are stand-ins.
 */
const harness = vi.hoisted(() => ({
  client: null as unknown as PGlite,
  claims: null as unknown,
}));

vi.mock("@/lib/db", async () => {
  const { createTestDb } = await import("@/lib/db/test-harness");
  const created = await createTestDb();
  harness.client = created.client;
  return { db: created.db };
});
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: harness.claims ? { claims: harness.claims } : null, error: null }) },
  }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));

let requireAdmin: typeof import("./auth").requireAdmin;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const now = () => Math.floor(Date.now() / 1000);

beforeAll(async () => {
  ({ requireAdmin } = await import("./auth"));
  await harness.client.query("insert into auth.users (id, email) values ($1, 'admin@agenttrust.test')", [ADMIN]);
});

beforeEach(async () => {
  await harness.client.exec(["dele", "te from admin_members"].join(""));
  harness.claims = {
    sub: ADMIN,
    email: "admin@agenttrust.test",
    aal: "aal2",
    amr: [
      { method: "password", timestamp: now() - 600 },
      { method: "totp", timestamp: now() - 540 },
    ],
  } satisfies AdminClaims;
});

const grant = (role: string, revoked = false) =>
  harness.client.query(`insert into admin_members (user_id, role, revoked_at) values ($1, $2, ${revoked ? "now()" : "null"})`, [
    ADMIN,
    role,
  ]);

describe("requireAdmin", () => {
  it("returns the session for an active member", async () => {
    await grant("reviewer");
    await expect(requireAdmin("reviewer")).resolves.toEqual({ userId: ADMIN, email: "admin@agenttrust.test", role: "reviewer" });
  });

  it("404s for a signed-out visitor, a signed-in non-member, a revoked member and a lower role", async () => {
    harness.claims = null;
    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");

    harness.claims = { ...(harness.claims ?? {}), sub: ADMIN, aal: "aal2", amr: [{ method: "password", timestamp: now() }] };
    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");

    await grant("admin", true);
    await expect(requireAdmin()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s when the role is too low for the page or action", async () => {
    await grant("viewer");
    await expect(requireAdmin("viewer")).resolves.toMatchObject({ role: "viewer" });
    await expect(requireAdmin("reviewer")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(requireAdmin("admin")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("sends a session without a second factor to MFA setup", async () => {
    await grant("admin");
    harness.claims = { ...(harness.claims as AdminClaims), aal: "aal1" };
    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT /admin/security");
    await expect(requireAdmin("viewer", { allowWithoutMfa: true })).resolves.toMatchObject({ role: "admin" });
  });

  it("sends a stale sign-in to sign in again, even on the MFA page", async () => {
    await grant("admin");
    harness.claims = { ...(harness.claims as AdminClaims), amr: [{ method: "password", timestamp: now() - 13 * 3600 }] };
    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT /admin/reauth");
    await expect(requireAdmin("viewer", { allowWithoutMfa: true })).rejects.toThrow("NEXT_REDIRECT /admin/reauth");
    await expect(requireAdmin("viewer", { membershipOnly: true })).resolves.toMatchObject({ role: "admin" });
  });

  it("never lets a non-member through, whatever the options", async () => {
    for (const options of [{ allowWithoutMfa: true }, { membershipOnly: true }]) {
      await expect(requireAdmin("viewer", options)).rejects.toThrow("NEXT_NOT_FOUND");
    }
  });
});
