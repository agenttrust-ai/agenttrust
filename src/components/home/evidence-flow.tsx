import { cx } from "@/components/ui/cx";

/**
 * The dashed line joining the "How it works" step markers: evidence moving
 * from what a vendor shares to what a buyer reads. Decorative only
 * (aria-hidden); the dashes drift only when the visitor allows motion
 * (`.at-flow-dash` in globals.css), and sit still otherwise.
 */
export function FlowLine({ orientation, className }: { orientation: "vertical" | "horizontal"; className?: string }) {
  const vertical = orientation === "vertical";
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      // The stretched dimension comes from `className` (an SVG sizes like an
      // image, so left/right or top/bottom alone would not stretch it).
      width={vertical ? 2 : undefined}
      height={vertical ? undefined : 2}
      className={cx("pointer-events-none absolute text-accent/60", className)}
    >
      <line
        x1={vertical ? 1 : 0}
        y1={vertical ? 0 : 1}
        x2={vertical ? 1 : "100%"}
        y2={vertical ? "100%" : 1}
        stroke="currentColor"
        strokeWidth={2}
        strokeDasharray="4 6"
        strokeLinecap="round"
        className="at-flow-dash"
      />
    </svg>
  );
}
