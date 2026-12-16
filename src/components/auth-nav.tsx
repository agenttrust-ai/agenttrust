import Link from "next/link";
import { getOptionalSession } from "@/lib/auth/dal";
import { logout } from "@/lib/auth/actions";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { NavLink } from "@/components/shell/nav-link";
import { SIGNED_OUT_LINKS } from "@/components/shell/nav-items";
import { NAV_BAR_LINK, NAV_MENU_LINK } from "@/components/shell/nav-styles";

const MENU_ITEM = "flex h-11 w-full items-center rounded-md px-3 text-sm text-foreground hover:bg-surface-2";

/** A text link, not a button: underlined on hover, same height as its neighbours. */
const SIGN_UP_TEXT_LINK =
  "inline-flex h-8 items-center rounded-md px-1.5 text-sm text-muted underline-offset-4 " +
  "transition-colors duration-150 hover:text-foreground hover:underline";

/**
 * Split out from the root layout so the session check (`await` on cookies)
 * doesn't hold up the first streamed byte of every page — see Next.js's
 * "Auth and streaming" guidance. Wrap this in <Suspense> where it's used.
 *
 * `variant="menu"` renders the same links full-width for the mobile menu.
 */
export async function AuthNav({ variant = "bar" }: { variant?: "bar" | "menu" }) {
  const session = await getOptionalSession();
  const menu = variant === "menu";
  const itemClass = menu ? MENU_ITEM : buttonClass({ variant: "ghost", size: "sm" });

  // Signed out: "Log in" and a quiet "Sign up" text link. The header's one
  // primary action is its own CTA (HEADER_CTA), not sign-up.
  if (!session) {
    const [login, signup] = SIGNED_OUT_LINKS;
    return (
      <>
        <Link href={login.href} className={itemClass}>
          {login.label}
        </Link>
        <Link href={signup.href} className={menu ? MENU_ITEM : SIGN_UP_TEXT_LINK}>
          {signup.label}
        </Link>
      </>
    );
  }

  return (
    <>
      {/* Not `exact`: stays current on every nested /dashboard/* route. */}
      <NavLink href="/dashboard" className={menu ? NAV_MENU_LINK : NAV_BAR_LINK}>
        Dashboard
      </NavLink>
      <form action={logout} className={menu ? "w-full" : undefined}>
        <button type="submit" className={cx(itemClass, "cursor-pointer")}>
          Log out
        </button>
      </form>
    </>
  );
}

/**
 * Reserves the signed-out auth area's width while the session streams in,
 * so the header doesn't shift when it resolves.
 */
export function AuthNavPlaceholder() {
  return <span aria-hidden="true" className="inline-block h-8 w-[8.25rem]" />;
}
