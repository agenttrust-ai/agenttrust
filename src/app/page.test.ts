import { isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SiteFooter } from "@/components/shell/site-footer";
import { SDK_INSTALL, SDK_NPM_URL } from "./docs/sdk-reference";
import Home from "./page";
import { PUBLIC_MCP_URL } from "./docs/quick-start";
import { AUTHENTICATED_MCP_URL } from "./docs/mcp-clients";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

const html = renderToStaticMarkup(Home());
const sections = html.match(/<section[\s\S]*?<\/section>/g) ?? [];
const hero = sections[0] ?? "";
const developers =
  sections.find((section) => section.includes('id="mcp-heading"')) ?? "";
const outcomes =
  sections.find((section) => section.includes('id="outcomes-heading"')) ?? "";
const evidence =
  sections.find((section) => section.includes('id="evidence-heading"')) ?? "";
const owners =
  sections.find((section) => section.includes('id="owners-heading"')) ?? "";

/** A tab panel's markup, from its opening tag to the next panel or the section's end. */
const panel = (section: string, id: string) => {
  const from = section.indexOf(`data-tab-panel="${id}"`);
  if (from === -1) return "";
  const start = section.lastIndexOf("<div", from);
  const next = section.indexOf("data-tab-panel=", from + 1);
  return section.slice(start, next === -1 ? undefined : section.lastIndexOf("<div", next));
};

describe("home page TypeScript SDK discovery", () => {
  it("shows the SDK install command in the developer section", () => {
    expect(text(developers)).toContain(SDK_INSTALL);
  });

  it("links the SDK documentation and the npm package", () => {
    expect(developers).toContain('href="/docs#sdk"');
    expect(developers).toContain(`href="${SDK_NPM_URL}"`);
  });

  it("describes the SDK check accurately: anonymous, read-only, no account or API key", () => {
    const sdkPanel = text(panel(developers, "sdk"));
    expect(sdkPanel).toContain(SDK_INSTALL);
    expect(sdkPanel).toMatch(/anonymous and read-only/);
    expect(sdkPanel).toMatch(/no account or API key/);
  });

  it("doesn't hard-code an SDK version", () => {
    expect(text(html)).not.toMatch(
      /@getagenttrust\/sdk@\d|sdk v?\d+\.\d+\.\d+/i,
    );
  });

  it("keeps the existing developer links", () => {
    expect(developers).toContain('href="/docs#mcp"');
    expect(developers).toContain('href="/docs#lookup"');
  });
});

describe("home page primary call to action is unchanged", () => {
  it("keeps the hero's check form first on the page, with the test-agent link", () => {
    expect(html.indexOf('id="home-endpoint-url"')).toBeGreaterThan(-1);
    expect(hero).toContain('id="home-endpoint-url"');
    expect(text(hero)).toContain("Check AgentTrust's own test agent");
  });

  it("has exactly one check form, the hero's", () => {
    expect(html.match(/<form[\s>]/g)).toHaveLength(1);
    expect(html.indexOf("<form")).toBeGreaterThan(html.indexOf("<section"));
    expect(html.indexOf("<form")).toBeLessThan(html.indexOf("</section>"));
  });

  it("doesn't put the SDK in the hero", () => {
    expect(text(hero)).not.toContain("@getagenttrust/sdk");
    expect(hero).not.toContain("/docs#sdk");
  });

  it("closes with the agent-owner section: sign-up and the documentation link", () => {
    expect(sections.at(-1)).toBe(owners);
    expect(owners).toContain('href="/signup"');
    expect(text(owners)).toContain("Sign up to register an agent");
    expect(owners).toContain('href="/docs"');
    expect(text(owners)).toContain("Read the documentation");
    expect(owners).not.toContain("<form");
  });
});

