import fs from "node:fs";
import path from "node:path";
import { isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SiteFooter } from "@/components/shell/site-footer";
import { HEADER_CTA, PRIMARY_NAV, SIGNED_OUT_LINKS } from "@/components/shell/nav-items";
import {
  EVIDENCE_LABELS,
  EVIDENCE_STATUSES,
  PILOT_PRICING_COPY,
  findProhibitedClaims,
} from "@/lib/pilot/trust-profile";
import { SAMPLE_TRUST_PROFILE } from "@/lib/pilot/sample-profile";
import { SDK_INSTALL, SDK_NPM_URL } from "./docs/sdk-reference";
import Home from "./page";
import { PUBLIC_MCP_URL } from "./docs/quick-start";
import { AUTHENTICATED_MCP_URL } from "./docs/mcp-clients";

/** Visible text: tags and aria-hidden decoration removed, entities decoded. */
const text = (markup: string) =>
  markup
    .replace(/<(span|svg)[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const html = renderToStaticMarkup(Home());
const sections = html.match(/<section[\s\S]*?<\/section>/g) ?? [];
const section = (headingId: string) => sections.find((s) => s.includes(`id="${headingId}"`)) ?? "";
const links = (markup: string) =>
  [...markup.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: m[1].replace(/&amp;/g, "&"),
    label: text(m[2]),
  }));

const hero = section("hero-heading");
const audiences = section("audiences-heading");
const questions = section("questions-heading");
const sample = section("sample-heading");
const how = section("how-heading");
const labels = section("labels-heading");
const pilotCost = section("pilot-cost-heading");
const checker = section("checker-heading");
const developers = section("developers-heading");
const faq = section("faq-heading");
const closing = section("cta-heading");

/** A tab panel's markup, from its opening tag to the next panel or the section's end. */
const panel = (markup: string, id: string) => {
  const from = markup.indexOf(`data-tab-panel="${id}"`);
  if (from === -1) return "";
  const start = markup.lastIndexOf("<div", from);
  const next = markup.indexOf("data-tab-panel=", from + 1);
  return markup.slice(start, next === -1 ? undefined : markup.lastIndexOf("<div", next));
};

/** Whether an internal href resolves to a page in src/app (route groups included) or a file in public/. */
const APP_DIR = import.meta.dirname;
const PUBLIC_DIR = path.resolve(APP_DIR, "../../public");
const ROUTE_GROUPS = fs
  .readdirSync(APP_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name.startsWith("("))
  .map((entry) => entry.name);
const routeExists = (href: string) => {
  const pathname = href.split(/[?#]/)[0];
  if (pathname === "/") return true;
  return (
    [APP_DIR, ...ROUTE_GROUPS.map((group) => path.join(APP_DIR, group))].some((dir) =>
      fs.existsSync(path.join(dir, pathname, "page.tsx")),
    ) || fs.existsSync(path.join(PUBLIC_DIR, pathname))
  );
};

describe("home page structure: vendors first, then buyers, then developers", () => {
  it("renders the sections in the approved order, each labelled by its own heading", () => {
    const ids = sections.map((s) => s.match(/aria-labelledby="([^"]+)"/)?.[1]);
    expect(ids).toEqual([
      "hero-heading",
      "audiences-heading",
      "questions-heading",
      "sample-heading",
      "how-heading",
      "labels-heading",
      "pilot-cost-heading",
      "checker-heading",
      "developers-heading",
      "faq-heading",
      "cta-heading",
    ]);
    for (const markup of sections) {
      const id = markup.match(/aria-labelledby="([^"]+)"/)?.[1];
      expect(markup, id).toMatch(new RegExp(`<h[12][^>]*id="${id}"`));
    }
  });

  it("has one h1, in the hero", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(hero).toContain("<h1");
  });

  it("has no forms or payment controls, and sends pilot requests only to the request form", () => {
    expect(html).not.toMatch(/<form[\s>]/);
    expect(text(html)).not.toMatch(/\b(subscribe|checkout|buy now|start (a )?trial|book a demo|pay now|add to cart)\b/i);
    const hrefs = links(html).map((l) => l.href);
    expect(hrefs).not.toContainEqual(expect.stringMatching(/checkout|billing|pay|subscribe/));
    expect(hrefs.filter((href) => /apply/.test(href))).toEqual(["/pilot/apply"]);
  });
});

