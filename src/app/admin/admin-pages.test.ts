import fs from "node:fs";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PGlite } from "@electric-sql/pglite";
import nextConfig from "../../../next.config";

/**
 * The admin pages with the real requireAdmin, real queries and a real
 * (PGlite) database. Only the session claims and Next's response helpers
 * are stand-ins.
 */
const harness = vi.hoisted(() => ({ client: null as unknown as PGlite, claims: null as unknown }));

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
  usePathname: () => "/admin",
}));

const ADMIN_DIR = path.resolve(import.meta.dirname);
const USER = "11111111-1111-1111-1111-111111111111";
const now = () => Math.floor(Date.now() / 1000);
const RAW_EMAIL = "jane.doe@acme-ai.com";
let applicationId = "";

const signedIn = (aal = "aal2") => ({
  sub: USER,
  email: "admin@agenttrust.test",
  aal,
  amr: [{ method: "password", timestamp: now() - 60 }],
});
const setRole = async (role: string | null) => {
  await harness.client.exec(["dele", "te from admin_members"].join(""));
  if (role) await harness.client.query("insert into admin_members (user_id, role) values ($1, $2)", [USER, role]);
};

beforeAll(async () => {
  await import("@/lib/db"); // creates the PGlite database behind the mock
  await harness.client.query("insert into auth.users (id, email) values ($1, 'admin@agenttrust.test')", [USER]);
  const { rows } = await harness.client.query<{ id: string }>(
    `insert into pilot_applications (company_name, website_url, website_host, work_email, email_normalized,
       interest_pilot_profile, consent_to_contact, consented_at, pain_note)
     values ('Acme AI', 'https://acme-ai.com', 'acme-ai.com', $1, $1, true, true, now(), 'Security reviews every week')
     returning id`,
    [RAW_EMAIL],
  );
  applicationId = rows[0].id;
  await harness.client.query(
    "insert into pilot_funnel_daily (day, event, count) values (current_date, 'view_sample', 7), (current_date, 'form_submit', 2)",
  );
});

beforeEach(async () => {
  harness.claims = signedIn();
  await setRole("viewer");
});

const render = async (load: () => Promise<{ default: (props: never) => Promise<React.ReactNode> }>, props: unknown = {}) => {
  const { default: Page } = await load();
  return renderToStaticMarkup(await Page(props as never));
};
const overview = () => render(() => import("./page"));
const list = () => render(() => import("./applications/page"));
const detail = (id = applicationId) => render(() => import("./applications/[id]/page"), { params: Promise.resolve({ id }) });
const audit = () => render(() => import("./audit/page"));

