import { NextResponse } from "next/server";
import { loggableError } from "@/lib/db/safe-error";
import type { NextRequest } from "next/server";
import { timingSafeEqual, createHash } from "node:crypto";
import { env } from "@/lib/config.server";
import { db } from "@/lib/db";
import {
  HEALTH_CHECK_MAX_AGENTS_PER_RUN,
  runHealthCheckBatch,
} from "@/lib/monitoring/run-batch";

// Never statically rendered/cached — this is invoked by Vercel Cron, not a browser.
export const dynamic = "force-dynamic";

// Pinned to the project's verified 300s function limit. The batch runner
// stops starting new checks at 240s (HEALTH_CHECK_TIME_BUDGET_MS) so it
// always finishes well inside this.
export const maxDuration = 300;

/**
 * Constant-time comparison for the cron bearer token — a plain `!==` leaks
 * timing information proportional to the matching prefix length. Hashing
 * both sides first also sidesteps `timingSafeEqual`'s requirement that both
 * buffers be the same length (a wrong-length guess would otherwise throw
 * before any comparison happens, which is itself a — smaller, but real —
 * timing/behavioral signal).
 */
function safeEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Not part of the public API surface — /api/internal/* is only ever called
 * by Vercel Cron (which sends `Authorization: Bearer $CRON_SECRET`
 * automatically when CRON_SECRET is set on the project) or manually by an
 * operator holding that same secret. No user session or API key can reach
 * this route.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !safeEqual(authHeader, `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runHealthCheckBatch(
      db,
      HEALTH_CHECK_MAX_AGENTS_PER_RUN,
    );
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("Health check cron run failed:", loggableError(error));
    return NextResponse.json(
      { ok: false, error: "Internal error" },
      { status: 500 },
    );
  }
}