describe("home page agent-owner steps match the documented flow", () => {
  const steps = [...owners.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => text(m[0]));

  it("lists the four documented steps in order", () => {
    expect(steps).toHaveLength(4);
    expect(steps[0]).toMatch(/Register the endpoint.*private draft/);
    expect(steps[1]).toMatch(/Activate monitoring.*once a day/);
    expect(steps[2]).toMatch(/at least 5 checks in 7 days.*insufficient_data/);
    expect(steps[3]).toMatch(/Verify ownership \(optional\).*never required for a recommendation/);
  });

  it("promises no turnaround time it can't back up", () => {
    expect(text(owners)).not.toMatch(/\b(minutes|instantly|immediately|within \d|24 hours|guarantee)/i);
  });
});

describe("site footer Developers links", () => {
  const footer = renderToStaticMarkup(SiteFooter());
  const developersNav =
    footer.match(/<nav aria-label="Developers"[\s\S]*?<\/nav>/)?.[0] ?? "";

  it("adds the TypeScript SDK after the MCP server, keeping the existing links", () => {
    const links = [
      ...developersNav.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
    ].map((match) => [match[1], text(match[2]).trim()]);
    expect(links.map(([, label]) => label)).toEqual([
      "MCP server",
      "TypeScript SDK",
      "REST API",
      "llms.txt",
      "GitHub",
    ]);
    expect(links[1][0]).toBe("/docs#sdk");
  });
});

describe("home page MCP box: public connector first, keyed server labelled", () => {
  // The connector box runs from its eyebrow label to the keyed-tools note below it.
  const [beforeNote, fromNote = ""] = developers.split("Keyed tools (");
  const box = beforeNote.slice(beforeNote.lastIndexOf('<p class="eyebrow">'));
  const keyedNote = fromNote.split("</p>")[0];

  it("shows and copies the public no-key connector", () => {
    expect(box).not.toBe("");
    expect(text(box)).toContain(PUBLIC_MCP_URL);
    expect(text(box)).toMatch(/Public MCP connector · no key/);
    expect(box).toContain('aria-label="Copy MCP connector URL"');
  });

  it("names the authenticated server only next to its API key requirement", () => {
    expect(text(box)).not.toContain(`${AUTHENTICATED_MCP_URL} `);
    expect(text(keyedNote)).toContain(AUTHENTICATED_MCP_URL);
    expect(text(keyedNote)).toMatch(/with an API key/);
    expect(text(keyedNote)).toMatch(/list_agents.*send_heartbeat/);
    expect(keyedNote).toContain('href="/docs#mcp-clients"');
  });

  it("keeps the check_agent_trust tool-call example", () => {
    expect(text(developers)).toMatch(/"name": "check_agent_trust"/);
  });
});

