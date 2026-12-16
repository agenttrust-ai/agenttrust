/**
 * The pilot funnel's events, shared by the client beacon and the server.
 * Each is a separate daily total: a page view is never a click, and a form
 * start is never a submit. Badge events are deliberately absent — the badge
 * is planned, not available — and offline outcomes (replies, calls, consent,
 * willingness to pay, payment) are recorded by hand outside this system.
 *
 * Must match the CHECK constraint on pilot_funnel_daily.event (migration 0013).
 */
export const FUNNEL_EVENTS = ["view_home", "view_pilot", "view_sample", "form_start", "form_submit"] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

/** Events a browser may report. form_submit is counted only by the server, when a request is saved. */
export const CLIENT_FUNNEL_EVENTS = ["view_home", "view_pilot", "view_sample", "form_start"] as const;
export type ClientFunnelEvent = (typeof CLIENT_FUNNEL_EVENTS)[number];

export const FUNNEL_BEACON_PATH = "/api/pilot-events";

export function isClientFunnelEvent(value: unknown): value is ClientFunnelEvent {
  return typeof value === "string" && (CLIENT_FUNNEL_EVENTS as readonly string[]).includes(value);
}
