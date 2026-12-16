import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb } from "@/lib/db/test-harness";
import type { AppDatabase } from "@/lib/db/rls";
import { pilotFunnelDaily } from "@/lib/db/schema";
import { CLIENT_FUNNEL_EVENTS, FUNNEL_EVENTS, isClientFunnelEvent } from "./funnel-events";
import { FUNNEL_DAILY_CAP, FUNNEL_RETENTION_DAYS, recordFunnelEvent, sweepExpiredFunnelDays } from "./funnel";

let client: PGlite;
let db: AppDatabase;

beforeEach(async () => {
  ({ client, db } = await createTestDb());
});

afterEach(async () => {
  await client.close();
});

const NOW = new Date("2026-12-16T12:00:00.000Z");
const never = () => 1;

async function totals() {
  const rows = await db.select().from(pilotFunnelDaily);
  return Object.fromEntries(rows.map((row) => [`${row.day}:${row.event}`, row.count]));
}

describe("funnel events", () => {
  it("keeps page views, form starts and form submits as separate events", () => {
    expect(FUNNEL_EVENTS).toEqual(["view_home", "view_pilot", "view_sample", "form_start", "form_submit"]);
  });

  it("lets browsers report views and form starts, never form submits or badge events", () => {
    expect(CLIENT_FUNNEL_EVENTS).not.toContain("form_submit");
    for (const event of ["form_submit", "badge_click", "badge_image_load", "payment", "", 1, null]) {
      expect(isClientFunnelEvent(event), String(event)).toBe(false);
    }
    expect(isClientFunnelEvent("view_sample")).toBe(true);
  });
});

describe("recordFunnelEvent", () => {
  it("adds to one daily total per event", async () => {
    await recordFunnelEvent(db, "view_home", { now: NOW, random: never });
    await recordFunnelEvent(db, "view_home", { now: NOW, random: never });
    await recordFunnelEvent(db, "view_pilot", { now: NOW, random: never });
    await recordFunnelEvent(db, "view_home", { now: new Date("2026-12-17T00:00:01Z"), random: never });
    expect(await totals()).toEqual({
      "2026-12-16:view_home": 2,
      "2026-12-16:view_pilot": 1,
      "2026-12-17:view_home": 1,
    });
  });

  it("stops at the daily cap", async () => {
    await db.insert(pilotFunnelDaily).values({ day: "2026-12-16", event: "form_start", count: FUNNEL_DAILY_CAP });
    expect(await recordFunnelEvent(db, "form_start", { now: NOW, random: never })).toBe(false);
    expect((await totals())["2026-12-16:form_start"]).toBe(FUNNEL_DAILY_CAP);
  });

  it("deletes totals older than the retention period, and only those", async () => {
    const old = new Date(NOW.getTime() - (FUNNEL_RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000);
    await recordFunnelEvent(db, "view_home", { now: old, random: never });
    await recordFunnelEvent(db, "view_home", { now: NOW, random: never });
    expect(await sweepExpiredFunnelDays(db, NOW)).toBe(1);
    expect(Object.keys(await totals())).toEqual(["2026-12-16:view_home"]);
  });
});
