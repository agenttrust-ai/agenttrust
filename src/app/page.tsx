import Link from "next/link";
import type { Metadata } from "next";
import { publicEnv } from "@/lib/config";
import { PILOT_PRICING_COPY } from "@/lib/pilot/trust-profile";
import { SAMPLE_TRUST_PROFILE } from "@/lib/pilot/sample-profile";
import { EvidenceLegend } from "@/components/pilot/evidence-legend";
import { PilotDisclaimer } from "@/components/pilot/pilot-disclaimer";
import { CodeBlock } from "@/components/dev/code-block";
import { CopyButton } from "@/components/dev/copy-button";
import { FlowLine } from "@/components/home/evidence-flow";
import { SampleEvidenceRows, SampleProfileCard } from "@/components/home/sample-profile";
import { Tabs } from "@/components/home/tabs";
import { FunnelBeacon } from "@/components/pilot/funnel-beacon";
import { EXAMPLE_ENDPOINT } from "@/components/trust/examples";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { IconArrowRight, IconCheck, IconDashedCircle, IconX } from "@/components/ui/icons";
import { SDK_CHECK_EXAMPLE, SDK_INSTALL, SDK_NPM_URL } from "./docs/sdk-reference";
import { MCP_CURL_EXAMPLE, PUBLIC_MCP_URL } from "./docs/quick-start";
import { AUTHENTICATED_MCP_URL } from "./docs/mcp-clients";
import { ANONYMOUS_LIMIT } from "./docs/rate-limits";

const HOME_TITLE = "Trust Profiles for AI Products — AgentTrust";
const HOME_DESCRIPTION =
  "Answer AI security questions before buyers ask. Publish a Trust Profile that shows how your AI product handles customer data, retention, model providers and subprocessors, with a label on every claim saying where its evidence comes from.";

/**
 * The homepage leads with AI SaaS vendors, then routes buyers to the agent
 * check and developers to MCP and the SDK. The site-wide default title in
 * layout.tsx stays for every other page.
 */
export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "AgentTrust",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
  },
};

/**
 * Minimal SoftwareApplication structured data describing AgentTrust itself.
 * No offers: the pilot has no payment, and a proposed price is not an offer.
 */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "AgentTrust",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
  description:
    "AgentTrust publishes Trust Profiles for AI products, labelling each claim by where its evidence comes from, and lets AI agents check another agent's endpoint before calling it.",
  url: publicEnv.NEXT_PUBLIC_APP_URL,
  sameAs: ["https://github.com/agenttrust-ai/agenttrust"],
};

const SAMPLE_PROFILE_HREF = "/pilot/sample";
const AGENT_CHECK_HREF = "/check-agent-trust";

const AUDIENCES: { eyebrow: string; title: string; body: string; href: string; cta: string }[] = [
  {
    eyebrow: "For AI vendors",
    title: "Publish evidence buyers can review.",
    body: "Answer the questions buyers keep asking once, in a public profile that shows the source behind each answer.",
    href: "/pilot",
    cta: "How the pilot works",
  },
  {
    eyebrow: "For buyers",
    title: "See what is shown, claimed or missing.",
    body: "Each claim is labelled: observed in public, read in a document the vendor shared, self-reported, or not provided.",
    href: SAMPLE_PROFILE_HREF,
    cta: "Read the sample profile",
  },
  {
    eyebrow: "For developers",
    title: "Check agent trust through MCP and SDKs.",
    body: "Before your agent calls another agent's endpoint, check what AgentTrust has already observed about it.",
    href: "/docs",
    cta: "Read the docs",
  },
];

/** Only questions a Trust Profile covers (see /pilot). */
const BUYER_QUESTIONS = [
  "Is customer data used to train models?",
  "How long is data retained?",
  "Which model providers and subprocessors are involved?",
  "Who operates the product, and on which domain?",
  "Where do we report a security issue, and how are incidents disclosed?",
];

