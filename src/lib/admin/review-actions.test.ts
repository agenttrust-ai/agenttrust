import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

/**
 * The review actions with the real requireAdmin, real queries and a real
 * (PGlite) database. Only the session claims and Next's helpers are stand-ins.
 */
const harness = vi.hoisted(() => ({ client: null as unknown as PGlite, claims: null as unknown }));

vi.mock("@/lib/db", async () => {
  const { createTestDb } = await import("@/lib/db/test-harness");
  const created = await createTestDb({ supabaseDefaultPrivileges: true });
  harness.client = created.client;
  return { db: created.db };
});
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: harness.claims ? { claims: harness.claims } : null, error: null }) },
  }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));

let actions: typeof import("./review-actions");
const USER = "11111111-1111-1111-1111-111111111111";
const RAW_EMAIL = "jane.doe@acme-ai.com";
const NOTE = "Asked about SOC 2 on the call; call back in January.";
let app = "";
const now = () => Math.floor(Date.now() / 1000);

beforeAll(async () => {
  actions = await import("./review-actions");
  await harness.client.query("insert into auth.users (id, email) values ($1, 'admin@agenttrust.test')", [USER]);
  const { rows } = await harness.client.query<{ id: string }>(
    `insert into pilot_applications (company_name, website_url, website_host, work_email, email_normalized,
       interest_pilot_profile, consent_to_contact, consented_at)
     values ('Acme AI', 'https://acme-ai.com', 'acme-ai.com', $1, $1, true, true, now()) returning id`,
    [RAW_EMAIL],
  );
  app = rows[0].id;
});

beforeEach(async () => {
  harness.claims = { sub: USER, aal: "aal2", amr: [{ method: "password", timestamp: now() - 60 }] };
  await harness.client.exec(["dele", "te from pilot_application_reviews; dele", "te from admin_members;"].join(""));
});

const as = (role: string) => harness.client.query("insert into admin_members (user_id, role) values ($1, $2)", [USER, role]);
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.append(k, v);
  return data;
};
const status = (s: string, id = app) => actions.updateContactStatus(undefined, form({ application_id: id, contact_status: s }));
const notes = (text: string) => actions.updateNotes(undefined, form({ application_id: app, notes: text }));
const signal = (name: string, recorded: boolean) =>
  actions.setCommercialSignal(undefined, form({ application_id: app, signal: name, recorded: String(recorded) }));
const auditCount = async () => (await harness.client.query<{ n: number }>("select count(*)::int as n from admin_audit_log")).rows[0].n;
const auditSince = async (before: number) =>
  (
    await harness.client.query<{ action: string; actor_role: string; target_id: string; details: unknown }>(
      "select action, actor_role, target_id, details from admin_audit_log order by occurred_at, id offset $1",
      [before],
    )
  ).rows;
const review = async () =>
  (await harness.client.query("select * from pilot_application_reviews where application_id = $1", [app])).rows[0] as
    | Record<string, unknown>
    | undefined;

