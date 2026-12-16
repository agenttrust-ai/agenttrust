/** Primary navigation, vendors first — existing routes and anchors only. */
export const PRIMARY_NAV = [
  { href: "/pilot", label: "For AI vendors" },
  { href: "/check-agent-trust", label: "Check an AI agent" },
  { href: "/#developers", label: "Developers" },
  { href: "/docs", label: "Docs" },
] as const;

/** The header's one primary action, the same on every page. */
export const HEADER_CTA = { href: "/pilot/sample", label: "View sample profile" } as const;

/**
 * Signed-out account links, after the primary nav. "Sign up" is a quiet
 * text link so the header keeps one primary action (HEADER_CTA).
 */
export const SIGNED_OUT_LINKS = [
  { href: "/login", label: "Log in" },
  { href: "/signup", label: "Sign up" },
] as const;
