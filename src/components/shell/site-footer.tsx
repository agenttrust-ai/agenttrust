import Link from "next/link";
import { IconExternal } from "@/components/ui/icons";
import { LogoMark } from "./logo";

/**
 * `staticFile`: a file in public/ rather than a page. It gets a plain <a>,
 * because next/link would prefetch it as a page (`?_rsc=…`), which 404s.
 */
type FooterLink = {
  href: string;
  label: string;
  external?: boolean;
  staticFile?: boolean;
};

const GROUPS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/pilot", label: "For AI vendors" },
      { href: "/pilot/sample", label: "Sample profile" },
      { href: "/check-agent-trust", label: "Check an AI agent" },
      { href: "/dashboard", label: "Dashboard" },
      { href: "/docs", label: "Docs" },
      { href: "/privacy", label: "Privacy" },
    ],
  },
  {
    title: "Developers",
    links: [
      { href: "/docs#mcp", label: "MCP server" },
      { href: "/docs#sdk", label: "TypeScript SDK" },
      { href: "/docs#getting-started", label: "REST API" },
      { href: "/llms.txt", label: "llms.txt", staticFile: true },
      {
        href: "https://github.com/agenttrust-ai/agenttrust",
        label: "GitHub",
        external: true,
      },
    ],
  },
];

const LINK =
  "inline-flex items-center gap-1 rounded-sm text-sm text-muted transition-[color,background-color] duration-150 hover:text-foreground";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid w-full max-w-shell gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoMark />
            <span>AgentTrust</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-muted">
            Trust Profiles for AI products, and trust checks for AI agents.
            Every label says where its evidence comes from.
          </p>
        </div>
        {GROUPS.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <p className="eyebrow">{group.title}</p>
            <ul className="mt-3 flex flex-col gap-2">
              {group.links.map((link) => (
                <li key={link.href}>
                  {link.external ? (
                    <a href={link.href} rel="noopener noreferrer" className={LINK}>
                      {link.label}
                      <IconExternal className="size-3.5" />
                    </a>
                  ) : link.staticFile ? (
                    <a href={link.href} className={LINK}>
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href} className={LINK}>
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
