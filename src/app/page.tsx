import Link from "next/link";
import type { Metadata } from "next";
import { publicEnv } from "@/lib/config";
import {
  MIN_SAMPLES_FOR_SCORE,
  SCORE_THRESHOLD_HIGH_CONFIDENCE,
  SCORE_THRESHOLD_RECOMMENDED,
  SCORE_WINDOW_DAYS,
} from "@/lib/reliability/scoring";
import { SCORE_MAX_AGE_HOURS } from "@/lib/reliability/freshness";
import { WELL_KNOWN_VERIFICATION_PATH } from "@/lib/verification/ownership";
import { EndpointCheckForm } from "@/components/check/endpoint-check-form";
import { CodeBlock } from "@/components/dev/code-block";
import { CopyButton } from "@/components/dev/copy-button";
import { Tabs } from "@/components/home/tabs";
import { ConfidenceMeter, TrustReport, type TrustReportData } from "@/components/trust/trust-report";
import { EXAMPLE_ENDPOINT, PRIMARY_EXAMPLE, exampleResult } from "@/components/trust/examples";
import { EVIDENCE, EVIDENCE_ORDER, EvidenceGlyph, type EvidenceKind } from "@/components/trust/evidence";
import { verdictOf, type TrustDecisionView } from "@/components/trust/verdict";
import { NetworkNode, type NodeState } from "@/components/network/network-node";
import { ObservedNetworkBackdrop } from "@/components/network/observed-network";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { IconArrowRight, IconCheck } from "@/components/ui/icons";
import { SDK_CHECK_EXAMPLE, SDK_INSTALL, SDK_NPM_URL } from "./docs/sdk-reference";
import { MCP_CURL_EXAMPLE, PUBLIC_MCP_URL } from "./docs/quick-start";
import { AUTHENTICATED_MCP_URL } from "./docs/mcp-clients";
import { ANONYMOUS_LIMIT } from "./docs/rate-limits";

const HOME_TITLE = "Check an AI Agent Endpoint Before You Call It — AgentTrust";
const HOME_DESCRIPTION =
  "Check an AI agent endpoint before you call it: a read-only, no-API-key trust check returning a machine-readable trustDecision from observed reliability evidence.";

/**
 * The homepage's own title leads with the need an agent (or its developer)
 * searches for, not the brand — the site-wide default in layout.tsx stays
 * for every other page.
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
 * Minimal SoftwareApplication structured data for the homepage — describes
 * AgentTrust itself as a product, not any individual monitored agent (that
 * data has its own, separate JSON-LD-adjacent surface: the A2A Agent Card
 * at /.well-known/agent-card.json). No pricing/offers claim included —
 * there is no paid tier to describe, and inventing one would be exactly
 * the kind of unsupported claim this content must avoid. Deliberately
 * doesn't mention "reputation" — AgentTrust has no community-rating or
 * review functionality, only monitoring/verification-derived signals.
 */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "AgentTrust",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Any",
  description:
    "AgentTrust is trust infrastructure for AI agents. It helps an AI check another agent or endpoint before invocation using reliability monitoring, endpoint ownership verification, and a machine-readable trustDecision.",
  url: publicEnv.NEXT_PUBLIC_APP_URL,
  sameAs: ["https://github.com/agenttrust-ai/agenttrust"],
};

/** AgentTrust's own test agent — safe to use as a live example. */
const LIVE_EXAMPLE_ENDPOINT = "https://agenttrust-umber.vercel.app/api/test-agent";

