import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GLOBAL_RETENTION_MS } from "@/lib/api/anonymous-rate-limit";
import { CALLER_KEY_PERIOD_DAYS, TELEMETRY_RETENTION_DAYS } from "@/lib/telemetry/trust-check-events";
import { OBSERVATION_RETENTION_DAYS } from "@/lib/coverage/observation";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { PILOT_APPLICATION_RETENTION_DAYS } from "@/lib/pilot/application";
import { FUNNEL_RETENTION_DAYS } from "@/lib/pilot/funnel";

export const metadata: Metadata = {
  title: "Privacy Policy — AgentTrust",
  description:
    "What data AgentTrust's website, REST API and MCP servers process, why, how long it is kept, and how to contact us.",
  alternates: { canonical: "/privacy" },
};

const EFFECTIVE_DATE = "18 December 2026";
const GLOBAL_RETENTION_DAYS = GLOBAL_RETENTION_MS / (24 * 60 * 60 * 1000);

const PROSE =
  "flex flex-col gap-3 text-sm leading-relaxed text-muted [&_strong]:text-foreground " +
  "[&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-foreground " +
  "[&_a]:text-accent [&_a]:underline-offset-4 [&_a:hover]:underline [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20 border-t border-border pt-8">
      <h2 id={`${id}-heading`} className="text-heading">
        {title}
      </h2>
      <div className={`mt-4 ${PROSE}`}>{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header>
        <p className="eyebrow">Legal</p>
        <h1 className="mt-2 text-title text-balance sm:text-[1.875rem] sm:leading-tight">Privacy Policy</h1>
        <div className={`mt-3 ${PROSE}`}>
          <p>Effective {EFFECTIVE_DATE}.</p>
          <p>
            AgentTrust is run by Gwangmyeong Lee, based in South Korea, who is responsible for the personal data
            described here.
          </p>
          <p>
            AgentTrust (&ldquo;we&rdquo;) operates <code>getagenttrust.com</code>: the website, the REST API
            under <code>/api/v1</code>, and the MCP servers at <code>/api/mcp</code> and{" "}
            <code>/api/mcp/public</code>. This policy describes what data those services process, why, and for
            how long. Questions go to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
        </div>
      </header>

      <Section id="trust-checks" title="Trust checks">
        <p>
          A trust check (the <code>check_agent_trust</code> MCP tool, or the{" "}
          <a href="/check-agent-trust">check page</a>) takes one input: the endpoint URL to look up. We compare
          it with agents already stored in AgentTrust and return what we have observed. We never contact that
          URL during a check.
        </p>
        <p>To understand how the service is used, we record a usage event for each completed check:</p>
        <ul>
          <li>when it happened, whether it came over MCP or the web page, and whether the URL matched a known agent;</li>
          <li>for a match: which agent, and the trust decision we returned;</li>
          <li>
            for no match: the URL&apos;s hostname (only when it is a public domain name) and a keyed hash of the
            URL with its query string and fragment removed;
          </li>
          <li>the first product token of the client&apos;s User-Agent header (for example <code>node</code>);</li>
          <li>
            a caller identifier: a keyed hash of the caller&apos;s IP address that changes every{" "}
            {CALLER_KEY_PERIOD_DAYS} days, so callers can be counted but not followed across periods.
          </li>
        </ul>
        <p>
          We do not store the raw IP address, the full URL, query strings, request bodies, or any other header.
          Usage events are deleted after {TELEMETRY_RETENTION_DAYS} days.
        </p>
        <p>
          When a check finds no match, we may also keep that same hostname and keyed hash in a lookup queue.
          Once a day we compare it with the URLs servers publish in the official MCP Registry: if a registry
          server publishes that exact URL, we list and monitor that server like any other registry server (see
          below). We never store the URL you sent, and an endpoint that isn&apos;t in the registry is not
          monitored. Queue entries nobody has asked about for {OBSERVATION_RETENTION_DAYS} days are deleted.
        </p>
      </Section>

      <Section id="rate-limiting" title="Rate limiting">
        <p>
          Anonymous trust checks, the pilot request form and the pilot page counter are rate-limited per IP
          address. To do that we store, for each one-minute
          window, a request count keyed by a hash of the IP address made with a secret key that changes every
          day. These records are only needed during their own minute and are deleted once they are more than a
          day old; deletion runs in the background, so one can occasionally remain somewhat longer. A separate
          service-wide count per minute, which contains no personal data, is kept for {GLOBAL_RETENTION_DAYS}{" "}
          days.
        </p>
      </Section>

      <Section id="pilot" title="Trust Profile pilot">
        <p>
          If you request a spot in the Trust Profile pilot on the <a href="/pilot/apply">pilot request form</a>,
          we store what you enter: company name, product website and work email, and, if you give them, your
          name, role, product category, how often buyers ask you security questions, and a short note. We also
          store which pilot options interest you, and your consent to be emailed about the pilot with the time
          you gave it.
        </p>
        <p>
          We use this only to reply to you about the pilot and to decide which products fit it. It is stored in
          our database at Supabase, is not readable through our public APIs, and is seen only by the people who
          run AgentTrust. We don&apos;t use it for advertising and don&apos;t share it with anyone else. A
          repeat request from the same email for the same website replaces the earlier one. We keep a record
          of how our conversation with you is going (for example, whether we have replied) and internal notes
          about it, which are deleted with your request. Requests are
          deleted {PILOT_APPLICATION_RETENTION_DAYS} days after the last time you sent one, or sooner if you
          ask. When you ask, we delete your request together with that record and those notes.
        </p>
        <p>
          We also count visits to the homepage and the pilot pages, and how many visitors start or submit the
          pilot request form. These are daily totals only: no cookie, account, IP address or other detail about
          you is attached to them. Totals are deleted after {FUNNEL_RETENTION_DAYS} days.
        </p>
      </Section>

      <Section id="accounts" title="Accounts and API keys">
        <ul>
          <li>
            Signing up requires an email address and a password. Sign-in is handled by our authentication
            provider, Supabase, and a session cookie keeps you signed in. We use no advertising or analytics
            cookies.
          </li>
          <li>
            API keys are shown once when created and stored only as a keyed hash. We count requests per key to
            enforce rate limits.
          </li>
          <li>We keep a log of account actions, such as creating keys or registering agents, for security.</li>
        </ul>
      </Section>

      <Section id="agents" title="Agents and monitoring">
        <ul>
          <li>
            When you register an agent we store what you provide: its name, description, endpoint URL, version
            and capabilities, and, if you supply one, the credential needed to call its endpoint. Credentials are
            encrypted (AES-256-GCM) and used only to send health checks.
          </li>
          <li>
            A public agent&apos;s profile (never its credential) is shown on the website and returned by the API
            and MCP tools, together with its health history, reliability score and trust decision.
          </li>
          <li>
            We send health-check requests to monitored agents&apos; endpoints, and ownership verification fetches
            a verification file from the endpoint&apos;s site.
          </li>
          <li>
            We also list MCP servers published in the official MCP Registry, using their public registry
            metadata, and monitor their public endpoints the same way.
          </li>
        </ul>
      </Section>

      <Section id="mcp" title="MCP clients and AI assistants">
        <p>
          Our MCP tools receive only the arguments a client sends with each call, such as an endpoint URL or
          an agent slug. We do not receive, request or store conversation content, chat history, memory or
          files from AI assistants that use our tools.
        </p>
      </Section>

      <Section id="sharing" title="Service providers, sharing and where data is processed">
        <p>
          We use Vercel to host the service and Supabase for our database and authentication. Both are service
          providers that process data only on our behalf; we decide what is collected and why. Vercel keeps its
          own short-lived request logs, which include IP addresses. We do not sell personal data or share it for
          advertising.
        </p>
        <p>
          Our database, including accounts and pilot requests, is stored in Supabase&apos;s Singapore region,
          and our server code runs in Vercel&apos;s Singapore region. We reply to email from a Gmail account, so
          email you exchange with us is also stored by Google. We are based in South Korea, so your data may be
          processed outside the country where you live.
        </p>
      </Section>

      <Section id="choices" title="Your choices">
        <p>
          You can ask us to access, correct or delete the data associated with your account, your registered
          agents or your pilot request by emailing <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Before
          acting on a request, we confirm that it comes from the email address on file. Usage events and
          rate-limit records contain no account identifier and are deleted automatically on the schedules above.
        </p>
      </Section>

      <Section id="contact" title="Contact, support and security">
        <p>
          For privacy questions, product support, or to report a security issue, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. If this policy changes, we will update this
          page and its effective date.
        </p>
      </Section>
    </div>
  );
}