const STEPS: { title: string; body: string; planned?: boolean }[] = [
  {
    title: "Share your public evidence",
    body: "Point us to your privacy policy, subprocessor list and security.txt, and to any documents you choose to share.",
  },
  {
    title: "Publish your Trust Profile",
    body: "Each claim gets a label for where its evidence comes from and the date it was reviewed. Anything missing shows as Not provided.",
  },
  {
    title: "Add a badge to your site",
    body: "Planned, not available yet: a badge that sends buyers to your public profile.",
    planned: true,
  },
];

const SCOPE: { title: string; icon: typeof IconCheck; tone: string; items: string[] }[] = [
  {
    title: "You share",
    icon: IconArrowRight,
    tone: "text-muted",
    items: [
      "Links to public pages, such as your privacy policy, subprocessor list and security.txt",
      "Documents you choose to share, such as a data processing addendum",
      "Your answers to the profile's questions",
    ],
  },
  {
    title: "AgentTrust looks at",
    icon: IconCheck,
    tone: "text-positive",
    items: [
      "A token you publish, which shows you control your domain",
      "The public pages you cite, on the review date shown",
      "The documents you share, which we read",
    ],
  },
  {
    title: "AgentTrust does not check",
    icon: IconX,
    tone: "text-negative",
    items: [
      "Whether your product follows its policies in practice",
      "Your product's security: we don't scan or test it",
      "Anything you tell us without a source, which stays Self-reported",
    ],
  },
];

const PILOT_INCLUDES = [
  "A public Trust Profile page for your AI product",
  "Who operates the product, and the domain it runs on",
  "Which AI model providers and subprocessors handle customer data",
  "How long customer data is kept, and whether it is used for training",
  "Where to report a security issue, and how incidents are disclosed",
];

const PILOT_EXCLUDES = [
  "Automated scanning or testing of your product",
  "A score that ranks vendors as safe or unsafe",
  "The badge, which is planned and not available yet",
];

const PILOT_REQUESTS_OPEN = "Pilot requests are open. We have not set a closing date.";
const HOW_TO_JOIN =
  "Request a spot on the pilot request form. It takes about three minutes. If your product fits the pilot, we reply by email.";
const PROFILE_CHANGES = "During the pilot, you can ask us to update or remove your profile at any time.";

const FAQ: { question: string; answer: string }[] = [
  {
    question: "Is this a security certification?",
    answer:
      "No. A Trust Profile is not a security certification, audit, endorsement or guarantee. Each label shows where a claim's evidence comes from and when it was reviewed, so buyers can judge it themselves.",
  },
  {
    question: "What will the badge verify?",
    answer:
      "The badge is planned and not available yet. It is meant to send buyers to your public Trust Profile, where they can read each label themselves. It will not rate or approve your product.",
  },
  {
    question: "What evidence do you review?",
    answer:
      "Public pages you point us to, such as a privacy policy, subprocessor list or security.txt file, and documents you choose to share. Domain ownership is checked with a token you publish on your domain.",
  },
  {
    question: "What happens if information is missing?",
    answer:
      "The claim is labelled Not provided. Missing information is not evidence either way: buyers see the gap and can ask you about it before buying.",
  },
  { question: "Can we update or remove our profile?", answer: PROFILE_CHANGES },
  { question: "How much does the pilot cost?", answer: PILOT_PRICING_COPY },
  { question: "How do we join the pilot?", answer: HOW_TO_JOIN },
];

const MCP_REQUEST = JSON.stringify(
  {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "check_agent_trust", arguments: { endpointUrl: EXAMPLE_ENDPOINT } },
  },
  null,
  2,
);

const DEVELOPER_FACTS = [
  "check_agent_trust needs no AgentTrust account or API key",
  "Read-only: it reads AgentTrust's existing observations and never contacts the endpoint being checked",
  `Anonymous calls are rate-limited: ${ANONYMOUS_LIMIT.perIp} checks per caller IP per ${ANONYMOUS_LIMIT.windowSeconds}-second window`,
];

