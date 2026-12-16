import { EvidenceLabel } from "@/components/pilot/evidence-label";
import { cx } from "@/components/ui/cx";
import type { TrustProfile, TrustProfileItem } from "@/lib/pilot/trust-profile";

/**
 * Homepage previews of the fictional sample Trust Profile (/pilot/sample).
 * They show each claim's topic, label, source and review date, and leave the
 * full claim text to the sample page itself. Every label is marked
 * illustrative, exactly as on that page.
 */

const DATE = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

function ReviewDate({ iso }: { iso: string }) {
  return <time dateTime={iso}>{DATE.format(new Date(`${iso}T00:00:00Z`))}</time>;
}

/** A prompt for the buyer beside a missing claim. Guidance, not a label. */
export const ASK_BEFORE_BUYING = "Ask before buying";

function AskBeforeBuying({ className }: { className?: string }) {
  return (
    <p className={cx("border-l-2 border-caution-border pl-2 text-xs text-muted", className)}>
      <span className="font-medium text-foreground">{ASK_BEFORE_BUYING}:</span> the vendor
      hasn&apos;t shared this yet.
    </p>
  );
}

const CARD =
  "rounded-xl border border-border bg-surface shadow-card transition-[transform,box-shadow] duration-200 " +
  "hover:-translate-y-0.5 hover:shadow-card-hover";

/** The hero's product preview: one row per claim, topic and label. */
export function SampleProfileCard({ profile }: { profile: TrustProfile }) {
  return (
    <article aria-labelledby="hero-sample-title" className={CARD}>
      <div className="border-b border-border px-5 py-4">
        <p className="eyebrow">Sample Trust Profile · fictional company</p>
        <p id="hero-sample-title" className="mt-1 text-base font-semibold tracking-tight">
          {profile.product}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          <span className="font-mono">{profile.domain}</span> · Last reviewed{" "}
          <ReviewDate iso={profile.reviewedOn} />
        </p>
      </div>
      <ul className="divide-y divide-border">
        {profile.items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1.5 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
              <span className="text-sm">{item.topic}</span>
              <EvidenceLabel status={item.status} illustrative />
            </div>
            {item.status === "not_provided" && <AskBeforeBuying />}
          </li>
        ))}
      </ul>
    </article>
  );
}

function SourceText({ item }: { item: TrustProfileItem }) {
  return <>{item.source ? item.source.label : "None"}</>;
}

/** The sample section: each claim's label beside its source and review date. */
export function SampleEvidenceRows({ profile }: { profile: TrustProfile }) {
  return (
    <ol className={cx(CARD, "divide-y divide-border")}>
      {profile.items.map((item) => (
        <li
          key={item.id}
          className="grid gap-2 px-5 py-4 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] md:items-start md:gap-6"
        >
          <h3 className="text-sm font-medium">{item.topic}</h3>
          <dl className="flex min-w-0 flex-col gap-1 text-xs text-muted">
            <div className="flex min-w-0 gap-1">
              <dt className="shrink-0">Source:</dt>
              <dd className="min-w-0 break-words">
                <SourceText item={item} />
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>Reviewed:</dt>
              <dd>
                <ReviewDate iso={item.reviewedOn} />
              </dd>
            </div>
          </dl>
          <div className="md:justify-self-end">
            <EvidenceLabel status={item.status} illustrative />
          </div>
          {item.status === "not_provided" && <AskBeforeBuying className="md:col-span-3" />}
        </li>
      ))}
    </ol>
  );
}