describe("home page hero", () => {
  it("speaks to AI vendors", () => {
    expect(text(hero)).toContain("AI Startup Trust Center");
    expect(text(hero.match(/<h1[\s\S]*?<\/h1>/)?.[0] ?? "")).toBe("Answer AI security questions before buyers ask");
    expect(text(hero)).toMatch(/how your AI product handles customer data, retention, model providers and subprocessors/);
  });

  it("leads with View sample profile, then Check an AI agent", () => {
    const [primary, secondary] = links(hero);
    expect(primary).toEqual({ href: "/pilot/sample", label: "View sample profile" });
    expect(secondary).toEqual({ href: "/check-agent-trust", label: "Check an AI agent" });
  });

  it("keeps the wide glow off small screens, where it would sit behind the text", () => {
    const sectionClass = hero.match(/^<section[^>]*class="([^"]*)"/)?.[1] ?? "";
    const tokens = sectionClass.split(/\s+/);
    expect(tokens).toContain("lg:bg-hero-glow");
    expect(tokens).not.toContain("bg-hero-glow");
    // Below lg the only glow is the one anchored to the sample card, and it is off from lg.
    const cardWrapper = hero.match(/<div class="([^"]*before:bg-card-glow[^"]*)"/)?.[1] ?? "";
    expect(cardWrapper.split(/\s+/)).toEqual(expect.arrayContaining(["before:-z-10", "lg:before:hidden"]));
    expect(hero.indexOf("before:bg-card-glow")).toBeGreaterThan(hero.indexOf("</h1>"));
  });

  it("makes View sample profile the only accent-filled call to action in the hero", () => {
    const anchors = [...hero.matchAll(/<a [^>]*class="([^"]*)"[^>]*>/g)].map((m) => m[1].split(/\s+/));
    const filled = anchors.filter((classes) => classes.includes("bg-accent"));
    expect(filled).toHaveLength(1);
    expect(hero.match(/<a [^>]*class="[^"]*\bbg-accent\b[^"]*"[^>]*href="([^"]+)"|<a [^>]*href="([^"]+)"[^>]*class="[^"]*\bbg-accent\b/)?.slice(1).find(Boolean)).toBe(
      "/pilot/sample",
    );
  });

  it("states the pilot terms exactly as approved", () => {
    expect(text(hero)).toContain(PILOT_PRICING_COPY);
  });

  it("shows one sample profile, marked fictional, with every label illustrative", () => {
    expect(hero.match(/<article/g)).toHaveLength(1);
    expect(text(hero)).toMatch(/Sample Trust Profile · fictional company/);
    expect(text(hero)).toContain("A fictional company, shown for demonstration. Every label on it is illustrative.");
    expect(text(hero).match(/\(illustrative\)/g)).toHaveLength(SAMPLE_TRUST_PROFILE.items.length);
  });
});

describe("home page audience paths", () => {
  const cards = [...audiences.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => m[0]);

  it("has one card per audience, each with exactly one link to a real page", () => {
    expect(cards.map((card) => text(card.match(/<p class="eyebrow">[\s\S]*?<\/p>/)?.[0] ?? ""))).toEqual([
      "For AI vendors",
      "For buyers",
      "For developers",
    ]);
    expect(cards.map((card) => links(card).map((l) => l.href))).toEqual([["/pilot"], ["/pilot/sample"], ["/docs"]]);
  });
});

describe("home page buyer questions", () => {
  it("lists only questions a Trust Profile covers, with no statistics", () => {
    const items = [...questions.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => text(m[0]));
    expect(items).toEqual([
      "Is customer data used to train models?",
      "How long is data retained?",
      "Which model providers and subprocessors are involved?",
      "Who operates the product, and on which domain?",
      "Where do we report a security issue, and how are incidents disclosed?",
    ]);
    expect(text(questions)).not.toMatch(/\d/);
  });
});