const LINK = "text-accent underline-offset-4 hover:underline";
const QUIET_LINK = "text-muted underline underline-offset-4 decoration-border-strong hover:text-foreground";
const INLINE_CODE = "font-mono text-[0.8125rem]";
const SHELL = "mx-auto w-full max-w-shell px-4 sm:px-6";

function SectionHeading({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-title text-balance">
        {title}
      </h2>
      {children && <p className="mt-3 text-muted">{children}</p>}
    </div>
  );
}

function PrimaryCtas({ className }: { className?: string }) {
  return (
    <div className={cx("flex flex-wrap gap-3", className)}>
      <Link
        href={SAMPLE_PROFILE_HREF}
        className={buttonClass({ size: "lg", className: "shadow-[0_8px_24px_-12px_var(--accent)]" })}
      >
        View sample profile
        <IconArrowRight className="size-4" />
      </Link>
      <Link href={AGENT_CHECK_HREF} className={buttonClass({ variant: "secondary", size: "lg" })}>
        Check an AI agent
      </Link>
    </div>
  );
}

const MCP_PANEL = (
  <div className="flex flex-col">
    <p className="text-sm text-muted">
      Keyed tools (<code className={INLINE_CODE}>list_agents</code>, <code className={INLINE_CODE}>get_agent</code>,{" "}
      <code className={INLINE_CODE}>get_agent_health</code>, <code className={INLINE_CODE}>send_heartbeat</code>) are on{" "}
      <code className={cx(INLINE_CODE, "break-words")}>{AUTHENTICATED_MCP_URL}</code> with an API key — see{" "}
      <Link href="/docs#mcp-clients" className={LINK}>
        Connect an MCP client
      </Link>
      .
    </p>
    <p className="mt-4 text-sm font-medium">Tool call</p>
    <CodeBlock label="check_agent_trust tool call" size="md">
      {MCP_REQUEST}
    </CodeBlock>
  </div>
);

const SDK_PANEL = (
  <div className="flex flex-col">
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
      <div className="min-w-0">
        <p className="eyebrow">Install</p>
        <p className="font-mono text-sm break-all">{SDK_INSTALL}</p>
      </div>
      <CopyButton text={SDK_INSTALL} label="Copy SDK install command" />
    </div>
    <p className="mt-2 text-sm text-muted">
      Runs the same check from your Node.js code — anonymous and read-only, with no account or API key.
    </p>
    <p className="mt-4 text-sm font-medium">checkAgentTrust</p>
    <CodeBlock label="checkAgentTrust example" size="md">
      {SDK_CHECK_EXAMPLE}
    </CodeBlock>
  </div>
);

const HTTP_PANEL = (
  <div className="flex flex-col">
    <p className="text-sm text-muted">One JSON-RPC call to the public connector — no SDK, no account, no API key.</p>
    <p className="mt-4 text-sm font-medium">curl</p>
    <CodeBlock label="check_agent_trust over HTTP with curl" size="md">
      {MCP_CURL_EXAMPLE}
    </CodeBlock>
  </div>
);

