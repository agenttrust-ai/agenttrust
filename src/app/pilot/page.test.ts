import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import sitemap from "../sitemap";
import robots from "../robots";
import PilotPage, { metadata as pilotMetadata } from "./page";
import SamplePage, { metadata as sampleMetadata } from "./sample/page";
import { SAMPLE_TRUST_PROFILE } from "@/lib/pilot/sample-profile";
import { EVIDENCE_LABELS, EVIDENCE_STATUSES, findProhibitedClaims, PILOT_PRICING_COPY } from "@/lib/pilot/trust-profile";
import { PILOT_DISCLAIMER_TITLE } from "@/components/pilot/pilot-disclaimer";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The page text that makes claims: without the parts that list what a Trust
 * Profile is not (the disclaimer and "does not do"), which name certification
 * on purpose. Checked by a supporting test; human review still applies.
 */
const claimText = (html: string) =>
  text(
    html
      .replace(/<section aria-labelledby="not-heading"[\s\S]*?<\/section>/, "")
      .replace(new RegExp(`<div[^>]*>(?:(?!<div)[\\s\\S])*?${PILOT_DISCLAIMER_TITLE}[\\s\\S]*$`), ""),
  );

const pages = [
  { path: "/pilot", html: renderToStaticMarkup(PilotPage()), metadata: pilotMetadata },
  { path: "/pilot/sample", html: renderToStaticMarkup(SamplePage()), metadata: sampleMetadata },
];

describe.each(pages)("$path", ({ path, html, metadata }) => {
  const body = text(html);

  it("is noindex, nofollow", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("shows the disclaimer that domain ownership and public information are not a security certification", () => {
    expect(body).toContain(PILOT_DISCLAIMER_TITLE);
    expect(body).toContain("A Trust Profile is not a security certification, audit, endorsement or guarantee.");
    expect(body).toContain("Domain ownership verification only shows that a company controls its domain.");
  });

  it("has no prohibited wording outside the disclaimer", () => {
    expect(findProhibitedClaims(claimText(html))).toEqual([]);
  });

  it("has no form, mailto link, external script or tracking", () => {
    expect(html).not.toMatch(/<form\b/i);
    expect(html).not.toMatch(/mailto:/i);
    expect(html).not.toMatch(/<script\b/i);
    expect(html).not.toMatch(/<iframe\b/i);
    expect(html).not.toMatch(/analytics|gtag|posthog|plausible/i);
  });

  it("is not listed in the sitemap, and robots.txt is unchanged", () => {
    expect(sitemap().map((entry) => entry.url)).not.toContain(expect.stringContaining("/pilot"));
    expect(robots().rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/internal"] });
    expect(path.startsWith("/pilot")).toBe(true);
  });
});

describe("/pilot landing page", () => {
  const html = pages[0].html;
  const body = text(html);

  it("leads with the request form, then the sample profile", () => {
    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(["/pilot/apply", "/pilot/sample"]);
    expect(body).toMatch(/Request a pilot spot .*View sample profile/);
  });

  it("explains how to join without promising a timeline or a review step", () => {
    const join = text(html.match(/<section aria-labelledby="join-heading"[\s\S]*?<\/section>/)?.[0] ?? "");
    expect(join).toMatch(/short form.*nothing to pay/);
    expect(join).toMatch(/If your product fits the pilot, we reply by email/);
    expect(join).not.toMatch(/\b(within|hours?|business days?|guarantee|approve)\b/i);
  });

  it("states the approved pricing exactly", () => {
    expect(body).toContain(PILOT_PRICING_COPY);
  });

  it("explains every evidence label", () => {
    for (const status of EVIDENCE_STATUSES) {
      expect(body).toContain(EVIDENCE_LABELS[status].label);
      expect(body).toContain(EVIDENCE_LABELS[status].meaning);
    }
  });
});

describe("/pilot/sample", () => {
  const html = pages[1].html;
  const body = text(html);

  it("is labelled a demonstration of a fictional company, with every label illustrative", () => {
    expect(body).toContain("Demonstration — fictional company");
    expect(body).toMatch(/nothing here was actually verified, observed or reviewed/);
    // One "(illustrative)" beside each item's label, plus one at the end of each source label.
    const sources = SAMPLE_TRUST_PROFILE.items.filter((i) => i.source).length;
    expect(body.match(/\(illustrative\)/g)?.length).toBe(SAMPLE_TRUST_PROFILE.items.length + sources);
  });

  it("shows each claim with its label, review date and source", () => {
    for (const item of SAMPLE_TRUST_PROFILE.items) {
      expect(body).toContain(item.claim);
      expect(body).toContain(EVIDENCE_LABELS[item.status].label);
      expect(html).toContain(`dateTime="${item.reviewedOn}"`);
      if (item.source) expect(body).toContain(item.source.label);
    }
  });

  it("ends with a request CTA and a way back to the pilot", () => {
    const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toEqual(["/pilot/apply", "/pilot"]);
    expect(body).toMatch(/Want a Trust Profile for your product\? .*Request a pilot spot/);
  });

  it("never links out to the fictional domain", () => {
    expect(html).not.toMatch(/href="https?:\/\//);
  });

  it("does not use the generic Verified chip or its shield-with-check icon", () => {
    expect(body).not.toMatch(/(^|[^p] )Verified\b/);
  });
});
