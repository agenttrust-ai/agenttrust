import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { FIELD, INTERESTS } from "@/lib/pilot/application-options";
import { PILOT_PRICING_COPY, findProhibitedClaims } from "@/lib/pilot/trust-profile";

// The page's markup only; the server action (and its database) is never called.
vi.mock("@/lib/pilot/actions", () => ({ submitPilotApplication: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { default: PilotApplyPage, metadata } = await import("./page");
const html = renderToStaticMarkup(await PilotApplyPage());
const text = html
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x27;/g, "'")
  .replace(/&amp;/g, "&")
  .replace(/\s+/g, " ");

describe("/pilot/apply", () => {
  it("is not indexed", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("asks only for the planned fields", () => {
    const names = [...new Set([...html.matchAll(/name="([^"]+)"/g)].map((m) => m[1]))].sort();
    expect(names).toEqual(
      [
        FIELD.companyName,
        FIELD.website,
        FIELD.email,
        FIELD.contactName,
        FIELD.contactRole,
        FIELD.productCategory,
        FIELD.painFrequency,
        FIELD.painNote,
        FIELD.interest,
        FIELD.consent,
        FIELD.honeypot,
        FIELD.startedAt,
      ].sort(),
    );
    expect(html).not.toMatch(/type="password"|type="file"|type="tel"/);
  });

  it("marks the required fields and leaves consent unchecked", () => {
    for (const name of [FIELD.companyName, FIELD.website, FIELD.email]) {
      expect(html, name).toMatch(new RegExp(`name="${name}"[^>]*required|required[^>]*name="${name}"`));
    }
    const consent = html.match(/<input[^>]*name="consent"[^>]*>/)?.[0] ?? "";
    expect(consent).not.toMatch(/checked/);
    expect(html).toContain('href="/privacy#pilot"');
  });

  it("hides the honeypot from people and assistive tech", () => {
    const wrapper = html.match(/<div aria-hidden="true"[^>]*>[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(wrapper).toContain(`name="${FIELD.honeypot}"`);
    expect(wrapper).toMatch(/tabindex="-1"/i);
  });

  it("lists every interest, with the badge marked planned", () => {
    for (const interest of INTERESTS) expect(text).toContain(interest.label.replace(/'/g, "'"));
    expect(text).toMatch(/badge, once it's available \(planned\)/);
  });

  it("states the pilot terms and an email alternative", () => {
    expect(text).toContain(PILOT_PRICING_COPY);
    expect(html).toContain(`href="mailto:${SUPPORT_EMAIL}"`);
  });

  it("makes no certification, guarantee or availability claim", () => {
    expect(findProhibitedClaims(text)).toEqual([]);
    expect(text).not.toMatch(/\b(certified|guarantee|verified vendor|trusted by|customers use)\b/i);
  });
});
