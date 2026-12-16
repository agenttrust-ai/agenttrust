import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin/auth";
import { NavLink } from "@/components/shell/nav-link";

export const metadata: Metadata = {
  title: "Admin — AgentTrust",
  robots: { index: false, follow: false },
};

const TAB =
  "relative inline-flex h-10 shrink-0 items-center px-1 text-sm text-muted transition-colors duration-150 " +
  "hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:font-medium " +
  "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent " +
  "aria-[current=page]:after:bg-foreground";

/**
 * The admin shell. Its own check is membership only — so a non-member gets
 * a 404 with no admin UI at all — and every page under it runs the full
 * requireAdmin check itself (a layout doesn't re-run on navigation).
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin("viewer", { membershipOnly: true });
  const nav = [
    { href: "/admin", label: "Overview", exact: true },
    { href: "/admin/applications", label: "Pilot requests", exact: false },
    ...(admin.role === "admin" ? [{ href: "/admin/audit", label: "Audit log", exact: false }] : []),
    { href: "/admin/security", label: "Two-factor", exact: false },
  ];
  return (
    <div className="mx-auto w-full max-w-shell flex-1 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-end justify-between gap-6 border-b border-border">
        <nav aria-label="Admin" className="-mx-4 -mb-px min-w-0 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="flex gap-6">
            {nav.map((item) => (
              <NavLink key={item.href} href={item.href} exact={item.exact} className={TAB}>
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
        <p className="hidden shrink-0 pb-2.5 text-xs text-muted sm:block">
          Admin · <span className="text-foreground">{admin.role}</span>
        </p>
      </div>
      <div className="mt-6 sm:mt-8">{children}</div>
    </div>
  );
}
