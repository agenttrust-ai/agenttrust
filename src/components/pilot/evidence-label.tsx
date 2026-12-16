import { StatusChip } from "@/components/ui/status-chip";
import { IconDashedCircle, IconInfo, IconShield, type IconComponent } from "@/components/ui/icons";
import { EVIDENCE_LABELS, type EvidenceStatus } from "@/lib/pilot/trust-profile";

/**
 * Domain ownership gets a plain shield (never the shield-with-check used for
 * "Verified" elsewhere) and the info tone, so it can't read as a safety mark.
 */
const ICON: Record<EvidenceStatus, IconComponent | undefined> = {
  domain_ownership_verified: IconShield,
  self_reported: IconInfo,
  observed: undefined,
  evidence_reviewed: undefined,
  not_provided: IconDashedCircle,
};

/** One evidence label, exactly as worded in EVIDENCE_LABELS. */
export function EvidenceLabel({
  status,
  illustrative = false,
}: {
  status: EvidenceStatus;
  /** Marks a label in the fictional sample, which nothing actually verified. */
  illustrative?: boolean;
}) {
  const { label, meaning, tone } = EVIDENCE_LABELS[status];
  const chip = (
    <StatusChip tone={tone} icon={ICON[status]} title={meaning}>
      {label}
    </StatusChip>
  );
  if (!illustrative) return chip;
  // Outside the chip, so the pair can wrap on narrow screens (the chip itself never wraps).
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {chip}
      <span className="text-xs text-muted">(illustrative)</span>
    </span>
  );
}