describe("site footer llms.txt link", () => {
  /** Every element with an href in the footer's (unrendered) element tree, and whether it's a plain <a>. */
  const hrefElements = (node: ReactNode): [string, boolean][] => {
    if (Array.isArray(node)) return node.flatMap(hrefElements);
    if (!isValidElement<{ href?: string; children?: ReactNode }>(node))
      return [];
    const own: [string, boolean][] = node.props.href
      ? [[node.props.href, node.type === "a"]]
      : [];
    return [...own, ...hrefElements(node.props.children)];
  };
  const elements = new Map(hrefElements(SiteFooter()));
  const footer = renderToStaticMarkup(SiteFooter());
  const anchors = [...footer.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map(
    (match) => ({ attrs: match[1], label: text(match[2]).trim() }),
  );

  it("renders /llms.txt as a plain <a> (no next/link prefetch, which 404s for a static file)", () => {
    expect(elements.get("/llms.txt")).toBe(true);
  });

  it("keeps next/link for the footer's page links", () => {
    for (const href of [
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
    const llms = anchors.find((anchor) =>
      anchor.attrs.includes('href="/llms.txt"'),
    );
    const rest = anchors.find((anchor) =>
      anchor.attrs.includes('href="/docs#getting-started"'),
    );
    expect(llms?.label).toBe("llms.txt");
    const classOf = (attrs = "") => attrs.match(/class="([^"]*)"/)?.[1];
    expect(classOf(llms?.attrs)).toBe(classOf(rest?.attrs));
    expect(llms?.attrs).not.toMatch(/target=|rel=/);
  });
});

describe("home page tabs: every panel in the HTML, one shown", () => {
  for (const [name, section, ids] of [
    ["verdict", outcomes, ["recommended", "not-recommended", "insufficient-data"]],
    ["developer", developers, ["mcp", "sdk", "http"]],
  ] as const) {
    it(`renders all ${name} panels, only the first without the hidden attribute`, () => {
      const tabs = [...section.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map((m) => m[0]);
      expect(tabs).toHaveLength(3);
      expect(tabs.map((tab) => /aria-selected="true"/.test(tab))).toEqual([true, false, false]);
      expect(tabs.map((tab) => /tabindex="0"/.test(tab))).toEqual([true, false, false]);
      for (const [index, id] of ids.entries()) {
        const markup = panel(section, id);
        expect(markup, id).toMatch(/role="tabpanel"/);
        expect(/^<div[^>]*\shidden=""/.test(markup), id).toBe(index !== 0);
        const panelId = markup.match(/^<div[^>]*\sid="([^"]+)"/)?.[1];
        expect(tabs[index]).toContain(`aria-controls="${panelId}"`);
      }
      expect(section).toMatch(/role="tablist" aria-label="[^"]+"/);
    });
  }

  it("labels each verdict tab in words, not only by colour", () => {
    const labels = [...outcomes.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map(
      (m) => text(m[1]).trim(),
    );
    expect(labels).toEqual(["Recommended", "Not recommended", "Insufficient data"]);
  });

  it("shows one example report per verdict, each marked as sample data", () => {
    for (const id of ["recommended", "not-recommended", "insufficient-data"]) {
      const markup = panel(outcomes, id);
      expect(markup.match(/<article/g), id).toHaveLength(1);
      expect(text(markup), id).toMatch(/Sample data/i);
      expect(text(markup), id).toMatch(/Illustrative data for a fictional agent/);
    }
  });

  it("shows one code example per developer tab", () => {
    for (const id of ["mcp", "sdk", "http"]) {
      expect(panel(developers, id).match(/<pre/g), id).toHaveLength(1);
    }
    expect(text(panel(developers, "http"))).toContain("curl -s");
    expect(text(panel(developers, "sdk"))).toContain("checkAgentTrust(");
  });
});

describe("home page hero and confidence legend", () => {
  it("keeps exactly one report in the hero, labelled as sample data", () => {
    expect(hero.match(/<article/g)).toHaveLength(1);
    expect(text(hero)).toMatch(/Sample data/i);
    expect(text(hero)).toContain("Illustrative data for a fictional agent — not a live lookup.");
  });

  it("explains what the confidence bars mean, level by level, highest first", () => {
    expect(text(evidence)).toMatch(/bars on a trust report count the confidence level/);
    const levels = [...evidence.matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) =>
      text(m[1]).replace("Confidence:", "").trim(),
    );
    expect(levels).toEqual(["High", "Medium", "Low", "Insufficient data"]);
  });

  it("states the decision thresholds from the scoring constants", () => {
    expect(text(evidence)).toMatch(/score ≥ 50/);
    expect(text(evidence)).toMatch(/Verified, and a current score ≥ 90/);
  });
});

describe("home page wording stays within what AgentTrust can show", () => {
  const all = text(html);

  it("makes no certification, guarantee or endorsement claim", () => {
    expect(all).not.toMatch(/\bcertif(ied|ication)\b|\bendorse|\baudited\b|\bcompliant\b|100%/i);
    expect(all).not.toMatch(/\btrusted by\b|\bsafe to (use|call)\b|\bguarantee(s|d)\b/i);
    // "guarantee" appears only in the explicit disclaimer.
    expect(all.match(/guarantee/gi)).toEqual(["guarantee"]);
    expect(all).toContain("not a security guarantee");
  });

  it("claims no customers, usage numbers or pricing", () => {
    expect(all).not.toMatch(/\bcustomers?\b|\btestimonial|\bpricing\b|\$\d|\bper month\b|\bfree\b/i);
    expect(all).not.toMatch(/\b\d[\d,]*\+? (agents|checks|teams|companies) (monitored|served|run)\b/i);
  });
});
