import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { listApplications } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import { PRODUCT_CATEGORIES } from "@/lib/pilot/application-options";
import { CONTACT_STATUSES } from "@/lib/admin/review-options";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/components/ui/format";
import { table, tableFrame, tbodyRowInteractive, td, th, theadRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Pilot requests — Admin", robots: { index: false, follow: false } };

const categoryLabel = (value: string | null) =>
  PRODUCT_CATEGORIES.find((c) => c.value === value)?.label ?? "—";

export default async function AdminApplicationsPage() {
  await requireAdmin("viewer");
  const applications = await listApplications(db);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pilot requests"
        description="Newest first. Emails are masked; admins can reveal one on its detail page (recorded in the audit log)."
      />
      {applications.length === 0 ? (
        <p className="text-sm text-muted">No pilot requests yet.</p>
      ) : (
        <div className={tableFrame}>
          <table className={table}>
            <thead>
              <tr className={theadRow}>
                <th scope="col" className={th}>
                  Company
                </th>
                <th scope="col" className={th}>
                  Website
                </th>
                <th scope="col" className={th}>
                  Email
                </th>
                <th scope="col" className={th}>
                  Category
                </th>
                <th scope="col" className={th}>
                  Interested in
                </th>
                <th scope="col" className={th}>
                  Status
                </th>
                <th scope="col" className={th}>
                  Last request
                </th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id} className={tbodyRowInteractive}>
                  <td className={td}>
                    <Link
                      href={`/admin/applications/${a.id}`}
                      className="font-medium text-foreground after:absolute after:inset-0 hover:underline"
                    >
                      {a.companyName}
                    </Link>
                  </td>
                  <td className={`${td} font-mono text-xs`}>{a.websiteHost}</td>
                  <td className={`${td} font-mono text-xs`}>{a.emailMasked}</td>
                  <td className={td}>{categoryLabel(a.productCategory)}</td>
                  <td className={td}>
                    {[a.interests.pilotProfile && "Profile", a.interests.badge && "Badge (planned)", a.interests.pricing && "Pricing"]
                      .filter(Boolean)
                      .join(", ")}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {CONTACT_STATUSES.find((st) => st.value === a.contactStatus)?.label ?? "—"}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {formatDate(a.lastSubmittedAt)}
                    {a.submissionCount > 1 && <span className="text-muted"> · ×{a.submissionCount}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
