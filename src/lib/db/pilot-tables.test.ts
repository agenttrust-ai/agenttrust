import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb } from "@/lib/db/test-harness";

/**
 * Migration 0013: pilot requests and funnel counts are server-only. The
 * database is built with Supabase's default privileges (every new public
 * table granted to anon/authenticated), so these tests fail if the
 * migration's REVOKE is ever dropped.
 */
const TABLES = ["pilot_applications", "pilot_funnel_daily"] as const;
const CLIENT_ROLES = ["anon", "authenticated"] as const;

let client: PGlite;

beforeEach(async () => {
  ({ client } = await createTestDb({ supabaseDefaultPrivileges: true }));
});

afterEach(async () => {
  await client.close();
});

async function asRole<T>(role: string, fn: () => Promise<T>): Promise<T> {
  await client.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await client.exec("reset role");
  }
}

const VALID = {
  company_name: "Example AI",
  website_url: "https://notes.example/",
  website_host: "notes.example",
  work_email: "Ops@Notes.Example",
  email_normalized: "ops@notes.example",
  interest_pilot_profile: true,
  consent_to_contact: true,
};

async function insertApplication(overrides: Record<string, unknown> = {}) {
  const row = { ...VALID, consented_at: new Date().toISOString(), ...overrides };
  const columns = Object.keys(row);
  const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
  return client.query(
    `insert into pilot_applications (${columns.join(", ")}) values (${placeholders})`,
    Object.values(row),
  );
}

/** Every kind of statement a client role might try through the Data API. */
function statementsFor(table: (typeof TABLES)[number]): string[] {
  const isFunnel = table === "pilot_funnel_daily";
  return [
    `select * from ${table}`,
    isFunnel
      ? `insert into ${table} (day, event, count) values (current_date, 'view_home', 1)`
      : `insert into ${table} (company_name) values ('x')`,
    `update ${table} set ${isFunnel ? "count = 0" : "company_name = 'x'"}`,
    ["dele", "te from ", table].join(""),
  ];
}

describe("pilot tables are server-only", () => {
  it("the default-privileges simulation really grants other new tables to client roles", async () => {
    await client.exec("create table public.privilege_probe (id int)");
    await expect(asRole("anon", () => client.query("select * from privilege_probe"))).resolves.toBeDefined();
  });

  for (const table of TABLES) {
    for (const role of CLIENT_ROLES) {
      it(`${role} cannot read or write ${table}`, async () => {
        for (const statement of statementsFor(table)) {
          await expect(asRole(role, () => client.query(statement)), `${role}: ${statement}`).rejects.toThrow(
            /permission denied/,
          );
        }
      });
    }

    it(`has row level security enabled on ${table}`, async () => {
      const { rows } = await client.query<{ relrowsecurity: boolean }>(
        "select relrowsecurity from pg_class where relname = $1",
        [table],
      );
      expect(rows[0]?.relrowsecurity).toBe(true);
    });
  }

  it("lets the server role write and read a request", async () => {
    await insertApplication();
    const { rows } = await client.query<{ n: number }>("select count(*)::int as n from pilot_applications");
    expect(rows[0].n).toBe(1);
  });
});

describe("pilot_applications constraints", () => {
  it("requires consent to contact", async () => {
    await expect(insertApplication({ consent_to_contact: false })).rejects.toThrow(/pilot_applications_consent_given/);
  });

  it("requires at least one interest", async () => {
    await expect(insertApplication({ interest_pilot_profile: false })).rejects.toThrow(
      /pilot_applications_some_interest/,
    );
  });

  it("accepts only the listed product categories and frequencies", async () => {
    await expect(insertApplication({ product_category: "crypto" })).rejects.toThrow(/product_category_valid/);
    await expect(insertApplication({ pain_frequency: "always" })).rejects.toThrow(/pain_frequency_valid/);
    await expect(
      insertApplication({ product_category: "meeting_notes", pain_frequency: "most_deals" }),
    ).resolves.toBeDefined();
  });

  it("caps free-text lengths", async () => {
    await expect(insertApplication({ pain_note: "x".repeat(281) })).rejects.toThrow(/pilot_applications_lengths/);
    await expect(insertApplication({ company_name: "x" })).rejects.toThrow(/pilot_applications_lengths/);
  });

  it("keeps one row per work email and website", async () => {
    await insertApplication();
    await expect(insertApplication()).rejects.toThrow(/pilot_applications_email_host_idx/);
    await expect(insertApplication({ website_host: "other.example" })).resolves.toBeDefined();
  });
});

describe("pilot_funnel_daily constraints", () => {
  it("accepts only the five funnel events", async () => {
    await expect(
      client.query("insert into pilot_funnel_daily (day, event, count) values (current_date, 'badge_click', 1)"),
    ).rejects.toThrow(/pilot_funnel_daily_event_valid/);
    await expect(
      client.query("insert into pilot_funnel_daily (day, event, count) values (current_date, 'form_submit', 1)"),
    ).resolves.toBeDefined();
  });
});
