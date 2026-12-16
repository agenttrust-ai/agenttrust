import { IconExternal } from "@/components/ui/icons";
import { EVIDENCE_LABELS, summarizeEvidence, type TrustProfile } from "@/lib/pilot/trust-profile";
import { EvidenceLabel } from "./evidence-label";

const DATE = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const formatDate = (iso: string) => DATE.format(new Date(`${iso}T00:00:00Z`));

/** A Trust Profile: each claim with its evidence label, source and review date. */
export function TrustProfileView({ profile }: { profile: TrustProfile }) {
  const illustrative = profile.isDemonstration;
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="summary-heading" className="flex flex-col gap-3">
        <h2 id="summary-heading" className="text-heading">
          Evidence at a glance
        </h2>
        <ul className="flex flex-wrap gap-2">
          {summarizeEvidence(profile)
            .filter(({ count }) => count > 0)
            .map(({ status, count }) => (
              <li key={status} className="flex items-center gap-1.5 text-sm text-muted">
                <EvidenceLabel status={status} />
                <span>× {count}</span>
              </li>
            ))}
        </ul>
      </section>

      <section aria-labelledby="claims-heading" className="flex flex-col gap-3">
        <h2 id="claims-heading" className="text-heading">
          Claims and evidence
        </h2>
        <ol className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {profile.items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 px-4 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-foreground">{item.topic}</h3>
                <EvidenceLabel status={item.status} illustrative={illustrative} />
              </div>
              <p className="text-sm leading-relaxed text-foreground">{item.claim}</p>
              <p className="text-xs leading-relaxed text-muted">{EVIDENCE_LABELS[item.status].limit}</p>
              <dl className="flex flex-col gap-1 text-xs text-muted sm:flex-row sm:flex-wrap sm:gap-x-4">
                <div className="flex gap-1">
                  <dt>Reviewed:</dt>
                  <dd>
                    <time dateTime={item.reviewedOn}>{formatDate(item.reviewedOn)}</time>
                  </dd>
                </div>
                <div className="flex min-w-0 gap-1">
                  <dt className="shrink-0">Source:</dt>
                  <dd className="min-w-0 break-words">
                    {!item.source ? (
                      "None"
                    ) : item.source.url && !illustrative ? (
                      <a
                        href={item.source.url}
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1 text-accent underline-offset-4 hover:underline"
                      >
                        {item.source.label}
                        <IconExternal className="size-3" />
                      </a>
                    ) : (
                      <>
                        {item.source.label}
                        {item.source.url && (
                          <span className="font-mono"> ({item.source.url.replace(/^https?:\/\//, "")})</span>
                        )}
                      </>
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
