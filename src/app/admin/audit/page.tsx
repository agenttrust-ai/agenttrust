import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import { listAuditEntries } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { table, tableFrame, tbodyRow, td, th, theadRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Audit log — Admin", robots: { index: false, follow: false } };

const TIME = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

/** Admins only. The log can't be edited or cleared; entries hold field names and flags, never request data. */
export default async function AdminAuditPage() {
  await requireAdmin("admin");
  const entries = await listAuditEntries(db);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit log" description="The latest 200 admin actions, newest first (UTC). Append-only." />
      {entries.length === 0 ? (
        <p className="text-sm text-muted">No admin actions yet.</p>
      ) : (
        <div className={tableFrame}>
          <table className={table}>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>
                  When
                </th>
                <th scope="col" className={th}>
                  Who
                </th>
                <th scope="col" className={th}>
                  Action
                </th>
                <th scope="col" className={th}>
                  Target
                </th>
                <th scope="col" className={th}>
                  Details
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, i) => (
                <tr key={`${entry.occurredAt.toISOString()}-${i}`} className={tbodyRow}>
                  <td className={`${td} whitespace-nowrap`}>{TIME.format(entry.occurredAt)}</td>
                  <td className={`${td} font-mono text-xs`}>
                    {entry.actorId.slice(0, 8)} · {entry.actorRole}
                  </td>
                  <td className={`${td} font-mono text-xs`}>{entry.action}</td>
                  <td className={`${td} font-mono text-xs`}>
                    {entry.targetType ? `${entry.targetType} ${entry.targetId?.slice(0, 8) ?? ""}` : "—"}
                  </td>
                  <td className={`${td} font-mono text-xs break-all`}>{JSON.stringify(entry.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
