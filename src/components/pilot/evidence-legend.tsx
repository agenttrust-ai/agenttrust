import { EVIDENCE_LABELS, EVIDENCE_STATUSES } from "@/lib/pilot/trust-profile";
import { EvidenceLabel } from "./evidence-label";

/** What each evidence label means, and what it does not establish. */
export function EvidenceLegend() {
  return (
    <dl className="divide-y divide-border rounded-lg border border-border bg-surface">
      {EVIDENCE_STATUSES.map((status) => {
        const { meaning, limit } = EVIDENCE_LABELS[status];
        return (
          <div key={status} className="flex flex-col gap-2 px-4 py-3">
            <dt>
              <EvidenceLabel status={status} />
            </dt>
            <dd className="text-sm leading-relaxed text-muted">
              <span className="text-foreground">{meaning}</span> {limit}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
