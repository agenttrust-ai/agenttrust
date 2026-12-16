import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ApplyForm } from "@/components/pilot/apply-form";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { formShownAt } from "@/lib/pilot/application";
import { PILOT_PRICING_COPY } from "@/lib/pilot/trust-profile";

export const metadata: Metadata = {
  title: "Request a pilot spot — AgentTrust pilot",
  description: "Request a spot in the AgentTrust Trust Profile pilot for your AI product.",
  robots: { index: false, follow: false },
};

export default async function PilotApplyPage() {
  // Rendered per request: the form carries the time it was shown, which the
  // server compares with the submit time to turn away instant bot posts.
  await connection();
  const startedAt = formShownAt();

  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-col gap-3">
        <p className="eyebrow">Trust Profile pilot</p>
        <h1 className="text-title text-balance sm:text-[1.875rem] sm:leading-tight">Request a pilot spot</h1>
        <p className="text-base leading-relaxed text-muted">
          Tell us about your AI product. It takes about three minutes, and nothing here is a purchase.
        </p>
        <p className="text-sm text-foreground">{PILOT_PRICING_COPY}</p>
      </header>

      <ApplyForm startedAt={startedAt} supportEmail={SUPPORT_EMAIL} />

      <div className="flex flex-col gap-2 border-t border-border pt-6 text-sm text-muted">
        <p>
          We use what you enter only to reply about the pilot, and delete it if you ask. Details are in our{" "}
          <Link href="/privacy#pilot" className="text-accent underline-offset-4 hover:underline">
            privacy policy
          </Link>
          .
        </p>
        <p>
          Prefer email? Write to{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="text-accent underline-offset-4 hover:underline">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </div>
    </div>
  );
}
