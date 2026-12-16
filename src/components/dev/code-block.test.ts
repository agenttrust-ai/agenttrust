import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CodeBlock } from "./code-block";

describe("CodeBlock size option", () => {
  it("renders the default exactly as before the option existed (as /docs uses it)", () => {
    const html = renderToStaticMarkup(CodeBlock({ children: "x", label: "Example" }));
    expect(html).toContain(
      '<pre tabindex="0" aria-label="Example" class="overflow-x-auto rounded-md p-3 pr-20 font-mono text-xs leading-relaxed">',
    );
  });

  it("uses a larger size only when asked", () => {
    const html = renderToStaticMarkup(CodeBlock({ children: "x", size: "md" }));
    expect(html).toContain("font-mono text-[0.8125rem] leading-relaxed");
    expect(html).not.toContain("text-xs leading-relaxed");
  });
});