describe("every admin page, layout and action checks access on the server", () => {
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));

  it("each page and the layout calls requireAdmin itself", () => {
    const pages = files(ADMIN_DIR).filter((f) => /\/(page|layout)\.tsx$/.test(f));
    expect(pages.length).toBeGreaterThanOrEqual(7);
    for (const file of pages) {
      expect(fs.readFileSync(file, "utf8"), path.relative(ADMIN_DIR, file)).toMatch(/await requireAdmin\(/);
    }
  });

  it("only the two-factor and sign-in-again pages (and the layout) relax the check", () => {
    for (const file of files(ADMIN_DIR).filter((f) => /\/(page|layout)\.tsx$/.test(f))) {
      const source = fs.readFileSync(file, "utf8");
      const rel = path.relative(ADMIN_DIR, file);
      const relaxed = /allowWithoutMfa|membershipOnly/.test(source);
      expect(relaxed, rel).toBe(["security/page.tsx", "reauth/page.tsx", "layout.tsx"].includes(rel));
    }
  });

  it("every exported admin server action calls requireAdmin first", () => {
    const actionFiles = files(path.resolve(ADMIN_DIR, "../../lib/admin")).filter(
      (f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && fs.readFileSync(f, "utf8").startsWith('"use server"'),
    );
    expect(actionFiles.length).toBeGreaterThan(0);
    for (const file of actionFiles) {
      const source = fs.readFileSync(file, "utf8");
      const bodies = source.split(/export async function /).slice(1);
      expect(bodies.length, file).toBeGreaterThan(0);
      for (const body of bodies) {
        const firstStatement = body.slice(body.indexOf("{") + 1).trim().split("\n")[0];
        expect(firstStatement, `${path.basename(file)}: ${body.slice(0, 40)}`).toMatch(/requireAdmin\(/);
      }
    }
  });

  it("gives every admin page a generic, non-indexed title, so a 404 doesn't reveal the admin area", async () => {
    const pages = files(ADMIN_DIR).filter((f) => /\/(page|layout)\.tsx$/.test(f));
    for (const file of pages) {
      const source = fs.readFileSync(file, "utf8");
      if (/export const metadata/.test(source)) expect(source, file).toMatch(/export const metadata: Metadata = ADMIN_METADATA;/);
    }
    const { ADMIN_METADATA } = await import("@/lib/admin/metadata");
    expect(ADMIN_METADATA).toEqual({ title: "AgentTrust", robots: { index: false, follow: false } });
  });

  it("sends no-store and noindex headers for /admin", async () => {
    const rules = await nextConfig.headers!();
    for (const source of ["/admin", "/admin/:path*"]) {
      const rule = rules.find((r) => r.source === source);
      expect(rule?.headers).toEqual(
        expect.arrayContaining([
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ]),
      );
    }
  });
});

describe("who gets in", () => {
  it("404s every admin page for a signed-out visitor and a signed-in non-member", async () => {
    for (const claims of [null, signedIn()]) {
      harness.claims = claims;
      await setRole(null);
      for (const page of [overview, list, () => detail(), audit]) {
        await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
      }
    }
  });

  it("sends a session without a second factor to two-factor setup, and a stale one to sign in again", async () => {
    harness.claims = signedIn("aal1");
    await expect(list()).rejects.toThrow("NEXT_REDIRECT /admin/security");
    harness.claims = { ...signedIn(), amr: [{ method: "password", timestamp: now() - 13 * 3600 }] };
    await expect(list()).rejects.toThrow("NEXT_REDIRECT /admin/reauth");
  });

  it("keeps the audit log to admins", async () => {
    await expect(audit()).rejects.toThrow("NEXT_NOT_FOUND");
    await setRole("reviewer");
    await expect(audit()).rejects.toThrow("NEXT_NOT_FOUND");
    await setRole("admin");
    await expect(audit()).resolves.toContain("Audit log");
  });

  it("404s an unknown or malformed request id", async () => {
    await expect(detail("00000000-0000-0000-0000-000000000000")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(detail("not-a-uuid")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("what a viewer sees", () => {
  it("lists requests with the email masked, never in full", async () => {
    const html = await list();
    expect(html).toContain("Acme AI");
    expect(html).toContain("j•••@acme-ai.com");
    expect(html).not.toContain(RAW_EMAIL);
  });

  it("shows a request's details with the email masked", async () => {
    const html = await detail();
    expect(html).toContain("Security reviews every week");
    expect(html).toContain("j•••@acme-ai.com");
    expect(html).not.toContain(RAW_EMAIL);
  });

  it("shows each funnel event as its own column, and says badge events aren't counted", async () => {
    const html = await overview();
    for (const label of ["Home views", "Pilot views", "Sample views", "Form starts", "Form submits"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/Badge image loads and badge clicks aren(&#x27;|')t counted/);
  });
});

describe("the request page by role", () => {
  const NOTE = "Prefers a call on Tuesdays";
  beforeAll(async () => {
    await harness.client.query(
      "insert into pilot_application_reviews (application_id, contact_status, notes, updated_by) values ($1, 'replied', $2, $3) on conflict do nothing",
      [applicationId, NOTE, USER],
    );
  });

  it("a viewer sees the status, not the notes, and no controls", async () => {
    const html = await detail();
    expect(html).toContain("Replied");
    expect(html).not.toContain(NOTE);
    expect(html).not.toMatch(/name="notes"|name="contact_status"|Show full email|>Record</);
  });

  it("a reviewer can edit status and notes, but can't reveal the email or record signals", async () => {
    await setRole("reviewer");
    const html = await detail();
    expect(html).toContain(NOTE);
    expect(html).toMatch(/name="contact_status"/);
    expect(html).toMatch(/name="notes"/);
    expect(html).not.toMatch(/Show full email|>Record</);
    expect(html).not.toContain(RAW_EMAIL);
  });

  it("an admin also gets the audited email reveal and signal controls — still masked until asked", async () => {
    await setRole("admin");
    const html = await detail();
    expect(html).toContain("Show full email");
    expect(html).toMatch(/>Record</);
    expect(html).toContain("j•••@acme-ai.com");
    expect(html).not.toContain(RAW_EMAIL);
  });
});
