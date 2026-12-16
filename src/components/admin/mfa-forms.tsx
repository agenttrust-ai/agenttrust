"use client";

import { useActionState, useState, useTransition } from "react";
import { startTotpEnrollment, verifyTotp, type EnrollResult, type VerifyState } from "@/lib/admin/mfa-actions";
import { Button } from "@/components/ui/button";
import { FormError, TextField } from "@/components/ui/text-field";

/** Enter a 6-digit code for an existing (or just-enrolled) TOTP factor. */
export function MfaVerifyForm({ factorId, submitLabel = "Verify" }: { factorId: string; submitLabel?: string }) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyTotp, undefined);
  return (
    <form action={action} className="flex max-w-xs flex-col gap-4">
      {state?.message && <FormError>{state.message}</FormError>}
      <input type="hidden" name="factor_id" value={factorId} />
      <TextField
        id="mfa-code"
        name="code"
        label="6-digit code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        autoFocus
      />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Checking…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** First-time setup: show the QR code and key once, then confirm with a code. */
export function MfaSetup() {
  const [enrollment, setEnrollment] = useState<EnrollResult | null>(null);
  const [pending, startTransition] = useTransition();

  if (enrollment?.ok) {
    return (
      <div className="flex flex-col gap-5">
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-muted">
          <li>Scan the QR code with an authenticator app (for example 1Password, Google Authenticator or Authy).</li>
          <li>Enter the 6-digit code it shows.</li>
        </ol>
        {/* eslint-disable-next-line @next/next/no-img-element -- a one-time data URI, not an optimizable asset */}
        <img
          src={enrollment.qrCodeUrl}
          alt="QR code for your authenticator app"
          width={176}
          height={176}
          className="rounded-md border border-border bg-white p-2"
        />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Can&apos;t scan it? Enter this key instead</summary>
          <p className="mt-2 font-mono text-sm break-all text-foreground">{enrollment.secret}</p>
        </details>
        <MfaVerifyForm factorId={enrollment.factorId} submitLabel="Turn on two-factor authentication" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {enrollment && !enrollment.ok && <FormError>{enrollment.message}</FormError>}
      <div>
        <Button onClick={() => startTransition(async () => setEnrollment(await startTotpEnrollment()))} disabled={pending}>
          {pending ? "Starting…" : "Set up two-factor authentication"}
        </Button>
      </div>
    </div>
  );
}
