import { Callout } from "@/components/ui/callout";

/** The standing disclaimer on every pilot page. */
export const PILOT_DISCLAIMER_TITLE = "What a Trust Profile is not";

export function PilotDisclaimer() {
  return (
    <Callout tone="caution" title={PILOT_DISCLAIMER_TITLE}>
      <div className="mt-1 flex flex-col gap-2 leading-relaxed">
        <p>
          A Trust Profile is not a security certification, audit, endorsement or guarantee. Domain
          ownership verification only shows that a company controls its domain. Public information
          and documents a company shares show what it says and publishes, not how it operates.
        </p>
        <p>
          AgentTrust does not scan or test products. Each label shows where a claim&apos;s evidence
          comes from and when it was reviewed. Review it yourself before you rely on it.
        </p>
      </div>
    </Callout>
  );
}
