import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { CALLER_KEY_PERIOD_DAYS, TELEMETRY_RETENTION_DAYS } from "@/lib/telemetry/trust-check-events";
import { PILOT_APPLICATION_RETENTION_DAYS } from "@/lib/pilot/application";
import { FUNNEL_RETENTION_DAYS } from "@/lib/pilot/funnel";
import { FIELD } from "@/lib/pilot/application-options";
import { SiteFooter } from "@/components/shell/site-footer";
import DocsPage from "../docs/page";
import sitemap from "../sitemap";
import vercelConfig from "../../../vercel.json";
import PrivacyPage, { metadata } from "./page";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("/privacy", () => {
  const html = renderToStaticMarkup(PrivacyPage());
  const body = text(html);

  it("is canonical at /privacy", () => {
    expect(metadata.alternates?.canonical).toBe("/privacy");
  });

  it("publishes the support, privacy and security contact as a mailto link", () => {
    expect(html).toContain(`href="mailto:${SUPPORT_EMAIL}"`);
    expect(body).toMatch(/report a security issue/i);
  });

  it("states the data handling the code actually does", () => {
    expect(body).toContain("We never contact that URL during a check");
    expect(body).toContain(`changes every ${CALLER_KEY_PERIOD_DAYS} days`);
    expect(body).toContain(`deleted after ${TELEMETRY_RETENTION_DAYS} days`);
    expect(body).toMatch(/do not store the raw IP address/);
    expect(body).toMatch(/secret key that changes every day/);
    expect(body).toMatch(/AES-256-GCM/);
    expect(body).toMatch(/do not receive, request or store conversation content/);
  });

  it("describes the pilot request form: what is stored, why, who sees it, and for how long", () => {
    const pilot = text(html.match(/<section id="pilot"[\s\S]*?<\/section>/)?.[0] ?? "");
    expect(pilot).toContain("company name, product website and work email");
    expect(pilot).toMatch(/only to reply to you about the pilot/);
    expect(pilot).toMatch(/not readable through our public APIs/);
    expect(pilot).toContain(`deleted ${PILOT_APPLICATION_RETENTION_DAYS} days after the last time you sent one`);
    expect(pilot).toMatch(/don't share it with anyone else/);
    expect(pilot).toMatch(/internal notes about it, which are deleted with your request/);
    expect(html).toContain('href="/pilot/apply"');
  });

  it("names every optional field the form asks for", () => {
    const pilot = text(html.match(/<section id="pilot"[\s\S]*?<\/section>/)?.[0] ?? "");
    for (const phrase of ["name", "role", "product category", "how often buyers ask you security questions", "a short note", "consent"]) {
      expect(pilot, phrase).toContain(phrase);
    }
    expect(Object.keys(FIELD)).toHaveLength(12);
  });

  it("describes the pilot page counts as cookie-free daily totals", () => {
    expect(body).toMatch(/daily totals only: no cookie, account, IP address or other detail/);
    expect(body).toContain(`Totals are deleted after ${FUNNEL_RETENTION_DAYS} days`);
    expect(body).toMatch(/pilot request form and the pilot page counter are rate-limited/);
  });

  it("covers both MCP endpoints", () => {
    expect(body).toContain("/api/mcp");
    expect(body).toContain("/api/mcp/public");
  });

  it("shows the effective date and names who runs AgentTrust", () => {
    expect(body).toContain("Effective 18 December 2026.");
    expect(body).toContain("AgentTrust is run by Gwangmyeong Lee, based in South Korea");
    expect(body).not.toContain("Kwangmyeong");
  });

  it("says where data is processed, and the hosting region it names is the one we deploy to", () => {
    const sharing = text(html.match(/<section id="sharing"[\s\S]*?<\/section>/)?.[0] ?? "");
    expect(sharing).toMatch(/service providers that process data only on our behalf/);
    expect(sharing).toContain("stored in Supabase's Singapore region");
    expect(sharing).toContain("our server code runs in Vercel's Singapore region");
    expect(sharing).toMatch(/stored by Google/);
    expect(sharing).toMatch(/processed outside the country where you live/);
    // vercel.json pins the functions to Singapore (sin1); keep the policy and the deploy in step.
    expect(vercelConfig.regions).toEqual(["sin1"]);
  });

  it("deletes a pilot request with its notes on request, after checking who is asking", () => {
    expect(body).toContain("we delete your request together with that record and those notes");
    expect(body).toContain("we confirm that it comes from the email address on file");
  });

  it("uses one contact address throughout, the AgentTrust support mailbox", () => {
    expect(SUPPORT_EMAIL).toBe("getangenttrust@gmail.com");
    const addresses = new Set([...html.matchAll(/mailto:([^"]+)"/g)].map((match) => match[1]));
    expect([...addresses]).toEqual([SUPPORT_EMAIL]);
    const visible = new Set(body.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []);
    expect([...visible]).toEqual([SUPPORT_EMAIL]);
  });
});

describe("links to /privacy and the support contact", () => {
  it("the site footer links to /privacy", () => {
    expect(renderToStaticMarkup(SiteFooter())).toContain('href="/privacy"');
  });

  it("the sitemap lists /privacy", () => {
    expect(sitemap().some((entry) => entry.url.endsWith("/privacy"))).toBe(true);
  });

  it("/docs documents the public connector endpoint and the support contact", () => {
    const html = renderToStaticMarkup(DocsPage());
    expect(html).toContain("https://getagenttrust.com/api/mcp/public");
    expect(html).toContain(`href="mailto:${SUPPORT_EMAIL}"`);
    expect(html).toContain('href="#support"');
    expect(html).toContain('href="/privacy"');
  });
});
