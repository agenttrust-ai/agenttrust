"use client";

import { useActionState, useState, useTransition } from "react";
import {
  revealApplicationEmail,
  setCommercialSignal,
  updateContactStatus,
  updateNotes,
  type RevealResult,
} from "@/lib/admin/review-actions";
import { CONTACT_STATUSES, NOTES_MAX, type ContactStatus, type ReviewActionState } from "@/lib/admin/review-options";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { inputBaseClass, inputClass } from "@/components/ui/text-field";

function Result({ state }: { state: ReviewActionState }) {
  if (!state) return null;
  return (
    <p role="status" className={cx("text-sm", state.ok ? "text-muted" : "text-negative")}>
      {state.message}
    </p>
  );
}

export function ContactStatusForm({ applicationId, current }: { applicationId: string; current: ContactStatus }) {
  const [state, action, pending] = useActionState<ReviewActionState, FormData>(updateContactStatus, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="application_id" value={applicationId} />
      <div className="flex min-w-48 flex-col gap-1.5">
        <label htmlFor="contact-status" className="text-sm font-medium">
          Contact status
        </label>
        <select id="contact-status" name="contact_status" defaultValue={current} className={inputClass}>
          {CONTACT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Save status"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function NotesForm({ applicationId, current }: { applicationId: string; current: string | null }) {
  const [state, action, pending] = useActionState<ReviewActionState, FormData>(updateNotes, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="application_id" value={applicationId} />
      <label htmlFor="review-notes" className="text-sm font-medium">
        Internal notes
      </label>
      <textarea
        id="review-notes"
        name="notes"
        rows={5}
        maxLength={NOTES_MAX}
        defaultValue={current ?? ""}
        aria-describedby="review-notes-hint"
        className={cx(inputBaseClass, "py-2")}
      />
      <p id="review-notes-hint" className="text-xs text-muted">
        Seen by reviewers and admins only, and deleted with the request. Don&apos;t paste secrets or customer data.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Save notes"}
        </Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function SignalToggle({
  applicationId,
  signal,
  label,
  recorded,
}: {
  applicationId: string;
  signal: string;
  label: string;
  recorded: boolean;
}) {
  const [state, action, pending] = useActionState<ReviewActionState, FormData>(setCommercialSignal, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="application_id" value={applicationId} />
      <input type="hidden" name="signal" value={signal} />
      <input type="hidden" name="recorded" value={recorded ? "false" : "true"} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} aria-label={`${recorded ? "Clear" : "Record"}: ${label}`}>
        {recorded ? "Clear" : "Record"}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** Admins only: shows the full address after the server has written an audit entry. */
export function RevealEmail({ applicationId, masked }: { applicationId: string; masked: string }) {
  const [result, setResult] = useState<RevealResult | null>(null);
  const [pending, startTransition] = useTransition();
  if (result?.ok) return <span className="font-mono text-xs break-all">{result.email}</span>;
  return (
    <span className="flex flex-wrap items-center gap-3">
      <span className="font-mono text-xs">{masked}</span>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await revealApplicationEmail(applicationId)))}
      >
        {pending ? "Loading…" : "Show full email"}
      </Button>
      {result && !result.ok && <span className="text-sm text-negative">{result.message}</span>}
    </span>
  );
}