describe("home page evidence labels: the five pilot labels only", () => {
  const LABEL_NAMES = EVIDENCE_STATUSES.map((status) => EVIDENCE_LABELS[status].label);

  it("lists the five labels in legend order", () => {
    const legend = [...labels.matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) => text(m[1]));
    expect(legend).toEqual(LABEL_NAMES);
  });

  it("never uses labels outside the pilot's five", () => {
    expect(text(html)).not.toMatch(/\bConfirmed\b|Transparency Profile Published|Claimed by vendor|Not found/);
  });

  it("uses Ask before buying as guidance beside missing claims, not as a label", () => {
    const missing = SAMPLE_TRUST_PROFILE.items.filter((item) => item.status === "not_provided").length;
    expect(missing).toBeGreaterThan(0);
    expect(text(hero).match(/Ask before buying:/g)).toHaveLength(missing);
    expect(text(sample).match(/Ask before buying:/g)).toHaveLength(missing);
    expect(LABEL_NAMES).not.toContain("Ask before buying");
  });

  it("says domain ownership is not a security or reliability check", () => {
    expect(text(labels)).toContain(
      "Domain Ownership Verified only means a company controls its domain. It is not a check of the product's security or reliability.",
    );
  });

  it("shows every sample claim's label, source and review date, and links the full sample", () => {
    const rows = [...sample.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => text(m[0]));
    expect(rows).toHaveLength(SAMPLE_TRUST_PROFILE.items.length);
    for (const [index, item] of SAMPLE_TRUST_PROFILE.items.entries()) {
      expect(rows[index]).toContain(item.topic);
      expect(rows[index]).toContain(EVIDENCE_LABELS[item.status].label);
      expect(rows[index]).toMatch(/Source: .+ Reviewed: \w{3} \d{1,2}, \d{4}/);
    }
    expect(links(sample).map((l) => l.href)).toContain("/pilot/sample");
  });
});

