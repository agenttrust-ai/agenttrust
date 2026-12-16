import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

// The route imports the app's `db`; point it at an in-memory PGlite database
// so these tests never reach a real one.
const harness = vi.hoisted(() => ({ client: null as unknown as PGlite }));
vi.mock("@/lib/db", async () => {
  const { createTestDb } = await import("@/lib/db/test-harness");
  const created = await createTestDb();
  harness.client = created.client;
  return { db: created.db };
});

type Handler = (req: Request) => Promise<Response>;
let POST: Handler;

beforeAll(async () => {
  ({ POST } = await import("./route"));
});

beforeEach(async () => {
  await harness.client.exec("truncate pilot_funnel_daily; truncate anonymous_rate_limits;");
});

const URL_ = "https://getagenttrust.com/api/pilot-events";
let ipCounter = 0;

function beacon(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(URL_, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      "user-agent": "Mozilla/5.0 (Macintosh) Safari/605.1.15",
      "x-forwarded-for": `203.0.113.${(ipCounter++ % 200) + 1}`,
      ...headers,
    },
  });
}

async function total(event: string): Promise<number> {
  const { rows } = await harness.client.query<{ n: number }>(
    "select coalesce(sum(count), 0)::int as n from pilot_funnel_daily where event = $1",
    [event],
  );
  return rows[0].n;
}

describe("POST /api/pilot-events", () => {
  it("counts a same-origin page view and returns no data", async () => {
    const res = await POST(beacon({ event: "view_pilot" }));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await total("view_pilot")).toBe(1);
  });

  it("keeps each event separate", async () => {
    await POST(beacon({ event: "view_home" }));
    await POST(beacon({ event: "form_start" }));
    expect(await total("view_home")).toBe(1);
    expect(await total("form_start")).toBe(1);
    expect(await total("view_pilot")).toBe(0);
  });

  it("rejects cross-site requests", async () => {
    for (const site of ["cross-site", "same-site", "none"]) {
      expect((await POST(beacon({ event: "view_home" }, { "sec-fetch-site": site }))).status, site).toBe(403);
    }
    expect(await total("view_home")).toBe(0);
  });

  it("falls back to the Origin header when Fetch Metadata is missing", async () => {
    const noFetchMetadata = (origin?: string) => {
      const req = beacon({ event: "view_home" }, origin ? { origin } : {});
      req.headers.delete("sec-fetch-site");
      return req;
    };
    expect((await POST(noFetchMetadata("https://getagenttrust.com"))).status).toBe(204);
    expect((await POST(noFetchMetadata("https://evil.example"))).status).toBe(403);
    expect((await POST(noFetchMetadata())).status).toBe(403);
  });

  it("accepts only the listed browser events — never form_submit or badge events", async () => {
    for (const event of ["form_submit", "badge_click", "badge_image_load", "view_admin", 7]) {
      expect((await POST(beacon({ event }))).status, String(event)).toBe(400);
    }
    expect((await POST(beacon("not json"))).status).toBe(400);
    expect((await POST(beacon({ event: "view_home", pad: "x".repeat(400) }))).status).toBe(413);
    expect(await total("form_submit")).toBe(0);
  });

  it("ignores crawlers without counting them", async () => {
    const res = await POST(beacon({ event: "view_home" }, { "user-agent": "Googlebot/2.1" }));
    expect(res.status).toBe(204);
    expect(await total("view_home")).toBe(0);
  });

  it("rate-limits one IP and fails closed without an IP", async () => {
    const ip = { "x-forwarded-for": "198.51.100.9" };
    const statuses: number[] = [];
    for (let i = 0; i < 32; i++) statuses.push((await POST(beacon({ event: "view_home" }, ip))).status);
    expect(statuses.slice(0, 30).every((s) => s === 204)).toBe(true);
    expect(statuses.slice(30)).toEqual([429, 429]);
    expect(await total("view_home")).toBe(30);

    const noIp = beacon({ event: "view_home" });
    noIp.headers.delete("x-forwarded-for");
    expect((await POST(noIp)).status).toBe(429);
  });

  it("stores no IP or identifier in the funnel table", async () => {
    await POST(beacon({ event: "view_sample" }));
    const { fields } = await harness.client.query("select * from pilot_funnel_daily limit 1");
    expect(fields.map((f) => f.name).sort()).toEqual(["count", "day", "event"]);
  });
});
