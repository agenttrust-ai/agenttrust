import { inspect } from "node:util";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { FIELD } from "./application-options";
import { MIN_FILL_MS } from "./application";

// The action imports the app's `db`; point it at an in-memory PGlite
// database so these tests never reach a real one.
const harness = vi.hoisted(() => ({ client: null as unknown as PGlite, headers: new Headers() }));
vi.mock("@/lib/db", async () => {
  const { createTestDb } = await import("@/lib/db/test-harness");
  const created = await createTestDb();
  harness.client = created.client;
  return { db: created.db };
});
vi.mock("next/headers", () => ({ headers: async () => harness.headers }));

let submit: typeof import("./actions").submitPilotApplication;

beforeAll(async () => {
  ({ submitPilotApplication: submit } = await import("./actions"));
});

beforeEach(async () => {
  await harness.client.exec("truncate pilot_applications cascade; truncate pilot_funnel_daily; truncate anonymous_rate_limits;");
  harness.headers = new Headers({ "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 200) + 1}` });
});

function request(overrides: Record<string, string | string[]> = {}): FormData {
  const fields: Record<string, string | string[]> = {
    [FIELD.companyName]: "Acme AI",
    [FIELD.website]: "https://acme-ai.com",
    [FIELD.email]: "ops@acme-ai.com",
    [FIELD.interest]: ["pilot_profile"],
    [FIELD.consent]: "on",
    [FIELD.startedAt]: String(Date.now() - MIN_FILL_MS - 1_000),
    [FIELD.honeypot]: "",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  }
  return data;
}

async function count(sql: string): Promise<number> {
  const { rows } = await harness.client.query<{ n: number }>(sql);
  return rows[0].n;
}
const applications = () => count("select count(*)::int as n from pilot_applications");
const submits = () => count("select coalesce(sum(count), 0)::int as n from pilot_funnel_daily where event = 'form_submit'");

describe("submitPilotApplication", () => {
  it("saves a valid request and counts one form submit", async () => {
    expect(await submit(undefined, request())).toEqual({ status: "success" });
    expect(await applications()).toBe(1);
    expect(await submits()).toBe(1);
  });

  it("answers bots exactly like people, but saves nothing", async () => {
    for (const bot of [request({ [FIELD.honeypot]: "555-0100" }), request({ [FIELD.startedAt]: String(Date.now()) })]) {
      expect(await submit(undefined, bot)).toEqual({ status: "success" });
    }
    expect(await applications()).toBe(0);
    expect(await submits()).toBe(0);
  });

  it("returns field errors and the entered values, without saving", async () => {
    const result = await submit(undefined, request({ [FIELD.email]: "nope", [FIELD.consent]: "" }));
    expect(result?.status).toBe("error");
    if (result?.status !== "error") return;
    expect(result.fieldErrors).toMatchObject({ email: expect.any(String), consent: expect.any(String) });
    expect(result.values?.companyName).toBe("Acme AI");
    expect(JSON.stringify(result)).not.toContain(FIELD.honeypot);
    expect(await applications()).toBe(0);
  });

  it("gives a repeat request the same answer and keeps one row", async () => {
    expect(await submit(undefined, request())).toEqual({ status: "success" });
    expect(await submit(undefined, request({ [FIELD.email]: "OPS@acme-ai.com" }))).toEqual({ status: "success" });
    expect(await applications()).toBe(1);
    expect(await count("select submission_count as n from pilot_applications")).toBe(2);
  });

  it("limits one network to three requests a minute", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await submit(undefined, request({ [FIELD.website]: `https://acme-${i}.com` })));
    }
    expect(results.slice(0, 3)).toEqual([{ status: "success" }, { status: "success" }, { status: "success" }]);
    expect(results[3]).toMatchObject({ status: "error", message: expect.stringMatching(/can't take your request right now/) });
    expect(await applications()).toBe(3);
  });

  it("reports input errors without using a rate-limit slot", async () => {
    harness.headers = new Headers({ "x-forwarded-for": "198.51.100.77" });
    for (let i = 0; i < 5; i++) {
      expect(await submit(undefined, request({ [FIELD.email]: "nope" }))).toMatchObject({ status: "error", fieldErrors: { email: expect.any(String) } });
    }
    expect(await submit(undefined, request())).toEqual({ status: "success" });
  });

  it("fails closed when the client IP is unknown", async () => {
    harness.headers = new Headers();
    expect(await submit(undefined, request())).toMatchObject({ status: "error" });
    expect(await applications()).toBe(0);
  });

  it("never logs what the applicant typed when saving fails", async () => {
    const email = "private.person@secret-example.test";
    const note = "Our buyer is a hospital; please keep this confidential";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Make every new row fail its insert, the way a real database error would.
    await harness.client.exec("alter table pilot_applications add constraint test_reject_all check (false) not valid");
    try {
      const result = await submit(undefined, request({ [FIELD.email]: email, [FIELD.painNote]: note }));
      expect(result).toMatchObject({ status: "error", message: expect.stringMatching(/couldn't save your request/) });

      const logged = log.mock.calls.flat().map((arg) => (typeof arg === "string" ? arg : inspect(arg, { depth: 10 }))).join("\n");
      expect(log).toHaveBeenCalled();
      expect(logged).toMatch(/code=23514/);
      expect(logged).not.toContain(email);
      expect(logged).not.toContain("secret-example.test");
      expect(logged).not.toContain(note);
      expect(logged).not.toMatch(/params:|Failed query|Failing row contains/);
    } finally {
      await harness.client.exec("alter table pilot_applications drop constraint test_reject_all");
      log.mockRestore();
    }
    expect(await applications()).toBe(0);
  });
});
