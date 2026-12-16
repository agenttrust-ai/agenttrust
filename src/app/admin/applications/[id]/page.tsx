import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { getApplication } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import { PAIN_FREQUENCIES, PRODUCT_CATEGORIES } from "@/lib/pilot/application-options";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/components/ui/format";

export const metadata: Metadata = { title: "Pilot request — Admin", robots: { index: false, follow: false } };

const label = (list: readonly { value: string; label: string }[], value: string | null) =>
  list.find((item) => item.value === value)?.label ?? "—";

export default async function AdminApplicationPage({ params }: PageProps<"/admin/applications/[id]">) {
  await requireAdmin("viewer");
  const { id } = await params;
  const application = await getApplication(db, id);
  if (!application) notFound();

  const rows: [string, React.ReactNode][] = [
    ["Website", <span key="w" className="font-mono text-xs break-all">{application.websiteUrl}</span>],
    ["Work email", <span key="e" className="font-mono text-xs">{application.emailMasked}</span>],
    ["Name", application.contactName ?? "—"],
    ["Role", application.contactRole ?? "—"],
    ["Product category", label(PRODUCT_CATEGORIES, application.productCategory)],
    ["How often buyers ask", label(PAIN_FREQUENCIES, application.painFrequency)],
    ["Note", application.painNote ?? "—"],
    [
      "Interested in",
      [
        application.interests.pilotProfile && "A pilot Trust Profile",
        application.interests.badge && "The badge, once available (planned)",
        application.interests.pricing && "Pricing after the pilot",
      ]
        .filter(Boolean)
        .join(", "),
    ],
    ["Consent to be emailed", `Given ${formatDate(application.consentedAt)}`],
    [
      "Requests",
      `${application.submissionCount} (first ${formatDate(application.firstSubmittedAt)}, last ${formatDate(application.lastSubmittedAt)})`,
    ],
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/admin/applications", label: "Pilot requests" }}
        title={application.companyName}
        description={application.websiteHost}
      />
      <dl className="divide-y divide-border rounded-lg border border-border bg-surface">
        {rows.map(([term, value]) => (
          <div key={term} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
            <dt className="text-sm text-muted">{term}</dt>
            <dd className="min-w-0 text-sm break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
