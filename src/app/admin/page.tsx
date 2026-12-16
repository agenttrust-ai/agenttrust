import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { applicationTotals, funnelByDay } from "@/lib/admin/queries";
import { reviewTotals } from "@/lib/admin/review";
import { COMMERCIAL_SIGNALS, CONTACT_STATUSES } from "@/lib/admin/review-options";
import { db } from "@/lib/db";
import { FUNNEL_EVENTS, type FunnelEvent } from "@/lib/pilot/funnel-events";
import { PageHeader } from "@/components/ui/page-header";
import { table, tableFrame, tbodyRow, td, th, theadRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Overview — Admin", robots: { index: false, follow: false } };

const FUNNEL_LABELS: Record<FunnelEvent, string> = {
  view_home: "Home views",
  view_pilot: "Pilot views",
  view_sample: "Sample views",
  form_start: "Form starts",
  form_submit: "Form submits",
};

const DAYS = 14;

export default async function AdminOverviewPage() {
  await requireAdmin("viewer");
  const [days, totals, reviews] = await Promise.all([funnelByDay(db, DAYS), applicationTotals(db), reviewTotals(db)]);
  const sum = (event: FunnelEvent) => days.reduce((n, d) => n + d[event], 0);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Overview" description={`Pilot funnel for the last ${DAYS} days (UTC), and pilot requests.`} />

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface p-4">
          <dt className="eyebrow">Pilot requests</dt>
          <dd className="mt-1 text-title">{totals.total}</dd>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <dt className="eyebrow">New in the last 7 days</dt>
          <dd className="mt-1 text-title">{totals.lastSevenDays}</dd>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <dt className="eyebrow">Form submits ({DAYS} days)</dt>
          <dd className="mt-1 text-title">{sum("form_submit")}</dd>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <dt className="eyebrow">Sample views ({DAYS} days)</dt>
          <dd className="mt-1 text-title">{sum("view_sample")}</dd>
        </div>
      </dl>

      <section aria-labelledby="funnel-heading" className="flex flex-col gap-3">
        <h2 id="funnel-heading" className="text-heading">
          Pilot funnel by day
        </h2>
        <p className="text-sm text-muted">
          Views and form starts are counted in visitors&apos; browsers, form submits by the server when a request is
          saved. Each column is counted separately — they are not one visitor&apos;s path. Badge image loads and
          badge clicks aren&apos;t counted: the badge is planned, not available. Replies, calls, consent, willingness
          to pay and payments are recorded per request, below.
        </p>
        <div className={tableFrame}>
          <table className={table}>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>
                  Day
                </th>
                {FUNNEL_EVENTS.map((event) => (
                  <th key={event} scope="col" className={`${th} text-right`}>
                    {FUNNEL_LABELS[event]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr key={day.day} className={tbodyRow}>
                  <th scope="row" className={`${td} font-mono text-xs font-normal`}>
                    {day.day}
                  </th>
                  {FUNNEL_EVENTS.map((event) => (
                    <td key={event} className={`${td} text-right tabular-nums`}>
                      {day[event]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="outcomes-heading" className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 id="outcomes-heading" className="text-heading">
            Contact status
          </h2>
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface">
            {CONTACT_STATUSES.map((status) => (
              <div key={status.value} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                <dt>{status.label}</dt>
                <dd className="tabular-nums">{reviews.byStatus[status.value]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="text-heading">Commercial signals</h2>
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface">
            {COMMERCIAL_SIGNALS.map((signal) => (
              <div key={signal.value} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                <dt>{signal.label}</dt>
                <dd className="tabular-nums">{reviews.bySignal[signal.value]}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted">Counted separately: one request can have several, or none.</p>
        </div>
      </section>

      <p className="text-sm">
        <Link href="/admin/applications" className="text-accent underline-offset-4 hover:underline">
          See pilot requests
        </Link>
      </p>
    </div>
  );
}
