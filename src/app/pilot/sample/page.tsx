import type { Metadata } from "next";
import Link from "next/link";
import { Callout } from "@/components/ui/callout";
import { buttonClass } from "@/components/ui/button";
import { IconAlert, IconArrowRight } from "@/components/ui/icons";
import { FunnelBeacon } from "@/components/pilot/funnel-beacon";
import { PilotDisclaimer } from "@/components/pilot/pilot-disclaimer";
import { TrustProfileView } from "@/components/pilot/trust-profile-view";
import { SAMPLE_TRUST_PROFILE } from "@/lib/pilot/sample-profile";

export const metadata: Metadata = {
  title: "Sample Trust Profile (demonstration) — AgentTrust pilot",
  description:
    "A fictional Trust Profile showing how each claim about an AI product is labelled by where its evidence comes from.",
  robots: { index: false, follow: false },
};

const DATE = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export default function SampleTrustProfilePage() {
  const profile = SAMPLE_TRUST_PROFILE;
  return (
    <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <FunnelBeacon event="view_sample" />
      <Callout tone="caution" icon={IconAlert} role="status" title="Demonstration — fictional company">
        <p className="mt-1 leading-relaxed">
          {profile.company} does not exist and {profile.domain} is a reserved example domain. Every claim
          and every label on this page is illustrative: nothing here was actually verified, observed or
          reviewed.
        </p>
      </Callout>

      <header className="flex flex-col gap-2">
        <p className="eyebrow">Sample Trust Profile</p>
        <h1 className="text-title text-balance sm:text-[1.875rem] sm:leading-tight">{profile.product}</h1>
        <p className="text-sm text-muted">
          {profile.company} · <span className="font-mono">{profile.domain}</span> · Last reviewed{" "}
          <time dateTime={profile.reviewedOn}>{DATE.format(new Date(`${profile.reviewedOn}T00:00:00Z`))}</time>
        </p>
        <p className="text-base leading-relaxed text-muted">{profile.summary}</p>
      </header>

      <TrustProfileView profile={profile} />

      <PilotDisclaimer />

      <section aria-labelledby="next-heading" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
        <h2 id="next-heading" className="text-heading">
          Want a Trust Profile for your product?
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          Request a spot in the pilot. It takes about three minutes, and there is nothing to pay.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/pilot/apply" className={buttonClass({ variant: "primary", size: "lg" })}>
            Request a pilot spot
            <IconArrowRight className="size-4" />
          </Link>
          <Link href="/pilot" className="text-sm text-accent underline-offset-4 hover:underline">
            Back to the pilot
          </Link>
        </div>
      </section>
    </div>
  );
}