/** One example per verdict, shown one at a time in tabs. */
const OUTCOMES: { id: string; data: TrustReportData; node: NodeState; caption: string }[] = [
  {
    id: "recommended",
    data: exampleResult({
      name: "Unverified Agent",
      slug: "unverified-agent",
      status: "healthy",
      score: 88,
      scoreStatus: "fresh",
      verified: false,
    }),
    node: "healthy",
    caption: `Healthy, with a current score of at least ${SCORE_THRESHOLD_RECOMMENDED}. Recommended — at low confidence until its owner verifies the endpoint.`,
  },
  {
    id: "not-recommended",
    data: exampleResult({
      name: "Failing Agent",
      slug: "failing-agent",
      status: "down",
      score: 42,
      scoreStatus: "fresh",
      verified: true,
    }),
    node: "down",
    caption: `Down, and a current score below ${SCORE_THRESHOLD_RECOMMENDED}. Either one alone rules out a recommendation.`,
  },
  {
    id: "insufficient-data",
    data: exampleResult({
      name: "Quiet Agent",
      slug: "quiet-agent",
      status: "healthy",
      score: 97,
      scoreStatus: "stale",
      verified: false,
    }),
    node: "unknown",
    caption:
      "Its last score is out of date. It's shown for reference, but never used for a recommendation.",
  },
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

const FLOW = {
  discover: {
    body: "Your agent finds another agent's endpoint — in an A2A Agent Card, a registry, or its own configuration.",
    code: "endpointUrl",
  },
  trust: {
    body: "Before calling it, your agent asks AgentTrust, which reads the evidence it has already observed for that exact URL.",
    code: "check_agent_trust({ endpointUrl })",
  },
  invoke: {
    body: "Proceed on a recommendation, or apply your own policy to the confidence and reasons. The decision stays yours.",
    code: "trustDecision.recommended",
  },
};

const EVIDENCE_DETAIL: { kind: EvidenceKind; term: string; detail: string }[] = [
  {
    kind: "health",
    term: "Health status",
    detail:
      "Healthy, degraded or down — derived from consecutive results of scheduled health checks, or heartbeats for push-mode agents.",
  },
  {
    kind: "reliability",
    term: "Reliability score",
    detail: `0–100 from the last ${SCORE_WINDOW_DAYS} days of checks: uptime, latency, consistency and incidents. Computed once there are at least ${MIN_SAMPLES_FOR_SCORE} checks.`,
  },
  {
    kind: "freshness",
    term: "Evidence freshness",
    detail: `Current when the agent's latest check produced it — which takes at least ${MIN_SAMPLES_FOR_SCORE} checks in the ${SCORE_WINDOW_DAYS} days before it — and it's at most ${SCORE_MAX_AGE_HOURS} hours old. An out-of-date score is shown for reference but never counts toward a recommendation.`,
  },
  {
    kind: "ownership",
    term: "Endpoint ownership",
    detail: `The owner publishes a token at ${WELL_KNOWN_VERIFICATION_PATH} on the endpoint's origin. Optional — it raises confidence, but is never required for a recommendation.`,
  },
];

/** The confidence rule, highest first — the same thresholds the backend uses. */
const CONFIDENCE_RULE: { level: TrustDecisionView["confidence"]; when: string }[] = [
  { level: "high", when: `Verified, and a current score ≥ ${SCORE_THRESHOLD_HIGH_CONFIDENCE}` },
  { level: "medium", when: `Verified, and a current score ≥ ${SCORE_THRESHOLD_RECOMMENDED}` },
  { level: "low", when: `Not verified, or a current score below ${SCORE_THRESHOLD_RECOMMENDED}` },
  { level: "insufficient_data", when: "No current score" },
];

const MCP_FACTS = [
  "Read-only — reads AgentTrust's existing observations and never contacts the endpoint being checked",
  "No AgentTrust account or API key needed for check_agent_trust",
  "Exact match on the endpoint URL you pass",
  "Machine-readable trustDecision: recommended, confidence, reasons",
  `Anonymous calls are rate-limited: ${ANONYMOUS_LIMIT.perIp} checks per caller IP and ${ANONYMOUS_LIMIT.global} across all anonymous callers, per ${ANONYMOUS_LIMIT.windowSeconds}-second window`,
];

/** What an agent owner does, in order — each step as /docs describes it. */
const OWNER_STEPS: { title: string; body: string }[] = [
  {
    title: "Register the endpoint",
    body: "Create an account, then add your agent's HTTPS endpoint in the dashboard. It starts as a private draft.",
  },
  {
    title: "Activate monitoring",
    body: "Activating makes the agent public and puts it on the health-check schedule — once a day in the default pull mode.",
  },
  {
    title: "Let evidence build up",
    body: `A reliability score needs at least ${MIN_SAMPLES_FOR_SCORE} checks in ${SCORE_WINDOW_DAYS} days, which takes several days in pull mode. Until then, checks return insufficient_data.`,
  },
  {
    title: "Verify ownership (optional)",
    body: `Publish a token at ${WELL_KNOWN_VERIFICATION_PATH} on your endpoint's origin. It raises confidence; it's never required for a recommendation.`,
  },
];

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

const LINK = "text-accent underline-offset-4 hover:underline";
const QUIET_LINK = "text-muted underline underline-offset-4 decoration-border-strong hover:text-foreground";

/** The arrow between two pipeline stages: down on smaller screens, right from lg. */
function FlowConnector() {
  return (
    <span
      aria-hidden="true"
      className="absolute top-full left-8 flex h-10 w-4 -translate-x-1/2 flex-col items-center lg:top-1/2 lg:left-full lg:h-4 lg:w-12 lg:translate-x-0 lg:-translate-y-1/2 lg:flex-row"
    >
      <span className="w-0.5 flex-1 rounded-full bg-muted/50 lg:h-0.5 lg:w-auto" />
      <svg viewBox="0 0 8 8" className="size-3 shrink-0 rotate-90 text-muted lg:rotate-0" fill="currentColor">
        <path d="M0 0 L8 4 L0 8 Z" />
      </svg>
    </span>
  );
}

function FlowStage({
  step,
  title,
  body,
  code,
  connector = false,
}: {
  step: string;
  title: string;
  body: string;
  code: string;
  connector?: boolean;
}) {
  return (
    <li className="relative flex flex-col gap-2 rounded-lg border border-border bg-background p-5">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-xs text-muted">{step}</span>
        <h3 className="text-heading">{title}</h3>
      </div>
      <p className="text-sm text-muted">{body}</p>
      <code className={FLOW_CODE}>{code}</code>
      {connector && <FlowConnector />}
    </li>
  );
}

const FLOW_CODE =
  "mt-auto self-start rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-xs break-all";

/** One verdict example: the report, and why the rule produced it. */
function OutcomePanel({ data, caption }: { data: TrustReportData; caption: string }) {
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] md:items-start md:gap-8">
      <TrustReport data={data} example headingLevel="h3" compact />
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Why this verdict</p>
        <p className="text-foreground">{caption}</p>
        <p className="text-sm text-muted">
          Illustrative data for a fictional agent ({data.name}), produced by
          AgentTrust&apos;s own decision logic.
        </p>
      </div>
    </div>
  );
}