describe("home page how it works and the badge", () => {
  it("lists the three steps, with the badge marked Planned", () => {
    const steps = [...how.matchAll(/<li class="relative grid[\s\S]*?<\/li>/g)].map((m) => text(m[0]));
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatch(/^Share your public evidence/);
    expect(steps[1]).toMatch(/^Publish your Trust Profile/);
    expect(steps[2]).toMatch(/^Add a badge to your site Planned Planned, not available yet/);
  });

  it("separates what the vendor shares, what is looked at, and what is not checked", () => {
    const titles = [...how.matchAll(/<h3 class="text-sm font-semibold">([\s\S]*?)<\/h3>/g)].map((m) => text(m[1]));
    expect(titles).toEqual(["You share", "AgentTrust looks at", "AgentTrust does not check"]);
    expect(text(how)).toMatch(/we don't scan or test it/);
  });

  it("never presents the badge as available", () => {
    const all = text(html);
    const mentions = all.match(/[^.?]*\bbadge\b[^.?]*[.?]/gi) ?? [];
    expect(mentions.length).toBeGreaterThan(0);
    for (const sentence of mentions) {
      expect(sentence, sentence).toMatch(/Planned|planned|not available yet|\bwill\b|is meant to|What will the badge verify/);
    }
  });
});

describe("home page pilot terms", () => {
  it("shows the approved pricing line and nothing else priced", () => {
    expect(text(pilotCost)).toContain(PILOT_PRICING_COPY);
    expect(text(html)).not.toMatch(/\$79|\bGrowth\b|Trust Center Pro/);
  });

  it("offers only a text link to the request form — no button, nothing to buy", () => {
    expect(links(pilotCost)).toEqual([{ href: "/pilot/apply", label: "Request a pilot spot" }]);
    expect(pilotCost).not.toMatch(/<button|<form/);
    expect(text(pilotCost)).toContain("Pilot requests are open. We have not set a closing date.");
  });

  it("lists what is and isn't included", () => {
    expect(text(pilotCost)).toMatch(/Included .*Not included .*badge, which is planned and not available yet/);
  });
});

describe("home page buyer checker", () => {
  it("names what the check covers: AI agent endpoints, not AI SaaS products", () => {
    expect(text(checker.match(/<h2[\s\S]*?<\/h2>/)?.[0] ?? "")).toBe("Is this AI agent endpoint legit?");
    expect(text(checker)).toContain("It checks AI agent endpoints, not AI SaaS products.");
    expect(links(checker)).toEqual([{ href: "/check-agent-trust", label: "Check an AI agent" }]);
  });
});

describe("home page developer strip", () => {
  it("is the target of the header's Developers link", () => {
    expect(developers).toMatch(/<section id="developers"/);
  });

  it("shows and copies the public no-key connector", () => {
    expect(text(developers)).toContain(PUBLIC_MCP_URL);
    expect(text(developers)).toMatch(/Public MCP connector · no key/);
    expect(developers).toContain('aria-label="Copy MCP connector URL"');
  });

  it("names the authenticated server only next to its API key requirement", () => {
    const keyedNote = text(panel(developers, "mcp")).split("Tool call")[0];
    expect(keyedNote).toContain(AUTHENTICATED_MCP_URL);
    expect(keyedNote).toMatch(/list_agents.*send_heartbeat.*with an API key/);
  });

  it("describes the SDK accurately, without a hard-coded version", () => {
    const sdkPanel = text(panel(developers, "sdk"));
    expect(sdkPanel).toContain(SDK_INSTALL);
    expect(sdkPanel).toMatch(/anonymous and read-only, with no account or API key/);
    expect(text(html)).not.toMatch(/@getagenttrust\/sdk@\d|sdk v?\d+\.\d+\.\d+/i);
  });

  it("keeps the developer links, and sign-up for agent owners", () => {
    const hrefs = links(developers).map((l) => l.href);
    for (const href of ["/docs#mcp", "/docs#sdk", SDK_NPM_URL, "/docs#lookup", "/docs#mcp-clients", "/signup"]) {
      expect(hrefs, href).toContain(href);
    }
  });

  it("renders all three example panels, only the first without the hidden attribute, one code example each", () => {
    const tabs = [...developers.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map((m) => m[0]);
    expect(tabs).toHaveLength(3);
    expect(tabs.map((tab) => /aria-selected="true"/.test(tab))).toEqual([true, false, false]);
    expect(tabs.map((tab) => /tabindex="0"/.test(tab))).toEqual([true, false, false]);
    for (const [index, id] of ["mcp", "sdk", "http"].entries()) {
      const markup = panel(developers, id);
      expect(markup, id).toMatch(/role="tabpanel"/);
      expect(/^<div[^>]*\shidden=""/.test(markup), id).toBe(index !== 0);
      expect(tabs[index]).toContain(`aria-controls="${markup.match(/^<div[^>]*\sid="([^"]+)"/)?.[1]}"`);
      expect(markup.match(/<pre/g), id).toHaveLength(1);
    }
    expect(developers).toMatch(/role="tablist" aria-label="Integration examples"/);
    expect(text(panel(developers, "mcp"))).toMatch(/"name": "check_agent_trust"/);
    expect(text(panel(developers, "sdk"))).toContain("checkAgentTrust(");
    expect(text(panel(developers, "http"))).toContain("curl -s");
  });
});

describe("home page FAQ", () => {
  const items = [...faq.matchAll(/<details[\s\S]*?<\/details>/g)].map((m) => ({
    question: text(m[0].match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? ""),
    answer: text(m[0].replace(/<summary[\s\S]*?<\/summary>/, "")),
  }));

  it("asks the approved questions, in order, as native disclosures", () => {
    expect(items.map((item) => item.question)).toEqual([
      "Is this a security certification?",
      "What will the badge verify?",
      "What evidence do you review?",
      "What happens if information is missing?",
      "Can we update or remove our profile?",
      "How much does the pilot cost?",
      "How do we join the pilot?",
    ]);
    for (const item of items) expect(item.answer, item.question).not.toBe("");
  });

  it("answers with the approved policy wording, and invents no date", () => {
    const answer = (q: string) => items.find((item) => item.question === q)?.answer;
    expect(answer("Is this a security certification?")).toMatch(/^No\. A Trust Profile is not a security certification/);
    expect(answer("What will the badge verify?")).toMatch(/planned and not available yet/);
    expect(answer("Can we update or remove our profile?")).toBe(
      "During the pilot, you can ask us to update or remove your profile at any time.",
    );
    expect(answer("How much does the pilot cost?")).toBe(PILOT_PRICING_COPY);
    expect(answer("How do we join the pilot?")).toBe(
      "Request a spot on the pilot request form. It takes about three minutes. If your product fits the pilot, we reply by email.",
    );
    expect(text(faq)).not.toMatch(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Q[1-4]|20\d\d)\b/);
  });
});

describe("home page closing call to action", () => {
  it("repeats the hero's two paths and nothing else", () => {
    expect(links(closing)).toEqual([
      { href: "/pilot/sample", label: "View sample profile" },
      { href: "/check-agent-trust", label: "Check an AI agent" },
    ]);
  });
});

describe("header and footer navigation", () => {
  it("leads the header with vendors, then the agent check, developers and docs", () => {
    expect(PRIMARY_NAV.map((item) => item.label)).toEqual(["For AI vendors", "Check an AI agent", "Developers", "Docs"]);
    expect(HEADER_CTA).toEqual({ href: "/pilot/sample", label: "View sample profile" });
  });

  it("offers Log in and a quiet Sign up link when signed out, with View sample profile as the one primary action", () => {
    expect(SIGNED_OUT_LINKS).toEqual([
      { href: "/login", label: "Log in" },
      { href: "/signup", label: "Sign up" },
    ]);
    const authNav = fs.readFileSync(path.resolve(APP_DIR, "../components/auth-nav.tsx"), "utf8");
    const header = fs.readFileSync(path.resolve(APP_DIR, "../components/shell/site-header.tsx"), "utf8");
    // Sign up is a text link in the bar and a plain row in the menu, never a button style.
    expect(authNav).toMatch(/href=\{signup\.href\} className=\{menu \? MENU_ITEM : SIGN_UP_TEXT_LINK\}/);
    expect(authNav.match(/const SIGN_UP_TEXT_LINK =[\s\S]*?;/)?.[0]).not.toMatch(/bg-accent|buttonClass|border/);
    // The header's only primary-styled links are the HEADER_CTA (bar and menu).
    expect(header.match(/buttonClass\(/g)).toHaveLength(2);
    expect(header.match(/href=\{HEADER_CTA\.href\}/g)).toHaveLength(2);
  });

  it("points every header, footer and homepage link at a page or file that exists", () => {
    const footer = renderToStaticMarkup(SiteFooter());
    const internal = [
      ...PRIMARY_NAV.map((item) => item.href),
      HEADER_CTA.href,
      ...SIGNED_OUT_LINKS.map((item) => item.href),
      ...links(footer).map((l) => l.href),
      ...links(html).map((l) => l.href),
    ].filter((href) => href.startsWith("/"));
    for (const href of internal) expect(routeExists(href), href).toBe(true);
    expect(html).toContain('id="developers"');
  });

  it("lists the footer's product links, vendors first", () => {
    const footer = renderToStaticMarkup(SiteFooter());
    const productNav = footer.match(/<nav aria-label="Product"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(links(productNav)).toEqual([
      { href: "/pilot", label: "For AI vendors" },
      { href: "/pilot/sample", label: "Sample profile" },
      { href: "/check-agent-trust", label: "Check an AI agent" },
      { href: "/dashboard", label: "Dashboard" },
      { href: "/docs", label: "Docs" },
      { href: "/privacy", label: "Privacy" },
    ]);
  });

  it("keeps the footer's Developers links in order", () => {
    const footer = renderToStaticMarkup(SiteFooter());
    const developersNav = footer.match(/<nav aria-label="Developers"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(links(developersNav).map((l) => l.label)).toEqual([
      "MCP server",
      "TypeScript SDK",
      "REST API",
      "llms.txt",
      "GitHub",
    ]);
    expect(links(developersNav)[1].href).toBe("/docs#sdk");
  });
});

describe("site footer llms.txt link", () => {
  /** Every element with an href in the footer's (unrendered) element tree, and whether it's a plain <a>. */
  const hrefElements = (node: ReactNode): [string, boolean][] => {
    if (Array.isArray(node)) return node.flatMap(hrefElements);
    if (!isValidElement<{ href?: string; children?: ReactNode }>(node)) return [];
    const own: [string, boolean][] = node.props.href ? [[node.props.href, node.type === "a"]] : [];
    return [...own, ...hrefElements(node.props.children)];
  };
  const elements = new Map(hrefElements(SiteFooter()));
  const footer = renderToStaticMarkup(SiteFooter());
  const anchors = [...footer.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({
    attrs: match[1],
    label: text(match[2]),
  }));

  it("renders /llms.txt as a plain <a> (no next/link prefetch, which 404s for a static file)", () => {
    expect(elements.get("/llms.txt")).toBe(true);
  });

  it("keeps next/link for the footer's page links", () => {
    for (const href of [
      "/pilot",
      "/pilot/sample",
      "/check-agent-trust",
      "/dashboard",
      "/docs",
      "/privacy",
      "/docs#mcp",
      "/docs#sdk",
      "/docs#getting-started",
    ]) {
      expect(elements.get(href), href).toBe(false);
    }
  });

  it("keeps the llms.txt link's text and styling, in the same tab, like its neighbours", () => {
    const llms = anchors.find((anchor) => anchor.attrs.includes('href="/llms.txt"'));
    const rest = anchors.find((anchor) => anchor.attrs.includes('href="/docs#getting-started"'));
    expect(llms?.label).toBe("llms.txt");
    const classOf = (attrs = "") => attrs.match(/class="([^"]*)"/)?.[1];
    expect(classOf(llms?.attrs)).toBe(classOf(rest?.attrs));
    expect(llms?.attrs).not.toMatch(/target=|rel=/);
  });
});

describe("home page wording stays within what AgentTrust can show", () => {
  const all = text(html);

  /**
   * The only places a restricted word may appear, each as an exact phrase.
   * Everything else on the page is checked with these removed.
   */
  const ALLOWED = [
    PILOT_PRICING_COPY,
    "A Trust Profile is not a security certification, audit, endorsement or guarantee.",
    "Is this a security certification?",
    "What will the badge verify?",
    "Domain ownership verification only shows that a company controls its domain.",
    "Domain Ownership Verified",
    // The sample's domain item cites its (illustrative) verification token.
    SAMPLE_TRUST_PROFILE.items.find((item) => item.kind === "domain")?.source?.label ?? "",
  ];
  const rest = ALLOWED.reduce((acc, phrase) => acc.split(phrase).join(" "), all).replace(/customer data/gi, " ");

  it("contains each allowed phrase where it is needed", () => {
    for (const phrase of ALLOWED) expect(all, phrase).toContain(phrase);
  });

  it("passes the pilot's own prohibited-claims check (the FAQ question aside)", () => {
    expect(findProhibitedClaims(all.split("Is this a security certification?").join(" "))).toEqual([]);
  });

  it("makes no certification, guarantee, endorsement or broad verification claim", () => {
    expect(rest).not.toMatch(/\bcertif(y|ies|ied|ication)\b|\bendorse|\baudited\b|\bcompliant\b|100%|\bguarantee/i);
    expect(rest).not.toMatch(/\btrusted by\b|\bsafe to (use|call)\b|\b(is|are) (safe|secure)\b/i);
    expect(rest).not.toMatch(/\bverif(y|ies|ied|ication)\b/i);
  });

  it("claims no customers, testimonials, logos, usage numbers or demand, and no other prices", () => {
    expect(rest).not.toMatch(/\bcustomers?\b|\btestimonials?\b|\blogos?\b|\bcase stud(y|ies)\b/i);
    expect(rest).not.toMatch(/\bpricing\b|\$\s?\d|\bper month\b|\/month\b|\bfree\b/i);
    expect(rest).not.toMatch(
      /\b\d[\d,.]*\+?\s*(agents|checks|teams|companies|vendors|buyers|users|startups)\s+(monitored|served|run|use|trust|rely)\b/i,
    );
    expect(rest).not.toMatch(/\b\d+(\.\d+)?\s?%|\bmost buyers\b|\bevery buyer\b|\bbuyers (now )?(want|demand|expect|require)\b/i);
  });
});