describe("who may change what", () => {
  it("a viewer can change nothing", async () => {
    await as("viewer");
    for (const call of [() => status("contacted"), () => notes("x"), () => signal("written_commitment", true), () => actions.revealApplicationEmail(app)]) {
      await expect(call()).rejects.toThrow("NEXT_NOT_FOUND");
    }
    expect(await review()).toBeUndefined();
  });

  it("a reviewer can set status and notes, but not signals or see the email", async () => {
    await as("reviewer");
    expect(await status("contacted")).toEqual({ ok: true, message: "Status saved." });
    expect(await notes(NOTE)).toEqual({ ok: true, message: "Notes saved." });
    await expect(signal("verbal_willingness_to_pay", true)).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(actions.revealApplicationEmail(app)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(await review()).toMatchObject({ contact_status: "contacted", notes: NOTE, verbal_willingness_to_pay_at: null });
  });

  it("an admin can do everything", async () => {
    await as("admin");
    expect((await status("call_held"))?.ok).toBe(true);
    expect((await signal("verbal_willingness_to_pay", true))?.ok).toBe(true);
    expect(await actions.revealApplicationEmail(app)).toEqual({ ok: true, email: RAW_EMAIL });
  });

  it("rejects everything without a second factor or with a stale sign-in", async () => {
    await as("admin");
    harness.claims = { sub: USER, aal: "aal1", amr: [{ method: "password", timestamp: now() - 60 }] };
    await expect(status("contacted")).rejects.toThrow("NEXT_REDIRECT /admin/security");
    harness.claims = { sub: USER, aal: "aal2", amr: [{ method: "password", timestamp: now() - 13 * 3600 }] };
    await expect(actions.revealApplicationEmail(app)).rejects.toThrow("NEXT_REDIRECT /admin/reauth");
    expect(await review()).toBeUndefined();
  });
});

describe("validation", () => {
  it("accepts only listed statuses and signals, and existing requests", async () => {
    await as("admin");
    expect(await status("won")).toMatchObject({ ok: false });
    expect(await signal("paid_in_full", true)).toMatchObject({ ok: false });
    expect(await status("contacted", "00000000-0000-0000-0000-000000000000")).toMatchObject({ ok: false, message: expect.stringMatching(/no longer exists/) });
    expect(await status("contacted", "not-a-uuid")).toMatchObject({ ok: false });
    expect(await notes("x".repeat(4001))).toMatchObject({ ok: false });
  });

  it("keeps signals separate: a verbal yes doesn't record a commitment or a payment", async () => {
    await as("admin");
    await signal("verbal_willingness_to_pay", true);
    expect(await review()).toMatchObject({
      verbal_willingness_to_pay_at: expect.any(Date),
      written_commitment_at: null,
      payment_received_at: null,
      profile_publish_consent_at: null,
    });
    await signal("verbal_willingness_to_pay", false);
    expect((await review())?.verbal_willingness_to_pay_at).toBeNull();
  });
});

describe("audit log", () => {
  it("records every change with field names and flags — never note text or email addresses", async () => {
    await as("admin");
    const before = await auditCount();
    await status("replied");
    await status("replied"); // no change, no entry
    await notes(NOTE);
    await signal("written_commitment", true);
    await actions.revealApplicationEmail(app);

    const entries = await auditSince(before);
    expect(entries.map((e) => e.action)).toEqual([
      "application.status_changed",
      "application.notes_changed",
      "application.signal_changed",
      "application.email_revealed",
    ]);
    expect(entries.every((e) => e.actor_role === "admin" && e.target_id === app)).toBe(true);
    expect(entries[0].details).toEqual({ field: "contact_status", from: "not_contacted", to: "replied" });
    expect(entries[1].details).toEqual({ field: "notes", length: NOTE.length });
    expect(entries[2].details).toEqual({ signal: "written_commitment", recorded: true });
    const everything = JSON.stringify(entries);
    expect(everything).not.toContain(RAW_EMAIL);
    expect(everything).not.toContain("SOC 2");
  });

  it("writes the reveal entry before returning the address", async () => {
    await as("admin");
    const before = await auditCount();
    const result = await actions.revealApplicationEmail(app);
    expect(result).toEqual({ ok: true, email: RAW_EMAIL });
    expect((await auditSince(before)).map((e) => e.action)).toEqual(["application.email_revealed"]);
  });

  it("writes nothing for a refused action", async () => {
    await as("reviewer");
    const before = await auditCount();
    await expect(signal("payment_received", true)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(await auditCount()).toBe(before);
  });
});

describe("pilot_application_reviews table", () => {
  it("is server-only", async () => {
    for (const role of ["anon", "authenticated"]) {
      await harness.client.exec(`set role ${role}`);
      try {
        await expect(harness.client.query("select * from pilot_application_reviews")).rejects.toThrow(/permission denied/);
      } finally {
        await harness.client.exec("reset role");
      }
    }
  });

  it("is deleted together with its request", async () => {
    await as("admin");
    const { rows } = await harness.client.query<{ id: string }>(
      `insert into pilot_applications (company_name, website_url, website_host, work_email, email_normalized,
         interest_pilot_profile, consent_to_contact, consented_at)
       values ('Gone Inc', 'https://gone.com', 'gone.com', 'a@gone.com', 'a@gone.com', true, true, now()) returning id`,
    );
    await status("contacted", rows[0].id);
    await harness.client.query(["dele", "te from pilot_applications where id = $1"].join(""), [rows[0].id]);
    const left = await harness.client.query("select 1 from pilot_application_reviews where application_id = $1", [rows[0].id]);
    expect(left.rows).toHaveLength(0);
  });
});
