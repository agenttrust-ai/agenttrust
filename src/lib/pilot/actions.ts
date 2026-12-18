"use server";

import { headers } from "next/headers";
import { loggableError } from "@/lib/db/safe-error";
import { db } from "@/lib/db";
import { withDbErrorNormalization } from "@/lib/db/rls";
import { checkScopedRateLimit } from "@/lib/api/anonymous-rate-limit";
import { SUPPORT_EMAIL } from "@/lib/contact";
import type { PilotFormState } from "./application-options";
import {
  FORM_RATE_LIMIT,
  looksAutomated,
  readFormValues,
  parsePilotApplication,
  savePilotApplication,
  sweepExpiredPilotApplications,
} from "./application";
import { recordFunnelEvent } from "./funnel";

/**
 * Saves a pilot request from /pilot/apply. Public and anonymous, like any
 * server action: everything is checked here. A bot (honeypot filled, or
 * submitted faster than a person types) gets the same success message as a
 * person, and nothing is saved. A repeat request gets the same message too,
 * so the form never reveals whether an email was already on file.
 */
export async function submitPilotApplication(_prev: PilotFormState, form: FormData): Promise<PilotFormState> {
  const now = new Date();
  if (looksAutomated(form, now)) return { status: "success" };

  // Validate first: input errors never touch the database or use up a rate-limit slot.
  const parsed = parsePilotApplication(form);
  if (!parsed.ok) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: parsed.fieldErrors,
      values: parsed.values,
    };
  }

  // Fails closed: a busy network and an unreachable database look the same here.
  const request = new Request("https://getagenttrust.com/pilot/apply", { headers: await headers() });
  const limit = await checkScopedRateLimit(db, request, FORM_RATE_LIMIT);
  if (!limit.allowed) {
    return {
      status: "error",
      message: `We can't take your request right now. Wait a minute and try again, or email us at ${SUPPORT_EMAIL}.`,
      values: readFormValues(form),
    };
  }

  try {
    await withDbErrorNormalization(() => savePilotApplication(db, parsed.application, now));
  } catch (error) {
    console.error("Saving a pilot request failed:", loggableError(error));
    return {
      status: "error",
      message: `We couldn't save your request. Try again, or email us at ${SUPPORT_EMAIL}.`,
      values: readFormValues(form),
    };
  }

  // Measurement and retention never decide the outcome above.
  try {
    await recordFunnelEvent(db, "form_submit", { now });
    await sweepExpiredPilotApplications(db, now);
  } catch {
    console.error("Pilot request bookkeeping failed.");
  }
  return { status: "success" };
}

