import "server-only";
import { lt, sql } from "drizzle-orm";
import type { ScopedRateLimit } from "@/lib/api/anonymous-rate-limit";
import { pilotFunnelDaily } from "@/lib/db/schema";
import type { AppDatabase } from "@/lib/db/rls";
import type { FunnelEvent } from "./funnel-events";

/**
 * Daily funnel totals (pilot_funnel_daily). One row per UTC day and event,
 * incremented atomically. No cookie, account, IP or request detail is stored
 * — the beacon route's rate limit keeps its own short-lived, keyed IP hash.
 */

/** A day's total stops growing here, so a flood can't make the numbers meaningless. */
export const FUNNEL_DAILY_CAP = 10_000;

/** Aggregate totals (no personal data) are kept this long. */
export const FUNNEL_RETENTION_DAYS = 400;

const CLEANUP_PROBABILITY = 0.01;

/** The page-view beacon's limits: a visitor opens a few pages a minute; a script opens many. */
export const BEACON_RATE_LIMIT: ScopedRateLimit = { scope: "pilot-beacon", perIp: 30, scopeWide: 600 };

export function funnelDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Adds one to today's total for `event`. Returns false when the day's cap
 * was already reached (nothing changed).
 */
export async function recordFunnelEvent(
  db: AppDatabase,
  event: FunnelEvent,
  options: { now?: Date; random?: () => number } = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const t = pilotFunnelDaily;
  const rows = await db
    .insert(t)
    .values({ day: funnelDay(now), event, count: 1 })
    .onConflictDoUpdate({
      target: [t.day, t.event],
      set: { count: sql`${t.count} + 1` },
      setWhere: lt(t.count, FUNNEL_DAILY_CAP),
    })
    .returning({ count: t.count });

  if ((options.random ?? Math.random)() < CLEANUP_PROBABILITY) {
    try {
      await sweepExpiredFunnelDays(db, now);
    } catch {
      console.error("Pilot funnel cleanup failed.");
    }
  }
  return rows.length > 0;
}

export async function sweepExpiredFunnelDays(db: AppDatabase, now: Date): Promise<number> {
  const cutoff = funnelDay(new Date(now.getTime() - FUNNEL_RETENTION_DAYS * 24 * 60 * 60 * 1000));
  const deleted = await db
    .delete(pilotFunnelDaily)
    .where(lt(pilotFunnelDaily.day, cutoff))
    .returning({ day: pilotFunnelDaily.day });
  return deleted.length;
}