const MCP_PANEL = (
  <div className="flex flex-col">
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
      <div className="min-w-0">
        <p className="eyebrow">Public MCP connector · no key · Streamable HTTP</p>
        <p className="font-mono text-sm break-all">{PUBLIC_MCP_URL}</p>
      </div>
      <CopyButton text={PUBLIC_MCP_URL} label="Copy MCP connector URL" />
    </div>
    <p className="mt-2 text-sm text-muted">
      Keyed tools (<code className="font-mono text-[0.8125rem]">list_agents</code>,{" "}
      <code className="font-mono text-[0.8125rem]">get_agent</code>,{" "}
      <code className="font-mono text-[0.8125rem]">get_agent_health</code>,{" "}
      <code className="font-mono text-[0.8125rem]">send_heartbeat</code>) are on{" "}
      <code className="font-mono text-[0.8125rem] break-words">{AUTHENTICATED_MCP_URL}</code>{" "}
      with an API key — see{" "}
      <Link href="/docs#mcp-clients" className={LINK}>
        Connect an MCP client
      </Link>
      .
    </p>
    <p className="mt-5 text-sm font-medium">Tool call</p>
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
      Runs the same check from your Node.js code — anonymous and read-only,
      with no account or API key.
    </p>
    <p className="mt-5 text-sm font-medium">checkAgentTrust</p>
    <CodeBlock label="checkAgentTrust example" size="md">
      {SDK_CHECK_EXAMPLE}
    </CodeBlock>
  </div>
);

const HTTP_PANEL = (
  <div className="flex flex-col">
    <p className="text-sm text-muted">
      One JSON-RPC call to the public connector — no SDK, no account, no API
      key.
    </p>
    <p className="mt-5 text-sm font-medium">curl</p>
    <CodeBlock label="check_agent_trust over HTTP with curl" size="md">
      {MCP_CURL_EXAMPLE}
    </CodeBlock>
    <p className="mt-3 text-sm text-muted">
      Looking up agents over REST (<code className="font-mono text-[0.8125rem]">/api/v1/agents</code>) needs an
      API key — see{" "}
      <Link href="/docs#lookup" className={LINK}>
        REST lookup
      </Link>
      .
    </p>
  </div>
);

