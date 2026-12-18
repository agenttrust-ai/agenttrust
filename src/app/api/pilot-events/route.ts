import { db } from "@/lib/db";
import { loggableError } from "@/lib/db/safe-error";
import { checkScopedRateLimit } from "@/lib/api/anonymous-rate-limit";
import { isClientFunnelEvent } from "@/lib/pilot/funnel-events";
import { BEACON_RATE_LIMIT, recordFunnelEvent } from "@/lib/pilot/funnel";

/**
 * POST /api/pilot-events — the pilot funnel beacon. Counts one page view or
 * form start, as a daily total with no identifier. Accepts only same-origin
 * requests from this site's own pages, a short JSON body naming one listed
 * event, and a few requests per minute per IP. Responses carry no data.
 */
export const dynamic = "force-dynamic";

/** One tiny insert; a beacon never needs long. */
export const maxDuration = 10;

const MAX_BODY_BYTES = 256;
const AUTOMATED_AGENT = /bot|crawler|spider|slurp|preview|headless/i;

const empty = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  // Browsers without Fetch Metadata: fall back to the Origin header.
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return empty(403);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return empty(413);
  let event: unknown;
  try {
    event = (JSON.parse(raw) as { event?: unknown }).event;
  } catch {
    return empty(400);
  }
  if (!isClientFunnelEvent(event)) return empty(400);

  // Crawlers and link previews that run scripts aren't visitors.
  if (AUTOMATED_AGENT.test(request.headers.get("user-agent") ?? "")) return empty(204);

  const limit = await checkScopedRateLimit(db, request, BEACON_RATE_LIMIT);
  if (!limit.allowed) return empty(429);

  try {
    await recordFunnelEvent(db, event);
  } catch (error) {
    console.error("Pilot funnel event failed:", loggableError(error));
    return empty(503);
  }
  return empty(204);
}
