"use client";

import { useEffect, useRef } from "react";
import { FUNNEL_BEACON_PATH, type ClientFunnelEvent } from "@/lib/pilot/funnel-events";

/**
 * Reports one funnel event to /api/pilot-events. No cookie, no identifier,
 * nothing about the visitor — just the event's name. Failures are ignored:
 * measurement must never get in the way of the page.
 */
export function sendFunnelEvent(event: ClientFunnelEvent): void {
  try {
    const body = JSON.stringify({ event });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon(FUNNEL_BEACON_PATH, new Blob([body], { type: "application/json" }))) return;
    }
    void fetch(FUNNEL_BEACON_PATH, {
      method: "POST",
      body,
      headers: { "content-type": "application/json" },
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch {
    // Never let measurement break the page.
  }
}

/**
 * Counts a page view once per page load, from the browser — so link
 * prefetches and visitors without JavaScript (mostly crawlers) aren't
 * counted. Renders nothing.
 */
export function FunnelBeacon({ event }: { event: Extract<ClientFunnelEvent, `view_${string}`> }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    sendFunnelEvent(event);
  }, [event]);
  return null;
}
