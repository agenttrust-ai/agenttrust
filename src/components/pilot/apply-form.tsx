"use client";

import { useActionState, useRef } from "react";
import Link from "next/link";
import { submitPilotApplication } from "@/lib/pilot/actions";
import {
  FIELD,
  INTERESTS,
  LIMITS,
  PAIN_FREQUENCIES,
  PRODUCT_CATEGORIES,
  type PilotFormField,
  type PilotFormState,
} from "@/lib/pilot/application-options";
import { sendFunnelEvent } from "@/components/pilot/funnel-beacon";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { IconAlert, IconCheck } from "@/components/ui/icons";
import { FormError, TextField, inputBaseClass, inputClass } from "@/components/ui/text-field";

const OPTIONAL = <span className="font-normal text-muted"> (optional)</span>;

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-negative">
      <IconAlert className="mt-0.5 size-3.5 shrink-0" />
      {message}
    </p>
  );
}

/**
 * The pilot request form. Works without JavaScript (a plain form post to a
 * server action); with it, errors appear without a reload and the first
 * interaction counts one form start.
 */
export function ApplyForm({ startedAt, supportEmail }: { startedAt: number; supportEmail: string }) {
  const [state, action, pending] = useActionState<PilotFormState, FormData>(submitPilotApplication, undefined);
  const started = useRef(false);

  if (state?.status === "success") {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-lg border border-positive-border bg-positive-surface p-5">
        <p className="flex items-center gap-2 font-medium text-foreground">
          <IconCheck className="size-4 text-positive" />
          Thanks — your request is in.
        </p>
        <p className="text-sm leading-relaxed text-foreground">
          If your product fits the pilot, we&apos;ll reply by email from{" "}
          <a href={`mailto:${supportEmail}`} className="text-accent underline-offset-4 hover:underline">
            {supportEmail}
          </a>
          . You can ask us to delete your request at any time.
        </p>
        <p className="text-sm">
          <Link href="/pilot/sample" className="text-accent underline-offset-4 hover:underline">
            Back to the sample profile
          </Link>
        </p>
      </div>
    );
  }

  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const values = state?.status === "error" ? (state.values ?? {}) : {};
  const value = (field: PilotFormField) => {
    const v = values[field];
    return typeof v === "string" ? v : undefined;
  };
  const chosenInterests = new Set(Array.isArray(values.interest) ? values.interest : []);
  const describedBy = (field: string, hint?: boolean, error?: string) =>
    [hint ? `${field}-hint` : null, error ? `${field}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <form
      action={action}
      noValidate
      className="flex flex-col gap-5"
      onFocusCapture={() => {
        if (started.current) return;
        started.current = true;
        sendFunnelEvent("form_start");
      }}
    >
      {state?.status === "error" && state.message && <FormError>{state.message}</FormError>}

      <input type="hidden" name={FIELD.startedAt} value={startedAt} />
      {/* Honeypot: hidden from people and screen readers; only bots fill it. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor="pilot-fax">Leave this field empty</label>
        <input id="pilot-fax" type="text" name={FIELD.honeypot} tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <TextField
        id="pilot-company"
        name={FIELD.companyName}
        label="Company name"
        required
        maxLength={LIMITS.companyName.max}
        autoComplete="organization"
        defaultValue={value("companyName")}
        error={errors.companyName}
      />
      <TextField
        id="pilot-website"
        name={FIELD.website}
        label="Product website"
        required
        inputMode="url"
        autoComplete="url"
        placeholder="https://yourproduct.com"
        hint="The public site of the AI product the profile would cover."
        defaultValue={value("website")}
        error={errors.website}
      />
      <TextField
        id="pilot-email"
        name={FIELD.email}
        type="email"
        label="Work email"
        required
        maxLength={LIMITS.email}
        autoComplete="email"
        hint="We only use it to reply about the pilot."
        defaultValue={value("email")}
        error={errors.email}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="pilot-name"
          name={FIELD.contactName}
          label={<>Your name{OPTIONAL}</>}
          maxLength={LIMITS.contactName}
          autoComplete="name"
          defaultValue={value("contactName")}
          error={errors.contactName}
        />
        <TextField
          id="pilot-role"
          name={FIELD.contactRole}
          label={<>Your role{OPTIONAL}</>}
          maxLength={LIMITS.contactRole}
          autoComplete="organization-title"
          defaultValue={value("contactRole")}
          error={errors.contactRole}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="pilot-category" className="text-sm font-medium">
          Product category{OPTIONAL}
        </label>
        <select
          id="pilot-category"
          name={FIELD.productCategory}
          className={inputClass}
          defaultValue={value("productCategory") ?? ""}
          aria-invalid={errors.productCategory ? true : undefined}
          aria-describedby={describedBy("pilot-category", false, errors.productCategory)}
        >
          <option value="">Choose one</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <FieldError id="pilot-category-error" message={errors.productCategory} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="pilot-pain" className="text-sm font-medium">
          How often do buyers send you AI security or data questions?{OPTIONAL}
        </label>
        <select
          id="pilot-pain"
          name={FIELD.painFrequency}
          className={inputClass}
          defaultValue={value("painFrequency") ?? ""}
          aria-invalid={errors.painFrequency ? true : undefined}
          aria-describedby={describedBy("pilot-pain", false, errors.painFrequency)}
        >
          <option value="">Choose one</option>
          {PAIN_FREQUENCIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <FieldError id="pilot-pain-error" message={errors.painFrequency} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="pilot-note" className="text-sm font-medium">
          Anything else we should know?{OPTIONAL}
        </label>
        <textarea
          id="pilot-note"
          name={FIELD.painNote}
          rows={3}
          maxLength={LIMITS.painNote}
          className={cx(inputBaseClass, "py-2")}
          defaultValue={value("painNote")}
          aria-invalid={errors.painNote ? true : undefined}
          aria-describedby={describedBy("pilot-note", true, errors.painNote)}
        />
        <p id="pilot-note-hint" className="text-xs text-muted">
          Up to {LIMITS.painNote} characters. Please don&apos;t include customer data, passwords or keys.
        </p>
        <FieldError id="pilot-note-error" message={errors.painNote} />
      </div>

      <fieldset
        className="flex flex-col gap-2.5"
        aria-describedby={errors.interest ? "pilot-interest-error" : undefined}
        aria-invalid={errors.interest ? true : undefined}
      >
        <legend className="mb-1 text-sm font-medium">What are you interested in?</legend>
        {INTERESTS.map((interest) => (
          <label key={interest.value} className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              name={FIELD.interest}
              value={interest.value}
              defaultChecked={chosenInterests.has(interest.value)}
              className="size-4 shrink-0 accent-accent"
            />
            {interest.label}
          </label>
        ))}
        <FieldError id="pilot-interest-error" message={errors.interest} />
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label className="flex min-h-11 items-start gap-3 pt-2.5 text-sm">
          <input
            type="checkbox"
            name={FIELD.consent}
            required
            className="mt-0.5 size-4 shrink-0 accent-accent"
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? "pilot-consent-error" : undefined}
          />
          <span>
            You can email me about the pilot. See our{" "}
            <Link href="/privacy#pilot" className="text-accent underline-offset-4 hover:underline">
              privacy policy
            </Link>
            .
          </span>
        </label>
        <FieldError id="pilot-consent-error" message={errors.consent} />
      </div>

      <div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Sending…" : "Request a pilot spot"}
        </Button>
      </div>
    </form>
  );
}
