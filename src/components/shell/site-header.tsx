import Link from "next/link";
import { Suspense } from "react";
import { AuthNav, AuthNavPlaceholder } from "@/components/auth-nav";
import { buttonClass } from "@/components/ui/button";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { NavLink } from "./nav-link";
import { HEADER_CTA, PRIMARY_NAV } from "./nav-items";
import { NAV_BAR_LINK, NAV_MENU_LINK } from "./nav-styles";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-14 w-full max-w-shell items-center gap-6 px-4 sm:px-6">
        <Logo />

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {PRIMARY_NAV.map((item) => (
            <NavLink key={item.href} href={item.href} className={NAV_BAR_LINK}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Suspense fallback={<AuthNavPlaceholder />}>
            <AuthNav />
          </Suspense>
          <Link href={HEADER_CTA.href} className={buttonClass({ size: "sm" })}>
            {HEADER_CTA.label}
          </Link>
        </div>

        <div className="ml-auto lg:hidden">
          <MobileNav>
            <nav aria-label="Primary" className="flex flex-col">
              {PRIMARY_NAV.map((item) => (
                <NavLink key={item.href} href={item.href} className={NAV_MENU_LINK}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-2 flex flex-col border-t border-border pt-2">
              <Suspense fallback={null}>
                <AuthNav variant="menu" />
              </Suspense>
              <Link href={HEADER_CTA.href} className={buttonClass({ size: "lg", className: "mt-2 w-full" })}>
                {HEADER_CTA.label}
              </Link>
            </div>
          </MobileNav>
        </div>
      </div>
    </header>
  );
}
