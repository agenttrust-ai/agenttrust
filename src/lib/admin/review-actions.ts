"use server";

import { revalidatePath } from "next/cache";
import { loggableError } from "@/lib/db/safe-error";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { pilotApplications } from "@/lib/db/schema";
import { withServerContext } from "@/lib/db/rls";
import { requireAdmin } from "./auth";
import { recordAdminAudit } from "./audit";
import { applicationExists, getReview, signalPatch, upsertReview } from "./review";
import {
  COMMERCIAL_SIGNALS,
  CONTACT_STATUSES,
  NOTES_MAX,
  type CommercialSignal,
  type ContactStatus,
  type ReviewActionState,
} from "./review-options";

/**
 * Admin changes to a pilot request. Each action checks its own role first
 * (server actions are reachable by direct POST), then makes the change and
 * writes its audit entry in one transaction. Audit details hold field names,
 * statuses and flags — never note text or email addresses.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND: ReviewActionState = { ok: false, message: "That request no longer exists." };
const FAILED: ReviewActionState = { ok: false, message: "Couldn't save. Try again." };

function applicationIdFrom(form: FormData): string | null {
  const id = String(form.get("application_id") ?? "");
  return UUID.test(id) ? id : null;
}

/** Reviewer or admin: set how far contact with the vendor has got. */
export async function updateContactStatus(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  const admin = await requireAdmin("reviewer");
  const applicationId = applicationIdFrom(form);
  const status = String(form.get("contact_status") ?? "");
  if (!applicationId) return NOT_FOUND;
  if (!CONTACT_STATUSES.some((s) => s.value === status)) return { ok: false, message: "Choose a status from the list." };
  try {
    const changed = await withServerContext(db, async (tx) => {
      if (!(await applicationExists(tx, applicationId))) return null;
      const before = await getReview(tx, applicationId);
      if (before.contactStatus === status) return false;
      await upsertReview(tx, applicationId, admin.userId, { contactStatus: status as ContactStatus }, new Date());
      await recordAdminAudit(tx, admin, {
        action: "application.status_changed",
        targetType: "application",
        targetId: applicationId,
        details: { field: "contact_status", from: before.contactStatus, to: status },
      });
      return true;
    });
    if (changed === null) return NOT_FOUND;
    revalidatePath(`/admin/applications/${applicationId}`);
    return { ok: true, message: changed ? "Status saved." : "No change." };
  } catch (error) {
    console.error("Updating a contact status failed:", loggableError(error));
    return FAILED;
  }
}

/** Reviewer or admin: replace the internal notes. Only their length is audited. */
export async function updateNotes(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  const admin = await requireAdmin("reviewer");
  const applicationId = applicationIdFrom(form);
  if (!applicationId) return NOT_FOUND;
  const notes = String(form.get("notes") ?? "")
    .replace(/[^\P{Cc}\n\t]/gu, "")
    .trim();
  if (notes.length > NOTES_MAX) return { ok: false, message: `Notes can be at most ${NOTES_MAX} characters.` };
  try {
    const saved = await withServerContext(db, async (tx) => {
      if (!(await applicationExists(tx, applicationId))) return false;
      await upsertReview(tx, applicationId, admin.userId, { notes: notes || null }, new Date());
      await recordAdminAudit(tx, admin, {
        action: "application.notes_changed",
        targetType: "application",
        targetId: applicationId,
        details: { field: "notes", length: notes.length },
      });
      return true;
    });
    if (!saved) return NOT_FOUND;
    revalidatePath(`/admin/applications/${applicationId}`);
    return { ok: true, message: "Notes saved." };
  } catch (error) {
    console.error("Updating notes failed:", loggableError(error));
    return FAILED;
  }
}

/** Admin only: record or clear one commercial signal, stamped with the current time. */
export async function setCommercialSignal(_prev: ReviewActionState, form: FormData): Promise<ReviewActionState> {
  const admin = await requireAdmin("admin");
  const applicationId = applicationIdFrom(form);
  const signal = String(form.get("signal") ?? "");
  const recorded = form.get("recorded") === "true";
  if (!applicationId) return NOT_FOUND;
  if (!COMMERCIAL_SIGNALS.some((s) => s.value === signal)) return { ok: false, message: "Unknown signal." };
  try {
    const saved = await withServerContext(db, async (tx) => {
      if (!(await applicationExists(tx, applicationId))) return false;
      await upsertReview(tx, applicationId, admin.userId, signalPatch(signal as CommercialSignal, recorded, new Date()), new Date());
      await recordAdminAudit(tx, admin, {
        action: "application.signal_changed",
        targetType: "application",
        targetId: applicationId,
        details: { signal, recorded },
      });
      return true;
    });
    if (!saved) return NOT_FOUND;
    revalidatePath(`/admin/applications/${applicationId}`);
    return { ok: true, message: recorded ? "Recorded." : "Cleared." };
  } catch (error) {
    console.error("Updating a commercial signal failed:", loggableError(error));
    return FAILED;
  }
}

export type RevealResult = { ok: true; email: string } | { ok: false; message: string };

/** Admin only: the full work email, once, after writing an audit entry. */
export async function revealApplicationEmail(applicationId: string): Promise<RevealResult> {
  const admin = await requireAdmin("admin");
  if (!UUID.test(applicationId)) return { ok: false, message: "That request no longer exists." };
  try {
    const email = await withServerContext(db, async (tx) => {
      const [row] = await tx
        .select({ email: pilotApplications.workEmail })
        .from(pilotApplications)
        .where(eq(pilotApplications.id, applicationId))
        .limit(1);
      if (!row) return null;
      // Recorded before the address is returned; if this fails, nothing is shown.
      await recordAdminAudit(tx, admin, {
        action: "application.email_revealed",
        targetType: "application",
        targetId: applicationId,
      });
      return row.email;
    });
    return email ? { ok: true, email } : { ok: false, message: "That request no longer exists." };
  } catch (error) {
    console.error("Revealing an email failed:", loggableError(error));
    return { ok: false, message: "Couldn't load the address. Try again." };
  }
}