export default function Home() {
  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c"),
        }}
      />

      {/* 1 — Hero: the trust check itself, next to the object it returns. */}
      <section className="relative isolate border-b border-border">
        <ObservedNetworkBackdrop />
        {/* The report column is sized so its left edge lands where the backdrop's node cluster expects it (see observed-network.tsx). */}
        <div className="mx-auto grid w-full max-w-shell gap-10 px-4 pt-10 pb-12 sm:px-6 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:items-center lg:gap-10 lg:pt-16 lg:pb-16 xl:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] xl:gap-14 xl:pt-20 xl:pb-20">
          <div className="min-w-0">
            <p className="eyebrow">Trust infrastructure for AI agents</p>
            <h1 className="mt-3 text-display text-balance xl:text-[2.75rem] xl:leading-[1.08]">
              Know whether to trust an agent before you call it.
            </h1>
            <p className="mt-4 max-w-xl text-muted">
              AgentTrust checks an agent endpoint against the monitoring,
              reliability and ownership evidence it has already collected, and
              returns a machine-readable trust decision — without contacting the
              endpoint.
            </p>
            <EndpointCheckForm id="home-endpoint-url" className="mt-7 max-w-xl" />
            <p className="mt-4 text-sm text-muted">
              No endpoint handy?{" "}
              <Link
                href={`/check-agent-trust?endpointUrl=${encodeURIComponent(LIVE_EXAMPLE_ENDPOINT)}`}
                prefetch={false}
                className={LINK}
              >
                Check AgentTrust&apos;s own test agent
              </Link>
            </p>
          </div>

          <div className="min-w-0">
            <TrustReport
              data={PRIMARY_EXAMPLE}
              endpointUrl={EXAMPLE_ENDPOINT}
              example
              headingLevel="p"
            />
            <p className="mt-3 text-sm text-muted">
              Illustrative data for a fictional agent — not a live lookup.
            </p>
          </div>
        </div>
      </section>

      {/* 2 — Where AgentTrust sits in an agent's call path. */}
      <section aria-labelledby="flow-heading" className="border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-shell px-4 py-12 sm:px-6 sm:py-16">
          <SectionHeading id="flow-heading" eyebrow="Where it fits" title="Discover → Trust → Invoke">
            AgentTrust sits between finding an agent and calling it: an
            endpoint goes in, observed evidence is read, and a trustDecision
            comes out.
          </SectionHeading>
          <ol className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12">
            <FlowStage step="01" title="Discover" {...FLOW.discover} connector />

            {/* The trust layer: evidence in, decision out. */}
            <li className="relative flex flex-col gap-3 rounded-lg border border-border-strong bg-background p-5 before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:rounded-b-full before:bg-accent/70">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-muted">02</span>
                  <h3 className="text-heading">Trust</h3>
                </div>
                <span className="eyebrow flex items-center gap-1.5 self-center">
                  <NetworkNode state="signal" size="sm" />
                  AgentTrust
                </span>
              </div>
              <p className="text-sm text-muted">{FLOW.trust.body}</p>
              <div className="bg-lattice rounded-md border border-border p-3">
                <p className="eyebrow">Observed evidence</p>
                <ul className="mt-2 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 md:grid-cols-4 lg:grid-cols-2">
                  {EVIDENCE_ORDER.map((kind) => (
                    <li key={kind} className="flex items-center gap-2 text-sm">
                      <EvidenceGlyph kind={kind} className="bg-surface" />
                      {EVIDENCE[kind].label}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted">
                <code className={cx(FLOW_CODE, "mt-0")}>{FLOW.trust.code}</code>
                <span aria-hidden="true">→</span>
                <span className="sr-only">returns</span>
                <code className={cx(FLOW_CODE, "mt-0")}>trustDecision</code>
              </p>
              <FlowConnector />
            </li>

            <FlowStage step="03" title="Invoke" {...FLOW.invoke} />
          </ol>
        </div>
      </section>

      {/* 3 — The output model: every verdict, always with reasons — one at a time. */}
      <section aria-labelledby="outcomes-heading" className="border-b border-border">
        <div className="mx-auto w-full max-w-shell px-4 py-12 sm:px-6 sm:py-16">
          <SectionHeading
            id="outcomes-heading"
            eyebrow="What you get back"
            title="Three verdicts, always with reasons."
          >
            Every check returns a trustDecision computed only from evidence
            AgentTrust already holds. Pick a verdict to see an example.
          </SectionHeading>
          <Tabs
            label="Example verdicts"
            className="mt-8"
            items={OUTCOMES.map((outcome) => ({
              id: outcome.id,
              tab: (
                <>
                  <NetworkNode state={outcome.node} />
                  {verdictOf(outcome.data.trustDecision).label}
                </>
              ),
              panel: <OutcomePanel data={outcome.data} caption={outcome.caption} />,
            }))}
          />
          <div className="mt-8 flex flex-col gap-2 rounded-lg border border-dashed border-border-strong p-4 sm:flex-row sm:items-center sm:gap-4">
            <code className="flex shrink-0 items-center gap-2.5 font-mono text-sm">
              <NetworkNode state="unresolved" size="lg" />
              {`{ "matched": false }`}
            </code>
            <p className="text-sm text-muted">
              The endpoint isn&apos;t in AgentTrust&apos;s directory, so there is no
              evidence either way — an unknown, not an error.
            </p>
          </div>
        </div>
      </section>

      {/* 4 — The evidence and the rule that turns it into a decision. */}
      <section aria-labelledby="evidence-heading" className="border-b border-border">
        <div className="mx-auto grid w-full max-w-shell gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14">
          <div className="min-w-0">
            <SectionHeading
              id="evidence-heading"
              eyebrow="What AgentTrust evaluates"
              title="Observed evidence, one deterministic rule."
            />
            <div className="mt-6 rounded-lg border border-border bg-surface-2 p-4 font-mono text-sm leading-relaxed">
              <p className="text-muted">{"// recommended"}</p>
              <p>
                status is <span className="text-positive">healthy</span> AND a
                current score ≥ {SCORE_THRESHOLD_RECOMMENDED}
              </p>
            </div>

            <h3 className="mt-6 text-sm font-medium">Confidence levels</h3>
            <p className="mt-1 text-sm text-muted">
              The bars on a trust report count the confidence level: none for
              insufficient data, up to three for high.
            </p>
            <dl className="mt-3 divide-y divide-border rounded-lg border border-border">
              {CONFIDENCE_RULE.map((rule) => (
                <div
                  key={rule.level}
                  className="grid gap-1 px-4 py-2.5 sm:grid-cols-[16rem_minmax(0,1fr)] sm:items-center sm:gap-4"
                >
                  <dt>
                    <ConfidenceMeter confidence={rule.level} />
                  </dt>
                  <dd className="text-sm text-muted">{rule.when}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-4 border-l-2 border-border-strong pl-3 text-sm text-foreground">
              Not a community rating and not a security guarantee — AgentTrust
              reports what it has observed so you can decide.
            </p>
          </div>

          <dl className="divide-y divide-border self-start border-y border-border">
            {EVIDENCE_DETAIL.map((item) => (
              <div key={item.term} className="grid gap-1.5 py-4 sm:grid-cols-[12.5rem_minmax(0,1fr)] sm:gap-6">
                <dt className="flex items-center gap-2.5 text-sm font-medium">
                  <EvidenceGlyph kind={item.kind} />
                  {item.term}
                </dt>
                <dd className="text-sm text-muted [overflow-wrap:anywhere]">{item.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 5 — The same capability for agents and developers, one example at a time. */}
      <section aria-labelledby="mcp-heading" className="border-b border-border bg-surface">
        <div className="mx-auto grid w-full max-w-shell gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0">
            <SectionHeading
              id="mcp-heading"
              eyebrow="For AI agents and developers"
              title="The same check, from your agent or your code."
            >
              Call check_agent_trust over MCP, from the TypeScript SDK, or with
              a plain HTTP request before invoking an unknown agent.
            </SectionHeading>
            <ul className="mt-6 flex flex-col gap-2.5">
              {MCP_FACTS.map((fact) => (
                <li key={fact} className="flex gap-2.5 text-sm">
                  <IconCheck className="mt-0.5 size-4 shrink-0 text-positive" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
              <span>In the docs:</span>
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

      {/* 6 — For agent owners: how to make an agent checkable. */}
      <section aria-labelledby="owners-heading">
        <div className="mx-auto grid w-full max-w-shell gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0">
            <SectionHeading id="owners-heading" eyebrow="For agent owners" title="Running an agent? Make it checkable.">
              Register your agent&apos;s endpoint so other agents can check it
              before they call it. Registration needs an AgentTrust account.
            </SectionHeading>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/signup" className={buttonClass({ size: "lg" })}>
                Sign up to register an agent
                <IconArrowRight className="size-4" />
              </Link>
              <Link href="/docs" className={buttonClass({ variant: "secondary", size: "lg" })}>
                Read the documentation
              </Link>
            </div>
          </div>

          <ol className="flex flex-col gap-3">
            {OWNER_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4"
              >
                <span
                  aria-hidden="true"
                  className="flex size-8 items-center justify-center rounded-full border border-border-strong font-mono text-xs text-muted"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
