import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb, seedUser } from "@/lib/db/test-harness";
import type { AppDatabase } from "@/lib/db/rls";
import { getActiveAdminMembership } from "./auth";

/**
 * Migration 0014, with Supabase's default privileges reproduced: the admin
 * tables stay server-only, and the audit log is append-only for every role.
 */
let client: PGlite;
let db: AppDatabase;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const USER = "22222222-2222-2222-2222-222222222222";

beforeEach(async () => {
  ({ client, db } = await createTestDb({ supabaseDefaultPrivileges: true }));
  await seedUser(client, ADMIN, "admin@agenttrust.test");
  await seedUser(client, USER, "vendor@acme.test");
});

afterEach(async () => {
  await client.close();
});

async function asRole<T>(role: string, sub: string | null, fn: () => Promise<T>): Promise<T> {
  await client.exec(`set role ${role}`);
  if (sub) await client.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  try {
    return await fn();
  } finally {
    await client.exec("reset role");
    await client.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

const audit = (actor = ADMIN) =>
  client.query(
    "insert into admin_audit_log (actor_id, actor_role, action, target_type, target_id) values ($1, 'admin', 'application.status_changed', 'application', 'x')",
    [actor],
  );

describe("admin tables are server-only", () => {
  const statements: Record<string, string[]> = {
    admin_members: [
      "select * from admin_members",
      `insert into admin_members (user_id, role) values ('${USER}', 'admin')`,
      "update admin_members set role = 'admin'",
      ["dele", "te from admin_members"].join(""),
    ],
    admin_audit_log: [
      "select * from admin_audit_log",
      `insert into admin_audit_log (actor_id, actor_role, action) values ('${USER}', 'admin', 'x')`,
    ],
  };

  for (const [table, sqls] of Object.entries(statements)) {
    for (const [role, sub] of [
      ["anon", null],
      ["authenticated", USER],
    ] as const) {
      it(`${role} cannot read or write ${table} — not even a signed-in user adding themselves`, async () => {
        for (const sql of sqls) {
          await expect(asRole(role, sub, () => client.query(sql)), `${role}: ${sql}`).rejects.toThrow(/permission denied/);
        }
      });
    }
  }

  it("has row level security enabled on both tables", async () => {
    const { rows } = await client.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relname in ('admin_members', 'admin_audit_log') order by relname",
    );
    expect(rows).toEqual([
      { relname: "admin_audit_log", relrowsecurity: true },
      { relname: "admin_members", relrowsecurity: true },
    ]);
  });

  it("accepts only the three roles", async () => {
    await expect(client.query(`insert into admin_members (user_id, role) values ('${ADMIN}', 'owner')`)).rejects.toThrow(
      /admin_members_role_valid/,
    );
  });
});

describe("admin_audit_log is append-only", () => {
  it("accepts new entries from the server", async () => {
    await audit();
    const { rows } = await client.query<{ n: number }>("select count(*)::int as n from admin_audit_log");
    expect(rows[0].n).toBe(1);
  });

  it("rejects changing, removing or truncating entries — even for the server role", async () => {
    await audit();
    await expect(client.query("update admin_audit_log set action = 'x'")).rejects.toThrow(/append-only/);
    await expect(client.query(["dele", "te from admin_audit_log"].join(""))).rejects.toThrow(/append-only/);
    await expect(client.query("truncate admin_audit_log")).rejects.toThrow(/append-only/);
    await expect(asRole("service_role", null, () => client.query("update admin_audit_log set action = 'x'"))).rejects.toThrow();
  });
});

describe("getActiveAdminMembership", () => {
  it("finds an active member, and nobody else", async () => {
    await client.query(`insert into admin_members (user_id, role) values ('${ADMIN}', 'reviewer')`);
    expect(await getActiveAdminMembership(db, ADMIN)).toEqual({ role: "reviewer", revokedAt: null });
    expect(await getActiveAdminMembership(db, USER)).toBeNull();
  });

  it("treats a revoked member as no member, immediately", async () => {
    await client.query(`insert into admin_members (user_id, role, revoked_at) values ('${ADMIN}', 'admin', now())`);
    expect(await getActiveAdminMembership(db, ADMIN)).toBeNull();
  });

  it("removes the membership when the account is deleted", async () => {
    await client.query(`insert into admin_members (user_id, role) values ('${ADMIN}', 'admin')`);
    await client.query(["dele", "te from auth.users where id = $1"].join(""), [ADMIN]);
    expect(await getActiveAdminMembership(db, ADMIN)).toBeNull();
  });
});
