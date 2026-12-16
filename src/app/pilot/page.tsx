import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { IconArrowRight } from "@/components/ui/icons";
import { EvidenceLegend } from "@/components/pilot/evidence-legend";
import { FunnelBeacon } from "@/components/pilot/funnel-beacon";
import { PilotDisclaimer } from "@/components/pilot/pilot-disclaimer";
import { PILOT_PRICING_COPY } from "@/lib/pilot/trust-profile";

export const metadata: Metadata = {
  title: "Trust Profiles for AI products — AgentTrust pilot",
  description:
    "A pilot for AI SaaS companies: publish a Trust Profile that labels each claim by where its evidence comes from.",
  robots: { index: false, follow: false },
};

const INCLUDES = [
  "Who operates the product, and the domain it runs on",
  "Which AI model providers and subprocessors handle customer data",
  "How long customer data is kept, and whether it is used for training",
  "Where to report a security issue, and how incidents are disclosed",
];

/** What joining involves today — no promises about timing or review steps that aren't decided. */
const JOIN_STEPS = [
  "Request a spot with a short form. It takes about three minutes, and there is nothing to pay.",
  "If your product fits the pilot, we reply by email.",
  "You point us to your public pages, and to any documents you choose to share.",
];

const NOT_INCLUDED = [
  "A security certification, audit or seal of approval",
  "Automated scanning or testing of your product",
  "A score that ranks vendors as safe or unsafe",
];

export default function PilotPage() {
  return (
    <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <FunnelBeacon event="view_pilot" />
      <header className="flex flex-col gap-4">
        <p className="eyebrow">Pilot for AI SaaS companies</p>
        <h1 className="text-title text-balance sm:text-[1.875rem] sm:leading-tight">
          Show buyers what you can back up about your AI product.
        </h1>
        <p className="text-base leading-relaxed text-muted">
          A Trust Profile is a public page about your AI product. Every claim on it carries a label that
          says where the evidence comes from: something you told us, something we observed in public, a
          document you shared, or nothing at all.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/pilot/apply" className={buttonClass({ variant: "primary", size: "lg" })}>
            Request a pilot spot
            <IconArrowRight className="size-4" />
          </Link>
          <Link href="/pilot/sample" className={buttonClass({ variant: "secondary", size: "lg" })}>
            View sample profile
          </Link>
        </div>
      </header>

      <section aria-labelledby="join-heading" className="flex flex-col gap-3">
        <h2 id="join-heading" className="text-heading">
          How to join
        </h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
          {JOIN_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="includes-heading" className="flex flex-col gap-3">
        <h2 id="includes-heading" className="text-heading">
          What a Trust Profile covers
        </h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
          {INCLUDES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="labels-heading" className="flex flex-col gap-3">
        <h2 id="labels-heading" className="text-heading">
          Every claim is labelled
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          Labels describe the source of the evidence, never a verdict on your product.
        </p>
        <EvidenceLegend />
      </section>

      <section aria-labelledby="not-heading" className="flex flex-col gap-3">
        <h2 id="not-heading" className="text-heading">
          What this pilot does not do
        </h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted">
          {NOT_INCLUDED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pricing-heading" className="flex flex-col gap-3">
        <h2 id="pricing-heading" className="text-heading">
          Pricing
        </h2>
        <p className="text-sm leading-relaxed text-foreground">{PILOT_PRICING_COPY}</p>
      </section>

      <PilotDisclaimer />
    </div>
  );
}
