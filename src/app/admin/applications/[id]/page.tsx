import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { getApplication } from "@/lib/admin/queries";
import { getReview } from "@/lib/admin/review";
import { COMMERCIAL_SIGNALS, CONTACT_STATUSES } from "@/lib/admin/review-options";
import { roleAtLeast } from "@/lib/admin/roles";
import { db } from "@/lib/db";
import { PAIN_FREQUENCIES, PRODUCT_CATEGORIES } from "@/lib/pilot/application-options";
import { ContactStatusForm, NotesForm, RevealEmail, SignalToggle } from "@/components/admin/review-forms";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/components/ui/format";

export const metadata: Metadata = { title: "Pilot request — Admin", robots: { index: false, follow: false } };

const label = (list: readonly { value: string; label: string }[], value: string | null) =>
  list.find((item) => item.value === value)?.label ?? "—";

/**
 * One pilot request. Everyone with access sees what the vendor submitted
 * (email masked) and the contact status; reviewers also see and edit the
 * status and notes; admins can reveal the email (audited) and record
 * commercial signals. Each form's action re-checks the role itself.
 */
export default async function AdminApplicationPage({ params }: PageProps<"/admin/applications/[id]">) {
  const admin = await requireAdmin("viewer");
  const { id } = await params;
  const application = await getApplication(db, id);
  if (!application) notFound();
  const review = await getReview(db, application.id);
  const canReview = roleAtLeast(admin.role, "reviewer");
  const isAdmin = admin.role === "admin";

  const rows: [string, React.ReactNode][] = [
    ["Website", <span key="w" className="font-mono text-xs break-all">{application.websiteUrl}</span>],
    [
      "Work email",
      isAdmin ? (
        <RevealEmail key="e" applicationId={application.id} masked={application.emailMasked} />
      ) : (
        <span key="e" className="font-mono text-xs">
          {application.emailMasked}
        </span>
      ),
    ],
    ["Name", application.contactName ?? "—"],
    ["Role", application.contactRole ?? "—"],
    ["Product category", label(PRODUCT_CATEGORIES, application.productCategory)],
    ["How often buyers ask", label(PAIN_FREQUENCIES, application.painFrequency)],
    ["Note from the vendor", application.painNote ?? "—"],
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
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/admin/applications", label: "Pilot requests" }}
        title={application.companyName}
        description={application.websiteHost}
      />

      <section aria-labelledby="submitted-heading" className="flex flex-col gap-3">
        <h2 id="submitted-heading" className="text-heading">
          What they sent
        </h2>
        <dl className="divide-y divide-border rounded-lg border border-border bg-surface">
          {rows.map(([term, value]) => (
            <div key={term} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-sm text-muted">{term}</dt>
              <dd className="min-w-0 text-sm break-words text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {isAdmin && <p className="text-xs text-muted">Showing the full email is recorded in the audit log.</p>}
      </section>

      <section aria-labelledby="contact-heading" className="flex flex-col gap-4">
        <h2 id="contact-heading" className="text-heading">
          Contact
        </h2>
        {canReview ? (
          <>
            <ContactStatusForm applicationId={application.id} current={review.contactStatus} />
            <NotesForm applicationId={application.id} current={review.notes} />
          </>
        ) : (
          <p className="text-sm">
            Status: <strong>{label(CONTACT_STATUSES, review.contactStatus)}</strong>. Notes are visible to reviewers
            and admins.
          </p>
        )}
      </section>

      <section aria-labelledby="signals-heading" className="flex flex-col gap-3">
        <h2 id="signals-heading" className="text-heading">
          Commercial signals
        </h2>
        <p className="text-sm text-muted">
          Each is recorded on its own. A verbal yes is not a written commitment, and neither is a payment. The pilot
          itself takes no payment.
        </p>
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {COMMERCIAL_SIGNALS.map((signal) => {
            const at = review.signals[signal.value];
            return (
              <li key={signal.value} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                <span className="text-sm">
                  {signal.label}
                  <span className="text-muted"> — {at ? `recorded ${formatDate(at)}` : "not recorded"}</span>
                </span>
                {isAdmin && (
                  <SignalToggle applicationId={application.id} signal={signal.value} label={signal.label} recorded={Boolean(at)} />
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