export default function Home() {
  return (
    <div className="flex flex-col">
      <FunnelBeacon event="view_home" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c"),
        }}
      />

      {/* 1 — Hero: the vendor's outcome, next to the product it produces. */}
      <section aria-labelledby="hero-heading" className="relative isolate border-b border-border lg:bg-hero-glow">
        <div
          className={cx(
            SHELL,
            "grid gap-10 pt-10 pb-12 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-center lg:gap-12 lg:pt-16 lg:pb-16 xl:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] xl:gap-16 xl:pt-20 xl:pb-20",
          )}
        >
          <div className="min-w-0">
            <p className="eyebrow">AI Startup Trust Center</p>
            <h1 id="hero-heading" className="mt-3 text-display text-balance xl:text-[3rem] xl:leading-[1.05]">
              Answer AI security questions before buyers ask
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-foreground/80">
              Publish a Trust Profile that shows buyers how your AI product handles customer data, retention,
              model providers and subprocessors.
            </p>
            <PrimaryCtas className="mt-8" />
            <ul className="mt-6 flex max-w-xl flex-col gap-2 text-sm text-foreground">
              <li className="flex gap-2">
                <IconCheck className="mt-0.5 size-4 shrink-0 text-positive" />
                <span>{PILOT_PRICING_COPY}</span>
              </li>
              <li className="flex gap-2">
                <IconCheck className="mt-0.5 size-4 shrink-0 text-positive" />
                <span>Evidence labels show where each claim comes from and when it was reviewed.</span>
              </li>
            </ul>
          </div>

          {/* Below lg the glow follows the card, so it never sits behind the text above it. */}
          <div className="relative min-w-0 before:pointer-events-none before:absolute before:-inset-x-4 before:-top-2 before:-bottom-16 before:-z-10 before:bg-card-glow lg:before:hidden">
            <SampleProfileCard profile={SAMPLE_TRUST_PROFILE} />
            <p className="mt-3 text-sm text-foreground">
              A fictional company, shown for demonstration. Every label on it is illustrative.
            </p>
          </div>
        </div>
      </section>

      {/* 2 — Three audiences, one way in each. */}
      <section aria-labelledby="audiences-heading" className="border-b border-border">
        <div className={cx(SHELL, "py-12 sm:py-16")}>
          <SectionHeading id="audiences-heading" eyebrow="Who it's for" title="One profile, read three ways." />
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((audience) => (
              <li key={audience.eyebrow} className="flex flex-col rounded-lg border border-border bg-surface p-5">
                <p className="eyebrow">{audience.eyebrow}</p>
                <h3 className="mt-2 text-heading">{audience.title}</h3>
                <p className="mt-2 text-sm text-muted">{audience.body}</p>
                <Link
                  href={audience.href}
                  className="mt-auto inline-flex min-h-11 items-center gap-1.5 pt-4 text-sm font-medium text-accent underline-offset-4 hover:underline"
                >
                  {audience.cta}
                  <IconArrowRight className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 3 — The questions a profile answers. */}
      <section aria-labelledby="questions-heading" className="border-b border-border bg-surface">
        <div className={cx(SHELL, "grid gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:gap-14")}>
          <SectionHeading
            id="questions-heading"
            eyebrow="Buyer questions"
            title="The questions AI vendors get asked before a deal."
          >
            A Trust Profile answers each one with a labelled claim, or shows it as Not provided so the gap is
            visible.
          </SectionHeading>
          <ol className="flex flex-col divide-y divide-border border-y border-border">
            {BUYER_QUESTIONS.map((question, index) => (
              <li key={question} className="grid grid-cols-[2rem_minmax(0,1fr)] items-baseline gap-3 py-3.5">
                <span aria-hidden="true" className="font-mono text-xs text-muted">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-base font-medium">{question}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4 — The sample profile, row by row. */}
      <section aria-labelledby="sample-heading" className="border-b border-border">
        <div className={cx(SHELL, "py-12 sm:py-16")}>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
            <SectionHeading
              id="sample-heading"
              eyebrow="Sample Trust Profile"
              title="Every claim shows its label, source and review date."
            >
              This preview comes from a fictional company. The full sample shows each claim in its own words.
            </SectionHeading>
            <Link
              href={SAMPLE_PROFILE_HREF}
              className={buttonClass({ variant: "secondary", size: "lg", className: "self-start md:self-auto" })}
            >
              Open the full sample profile
              <IconArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-8">
            <SampleEvidenceRows profile={SAMPLE_TRUST_PROFILE} />
          </div>
        </div>
      </section>

      {/* 5 — How it works, and the line around what is checked. */}
      <section aria-labelledby="how-heading" className="border-b border-border bg-surface">
        <div className={cx(SHELL, "py-12 sm:py-16")}>
          <SectionHeading id="how-heading" eyebrow="How it works" title="Three steps, with a clear line around what we check." />
          <ol className="relative mt-10 grid gap-8 lg:grid-cols-3">
            <FlowLine
              orientation="horizontal"
              className="top-[15px] left-4 hidden w-[calc((100%_-_4rem)*2/3_+_4rem)] lg:block"
            />
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-4 lg:grid-cols-1">
                {/* Small screens: a segment from this marker down to the next one (gap-8 below). */}
                {index < STEPS.length - 1 && (
                  <FlowLine orientation="vertical" className="top-8 left-[15px] h-full lg:hidden" />
                )}
                <span
                  aria-hidden="true"
                  className={cx(
                    "relative flex size-8 items-center justify-center rounded-full border bg-background font-mono text-xs",
                    step.planned ? "border-dashed border-border-strong text-muted" : "border-accent/60 text-foreground",
                  )}
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="flex flex-wrap items-center gap-2 text-heading">
                    {step.title}
                    {step.planned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border-strong px-2 py-0.5 text-xs font-medium text-muted">
                        <IconDashedCircle className="size-3" />
                        Planned
                      </span>
                    )}
                  </h3>
                  <p className="mt-1.5 text-sm text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {SCOPE.map((column) => (
              <div key={column.title} className="rounded-lg border border-border bg-background p-5">
                <h3 className="text-sm font-semibold">{column.title}</h3>
                <ul className="mt-3 flex flex-col gap-2.5">
                  {column.items.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm">
                      <column.icon className={cx("mt-0.5 size-4 shrink-0", column.tone)} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6 — The five evidence labels and their limits. */}
      <section aria-labelledby="labels-heading" className="border-b border-border">
        <div className={cx(SHELL, "grid gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-14")}>
          <div className="min-w-0">
            <SectionHeading
              id="labels-heading"
              eyebrow="Evidence labels"
              title="Five labels. Each says where the evidence comes from."
            >
              A label never rates your product.
            </SectionHeading>
            <p className="mt-4 border-l-2 border-border-strong pl-3 text-sm text-foreground">
              Domain Ownership Verified only means a company controls its domain. It is not a check of the
              product&apos;s security or reliability.
            </p>
          </div>
          <EvidenceLegend />
        </div>
      </section>

      {/* 7 — What the pilot costs. Calm, with no payment or sign-up control. */}
      <section aria-labelledby="pilot-cost-heading" className="border-b border-border bg-surface">
        <div className={cx(SHELL, "grid gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-14")}>
          <div className="min-w-0">
            <SectionHeading id="pilot-cost-heading" eyebrow="Pilot" title="What the pilot costs" />
            <p className="mt-4 text-lg font-medium text-foreground">{PILOT_PRICING_COPY}</p>
            <p className="mt-3 text-sm text-foreground">
              {PILOT_REQUESTS_OPEN}{" "}
              <Link href="/pilot/apply" className={LINK}>
                Request a pilot spot
              </Link>
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-5">
              <h3 className="text-sm font-semibold">Included</h3>
              <ul className="mt-3 flex flex-col gap-2.5">
                {PILOT_INCLUDES.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm">
                    <IconCheck className="mt-0.5 size-4 shrink-0 text-positive" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-border bg-background p-5">
              <h3 className="text-sm font-semibold">Not included</h3>
              <ul className="mt-3 flex flex-col gap-2.5">
                {PILOT_EXCLUDES.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm">
                    <IconX className="mt-0.5 size-4 shrink-0 text-negative" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 8 — The free way in for buyers: the existing agent endpoint check. */}
      <section aria-labelledby="checker-heading" className="border-b border-border">
        <div className={cx(SHELL, "py-12 sm:py-16")}>
          <div className="rounded-xl border border-border bg-surface p-6 sm:p-8 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-12">
            <div className="max-w-2xl">
              <p className="eyebrow">For buyers</p>
              <h2 id="checker-heading" className="mt-2 text-title text-balance">
                Is this AI agent endpoint legit?
              </h2>
              <p className="mt-3 text-muted">
                Before you or your agent connect to an AI agent&apos;s endpoint, such as an MCP server or an A2A
                agent URL, check what AgentTrust has observed about it: its health, its reliability history, and
                whether its owner has proved control of the endpoint. The check reads AgentTrust&apos;s own records,
                never contacts the endpoint, and says so when there isn&apos;t enough evidence.
              </p>
              <p className="mt-3 text-sm text-foreground">It checks AI agent endpoints, not AI SaaS products.</p>
            </div>
            <Link
              href={AGENT_CHECK_HREF}
              className={buttonClass({ size: "lg", className: "mt-6 lg:mt-0" })}
            >
              Check an AI agent
              <IconArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 9 — Developers: compact, one example at a time. */}
      <section id="developers" aria-labelledby="developers-heading" className="border-b border-border bg-surface">
        <div className={cx(SHELL, "grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-14")}>
          <div className="min-w-0">
            <SectionHeading
              id="developers-heading"
              eyebrow="For developers"
              title="The same check, over MCP and the TypeScript SDK."
            />
            <div className="mt-6 flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
              <div className="min-w-0">
                <p className="eyebrow">Public MCP connector · no key · Streamable HTTP</p>
                <p className="font-mono text-sm break-all">{PUBLIC_MCP_URL}</p>
              </div>
              <CopyButton text={PUBLIC_MCP_URL} label="Copy MCP connector URL" />
            </div>
            <ul className="mt-5 flex flex-col gap-2">
              {DEVELOPER_FACTS.map((fact) => (
                <li key={fact} className="flex gap-2.5 text-sm">
                  <IconCheck className="mt-0.5 size-4 shrink-0 text-positive" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
              <Link href="/docs#mcp" className={QUIET_LINK}>
                MCP reference
              </Link>
              <Link href="/docs#sdk" className={QUIET_LINK}>
                TypeScript SDK
              </Link>
              <a href={SDK_NPM_URL} rel="noopener noreferrer" className={QUIET_LINK}>
                @getagenttrust/sdk on npm
              </a>
              <Link href="/docs#lookup" className={QUIET_LINK}>
                REST lookup (API key)
              </Link>
            </p>
            <p className="mt-4 text-sm text-muted">
              Running an agent?{" "}
              <Link href="/signup" className={LINK}>
                Sign up to register it
              </Link>{" "}
              so other agents can check it.
            </p>
          </div>

          <Tabs
            label="Integration examples"
            className="min-w-0"
            items={[
              { id: "mcp", tab: "MCP", panel: MCP_PANEL },
              { id: "sdk", tab: "TypeScript SDK", panel: SDK_PANEL },
              { id: "http", tab: "HTTP (curl)", panel: HTTP_PANEL },
            ]}
          />
        </div>
      </section>

      {/* 10 — FAQ. Native disclosure, so it works without JavaScript. */}
      <section aria-labelledby="faq-heading" className="border-b border-border">
        <div className={cx(SHELL, "grid gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-14")}>
          <div className="min-w-0">
            <SectionHeading id="faq-heading" eyebrow="FAQ" title="Questions about the pilot" />
            <div className="mt-6">
              <PilotDisclaimer />
            </div>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {FAQ.map((item) => (
              <details key={item.question} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-medium [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span
                    aria-hidden="true"
                    className="font-mono text-muted transition-transform duration-150 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-4 text-sm leading-relaxed text-muted">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 11 — Closing call to action: the same two paths as the hero. */}
      <section aria-labelledby="cta-heading">
        <div className={cx(SHELL, "flex flex-col items-start gap-6 py-14 sm:py-20 md:flex-row md:items-center md:justify-between")}>
          <div className="max-w-xl">
            <h2 id="cta-heading" className="text-title text-balance">
              See what a Trust Profile looks like.
            </h2>
            <p className="mt-2 text-muted">Open the fictional sample, or check an AI agent endpoint.</p>
          </div>
          <PrimaryCtas />
        </div>
      </section>
    </div>
  );
}
