import {
  pgSchema,
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  date,
  boolean,
  integer,
  numeric,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Reference-only stand-in for Supabase's `auth.users` table, so `profiles`
 * can declare a real foreign key to it. `drizzle.config.ts` restricts
 * migrations to the `public` schema, so drizzle-kit never tries to create or
 * alter this table — it only uses it to resolve the FK on `profiles`.
 */
const authUsers = pgSchema("auth").table("users", {
  id: uuid("id").primaryKey(),
});

export const agentVisibility = pgEnum("agent_visibility", [
  "public",
  "unlisted",
]);
export const agentLifecycle = pgEnum("agent_lifecycle", [
  "draft",
  "pending_verification",
  "active",
  "deactivated",
]);
export const agentStatus = pgEnum("agent_status", [
  "unknown",
  "healthy",
  "degraded",
  "down",
]);
// How a caller authenticates to the agent's own endpoint — not how the
// agent authenticates to AgentTrust. Registration-time metadata only; no
// credentials are collected or stored here.
export const agentAuthType = pgEnum("agent_auth_type", [
  "none",
  "api_key",
  "bearer",
  "oauth2",
  "custom",
]);
// How an agent row came to exist. "owner_registered" (the only kind until
// now) always has a real owner_id. "externally_observed" is a row AgentTrust
// itself discovered from a public registry, on nobody's behalf — it always
// has owner_id NULL (enforced by the agents_source_owner_consistency check
// below, not just by convention) and can never be claimed/verified through
// the existing owner-scoped verification actions, which require a session's
// ownerId to match a non-null row.
export const agentSource = pgEnum("agent_source", [
  "owner_registered",
  "externally_observed",
]);
// The technical category a single health check outcome falls into — distinct
// from `success` (a plain boolean) so the dashboard and the status-derivation
// logic can tell *why* a check failed, not just that it did.
export const healthCheckStatus = pgEnum("health_check_status", [
  "success",
  "http_error",
  "timeout",
  "dns_error",
  "tls_error",
  "connection_error",
  "ssrf_blocked",
  "unknown_error",
]);

export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agents = pgTable(
  "agents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // NULL only for source = "externally_observed" — see agentSource above
    // and the agents_source_owner_consistency check below.
    ownerId: uuid("owner_id").references(() => profiles.id, {
      onDelete: "cascade",
    }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    capabilityTags: text("capability_tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    version: text("version"),
    endpointUrl: text("endpoint_url").notNull(),
    // `normalizeEndpointUrlForLookup(endpointUrl)`, stored so the public
    // endpoint-URL lookup can be one indexed equality match instead of
    // normalizing every agent's URL in application code. Always written by
    // application code on every path that writes `endpointUrl` (the
    // normalization is WHATWG URL parsing, which SQL can't reproduce, so
    // this can't be a generated column). NULL means "can't be matched" —
    // either unparseable/over-long (exactly what the function returns null
    // for) or a row the backfill hasn't reached yet; NULL never matches a
    // lookup. Not unique: several agents may share an endpoint.
    endpointUrlNormalized: text("endpoint_url_normalized"),
    authType: agentAuthType("auth_type").notNull().default("none"),
    // AES-256-GCM ciphertext (iv + authTag + ciphertext, all base64-encoded
    // and concatenated — see src/lib/security/agent-credentials.ts) of the
    // bearer token or API key value used to authenticate to this agent's own
    // endpoint during monitoring. Never the plaintext. Null when authType is
    // "none" (or unset). Must never appear in any public-facing
    // serialization — see toPublicAgentJson / buildAgentCard.
    authCredentialCiphertext: text("auth_credential_ciphertext"),
    // Header name used to send the credential when authType is "api_key",
    // e.g. "X-API-Key" (the default). Not sensitive on its own — safe to
    // read back, just not the credential value.
    authHeaderName: text("auth_header_name"),
    // Domain/endpoint-ownership verification (see src/lib/verification/ownership.ts).
    // Unlike authCredentialCiphertext this is NOT an encrypted secret — it's
    // a random challenge value the owner is meant to *publish* at their own
    // well-known URL, so storing it in plaintext is correct, not a shortcut.
    // It must still never appear in public-facing serialization (the point
    // is that AgentTrust vouches for the *result* of the check, not that the
    // token itself is secret) — see toPublicAgentJson.
    ownershipVerificationToken: text("ownership_verification_token"),
    // Null until a check has actually succeeded. This (not lifecycleStatus)
    // is the public trust signal: an agent can be "active" (monitored) long
    // before anyone has proven they control its endpoint.
    ownershipVerifiedAt: timestamp("ownership_verified_at", {
      withTimezone: true,
    }),
    // Server-side throttle for the "Check now" action — set on every
    // attempt (successful or not), so a slow/failing endpoint can't be used
    // to bypass the cooldown by triggering repeated outbound fetches. See
    // OWNERSHIP_CHECK_COOLDOWN_SECONDS in src/lib/verification/ownership.ts.
    ownershipLastCheckedAt: timestamp("ownership_last_checked_at", {
      withTimezone: true,
    }),
    healthCheckUrl: text("health_check_url"),
    mcpServerUrl: text("mcp_server_url"),
    repoUrl: text("repo_url"),
    contactEmail: text("contact_email"),
    // Structured, machine-readable capabilities beyond what has its own
    // column — see src/lib/validation/agent-card.ts for the schema and
    // `buildAgentCard` for how this merges with the columns above into the
    // full served document. Left untyped here (not `.$type<AgentCardInput>()`)
    // deliberately: the real safety boundary is the zod parse every reader
    // and writer already goes through, not a static column type — and
    // keeping the JS-side `.default({})` byte-identical to the value
    // already baked into the applied migration avoids drizzle-kit ever
    // seeing (nonexistent) drift to "fix" with a new migration.
    agentCard: jsonb("agent_card").notNull().default({}),
    agentCardSchemaVersion: text("agent_card_schema_version")
      .notNull()
      .default("1.0"),
    visibility: agentVisibility("visibility").notNull().default("public"),
    lifecycleStatus: agentLifecycle("lifecycle_status")
      .notNull()
      .default("draft"),
    monitoringMode: text("monitoring_mode").notNull().default("pull"),
    checkIntervalSeconds: integer("check_interval_seconds")
      .notNull()
      .default(300),
    // Cached/derived by the (future) monitoring cron — not written by users.
    currentStatus: agentStatus("current_status").notNull().default("unknown"),
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    source: agentSource("source").notNull().default("owner_registered"),
    // The public registry's own id for this agent (e.g. the A2A Registry's
    // "id" field) — an idempotency key so re-running an importer can never
    // insert a second row for the same external listing. NULL for
    // owner-registered agents.
    externalRegistryId: text("external_registry_id"),
    // When AgentTrust's own importer first discovered this agent. NULL for
    // owner-registered agents (they have createdAt for that already).
    discoveredAt: timestamp("discovered_at", { withTimezone: true }),
  },
  (table) => [
    index("agents_owner_idx").on(table.ownerId),
    index("agents_visibility_status_idx").on(
      table.visibility,
      table.lifecycleStatus,
    ),
    // Deliberately non-unique and not partial: the public lookup filters
    // visibility/lifecycle on top of it, and duplicate endpoints are legal.
    index("agents_endpoint_url_normalized_idx").on(table.endpointUrlNormalized),
    uniqueIndex("agents_external_registry_id_idx")
      .on(table.externalRegistryId)
      .where(sql`${table.externalRegistryId} is not null`),
    check(
      "monitoring_mode_valid",
      sql`${table.monitoringMode} in ('pull','push')`,
    ),
    check("check_interval_floor", sql`${table.checkIntervalSeconds} >= 60`),
    check("endpoint_is_https", sql`${table.endpointUrl} ~ '^https://'`),
    // A hard DB-level guarantee (not just an app-level convention) that an
    // externally-observed agent can never carry a real owner, and that an
    // owner-registered agent always does — see agentSource above.
    check(
      "agents_source_owner_consistency",
      sql`(${table.source} = 'owner_registered' and ${table.ownerId} is not null) or (${table.source} = 'externally_observed' and ${table.ownerId} is null)`,
    ),
    check(
      "agents_external_source_has_registry_id",
      sql`${table.source} = 'owner_registered' or ${table.externalRegistryId} is not null`,
    ),
  ],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id").references(() => agents.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    // Shown in the UI for identification, e.g. "at_live_8f2c…".
    keyPrefix: text("key_prefix").notNull(),
    // HMAC-SHA256(raw key, server pepper) — the raw key is never stored.
    keyHash: text("key_hash").notNull().unique(),
    scopes: text("scopes")
      .array()
      .notNull()
      .default(sql`'{read}'::text[]`),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("api_keys_owner_idx").on(table.ownerId)],
);

export const healthChecks = pgTable(
  "health_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    checkedAt: timestamp("checked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // "check type": how the signal reached AgentTrust — pull (we probed the
    // agent) vs. push (the agent reported in). Phase 3 only ever writes 'pull'.
    method: text("method").notNull(),
    status: healthCheckStatus("status").notNull(),
    success: boolean("success").notNull(),
    latencyMs: integer("latency_ms"),
    statusCode: integer("status_code"),
    // Machine-readable cause, e.g. "ETIMEDOUT", "ENOTFOUND", "HTTP_5XX",
    // "SSRF_BLOCKED" — for filtering/debugging, distinct from the
    // human-readable (and pre-sanitized) errorMessage below.
    errorCode: text("error_code"),
    // Only ever set to a message that's already been through
    // sanitizeErrorMessage() — never a raw exception string, which could
    // contain internal hostnames, ports, or stack detail.
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("health_checks_agent_time_idx").on(
      table.agentId,
      table.checkedAt.desc(),
    ),
    index("health_checks_checked_at_idx").on(table.checkedAt),
    check("health_check_method_valid", sql`${table.method} in ('pull','push')`),
  ],
);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    severity: text("severity").notNull(),
    triggerCheckId: uuid("trigger_check_id").references(() => healthChecks.id),
    summary: text("summary"),
  },
  (table) => [
    index("incidents_agent_idx").on(table.agentId),
    check(
      "incident_severity_valid",
      sql`${table.severity} in ('degraded','down')`,
    ),
  ],
);

export const reliabilityScores = pgTable(
  "reliability_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    computedAt: timestamp("computed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    score: numeric("score", { precision: 5, scale: 2 }).notNull(),
    uptimeSubscore: numeric("uptime_subscore", {
      precision: 5,
      scale: 2,
    }).notNull(),
    latencySubscore: numeric("latency_subscore", {
      precision: 5,
      scale: 2,
    }).notNull(),
    consistencySubscore: numeric("consistency_subscore", {
      precision: 5,
      scale: 2,
    }).notNull(),
    incidentSubscore: numeric("incident_subscore", {
      precision: 5,
      scale: 2,
    }).notNull(),
    formulaVersion: text("formula_version").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    windowEnd: timestamp("window_end", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("scores_agent_time_idx").on(table.agentId, table.computedAt.desc()),
  ],
);

export const usageCounters = pgTable(
  "usage_counters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    apiKeyId: uuid("api_key_id")
      .notNull()
      .references(() => apiKeys.id, { onDelete: "cascade" }),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    requestCount: integer("request_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("usage_counters_key_window_idx").on(
      table.apiKeyId,
      table.windowStart,
    ),
  ],
);

// Anonymous per-caller rate limiting for unauthenticated MCP tools (e.g.
// check_agent_trust) — deliberately NOT the same table as usageCounters,
// which is hard-tied to a real api_key row and cannot represent "no key at
// all". No FK to anything: an anonymous caller has no account to reference.
// ipHash is a SHA-256 hash of the caller's IP (see src/lib/api/anonymous-rate-limit.ts)
// — the raw IP is never stored. The sentinel value GLOBAL_RATE_LIMIT_KEY
// (see that same file) reuses this table for the aggregate safety cap
// across all anonymous callers, rather than adding a second table.
export const anonymousRateLimits = pgTable(
  "anonymous_rate_limits",
  {
    ipHash: text("ip_hash").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    requestCount: integer("request_count").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.ipHash, table.windowStart] }),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => profiles.id),
    agentId: uuid("agent_id").references(() => agents.id),
    action: text("action").notNull(),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_log_agent_idx").on(table.agentId, table.createdAt.desc()),
  ],
);

// One completed `check_agent_trust` lookup (MCP tool or the web check page),
// recorded after the response is sent — see
// src/lib/telemetry/trust-check-events.ts. Privacy by construction: never a
// raw IP, full endpoint URL, query string, fragment, request body, header
// value or credential. A matched check keeps only the agent it resolved to;
// an unmatched one keeps only a sanitized public hostname and a keyed hash of
// the URL without query/fragment. `caller_key` is a keyed hash of the caller's
// IP that rotates every 30 days. Rows are kept for 90 days. Server-written
// only: RLS is enabled with no policies (see the migration).
export const trustCheckEvents = pgTable(
  "trust_check_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    surface: text("surface").notNull(),
    outcome: text("outcome").notNull(),
    agentId: uuid("agent_id").references(() => agents.id, { onDelete: "set null" }),
    recommended: boolean("recommended"),
    confidence: text("confidence"),
    endpointHost: text("endpoint_host"),
    endpointKey: text("endpoint_key"),
    callerKey: text("caller_key"),
    clientFamily: text("client_family"),
  },
  (table) => [
    index("trust_check_events_occurred_at_idx").on(table.occurredAt),
    index("trust_check_events_unmatched_endpoint_idx")
      .on(table.endpointKey)
      .where(sql`${table.outcome} = 'not_matched'`),
    check("trust_check_events_surface_valid", sql`${table.surface} in ('mcp', 'web')`),
    check(
      "trust_check_events_outcome_valid",
      sql`${table.outcome} in ('matched', 'not_matched')`,
    ),
    check(
      "trust_check_events_endpoint_host_length",
      sql`char_length(${table.endpointHost}) <= 253`,
    ),
    check(
      "trust_check_events_client_family_length",
      sql`char_length(${table.clientFamily}) <= 64`,
    ),
  ],
);

// Demand for an endpoint `check_agent_trust` didn't know — see
// src/lib/coverage/observation.ts. Holds the same privacy-safe pair as an
// unmatched trust_check_events row: a sanitized public hostname and the
// keyed hash of the URL without query/fragment — never the URL itself. The
// daily discovery run matches that hash against the public URLs servers
// publish in the official MCP Registry; only a registry server ever becomes
// an observed agent. Server-written only: RLS is enabled with no policies.
export const observationRequests = pgTable(
  "observation_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    endpointKey: text("endpoint_key").notNull().unique(),
    endpointHost: text("endpoint_host").notNull(),
    // pending: waiting for a registry lookup. observing: a registry server
    // publishes this URL and is now an observed agent. not_in_registry: no
    // registry server publishes it, so it isn't observed.
    status: text("status").notNull().default("pending"),
    agentId: uuid("agent_id").references(() => agents.id, { onDelete: "set null" }),
    requestCount: integer("request_count").notNull().default(1),
    lookupAttempts: integer("lookup_attempts").notNull().default(0),
    firstRequestedAt: timestamp("first_requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastRequestedAt: timestamp("last_requested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("observation_requests_status_first_requested_idx").on(
      table.status,
      table.firstRequestedAt,
    ),
    check(
      "observation_requests_status_valid",
      sql`${table.status} in ('pending', 'observing', 'not_in_registry')`,
    ),
    check(
      "observation_requests_endpoint_host_length",
      sql`char_length(${table.endpointHost}) <= 253`,
    ),
  ],
);

/**
 * Requests for a spot in the Trust Profile pilot, from /pilot/apply.
 * Server-written only (RLS on, no policies, no anon/authenticated
 * privileges — see drizzle/migrations/0013_*). One row per work email and
 * website: a repeat request updates the row and bumps `submission_count`.
 * Deleted 365 days after the last request (see src/lib/pilot/application.ts).
 *
 * The allowed values below must match src/lib/pilot/application.ts.
 */
export const pilotApplications = pgTable(
  "pilot_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyName: text("company_name").notNull(),
    websiteUrl: text("website_url").notNull(),
    websiteHost: text("website_host").notNull(),
    workEmail: text("work_email").notNull(),
    emailNormalized: text("email_normalized").notNull(),
    contactName: text("contact_name"),
    contactRole: text("contact_role"),
    productCategory: text("product_category"),
    painFrequency: text("pain_frequency"),
    painNote: text("pain_note"),
    interestPilotProfile: boolean("interest_pilot_profile").notNull().default(false),
    interestBadge: boolean("interest_badge").notNull().default(false),
    interestPricing: boolean("interest_pricing").notNull().default(false),
    consentToContact: boolean("consent_to_contact").notNull(),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull(),
    submissionCount: integer("submission_count").notNull().default(1),
    firstSubmittedAt: timestamp("first_submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSubmittedAt: timestamp("last_submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("pilot_applications_email_host_idx").on(
      table.emailNormalized,
      table.websiteHost,
    ),
    index("pilot_applications_last_submitted_idx").on(table.lastSubmittedAt),
    check("pilot_applications_consent_given", sql`${table.consentToContact} = true`),
    check(
      "pilot_applications_some_interest",
      sql`${table.interestPilotProfile} or ${table.interestBadge} or ${table.interestPricing}`,
    ),
    check(
      "pilot_applications_product_category_valid",
      sql`${table.productCategory} is null or ${table.productCategory} in ('ai_assistant', 'meeting_notes', 'customer_support', 'sales_marketing', 'developer_tools', 'data_analytics', 'other')`,
    ),
    check(
      "pilot_applications_pain_frequency_valid",
      sql`${table.painFrequency} is null or ${table.painFrequency} in ('every_deal', 'most_deals', 'some_deals', 'rarely', 'not_sure')`,
    ),
    check(
      "pilot_applications_lengths",
      sql`char_length(${table.companyName}) between 2 and 100
        and char_length(${table.websiteUrl}) <= 2048
        and char_length(${table.websiteHost}) <= 253
        and char_length(${table.workEmail}) <= 254
        and char_length(${table.emailNormalized}) <= 254
        and coalesce(char_length(${table.contactName}), 0) <= 80
        and coalesce(char_length(${table.contactRole}), 0) <= 80
        and coalesce(char_length(${table.painNote}), 0) <= 280`,
    ),
    check("pilot_applications_submission_count_positive", sql`${table.submissionCount} >= 1`),
  ],
);

/**
 * Daily totals for the pilot funnel: page views, form starts and form
 * submits. Aggregate counts only — no cookie, account, IP or request detail
 * is stored. Server-written only (see drizzle/migrations/0013_*).
 *
 * The allowed events must match src/lib/pilot/funnel.ts.
 */
export const pilotFunnelDaily = pgTable(
  "pilot_funnel_daily",
  {
    day: date("day").notNull(),
    event: text("event").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.event] }),
    check(
      "pilot_funnel_daily_event_valid",
      sql`${table.event} in ('view_home', 'view_pilot', 'view_sample', 'form_start', 'form_submit')`,
    ),
    check("pilot_funnel_daily_count_nonnegative", sql`${table.count} >= 0`),
  ],
);

/**
 * Who may use /admin, and as what. Server-only (RLS on, no policies, no
 * anon/authenticated privileges — see drizzle/migrations/0014_*): there is
 * no code path that grants a role, and signing up never creates a row. The
 * first admin is added by hand with SQL (docs/admin-bootstrap.md). A role is
 * withdrawn by setting `revoked_at`, which takes effect on the next request.
 *
 * The roles must match ADMIN_ROLES in src/lib/admin/roles.ts.
 */
export const adminMembers = pgTable(
  "admin_members",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    // Null when granted by hand (the SQL bootstrap), otherwise the admin who granted it.
    grantedBy: uuid("granted_by"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by"),
  },
  (table) => [check("admin_members_role_valid", sql`${table.role} in ('admin', 'reviewer', 'viewer')`)],
);

/**
 * Every admin action, append-only: a trigger rejects UPDATE, DELETE and
 * TRUNCATE for every role (drizzle/migrations/0014_*). No personal data from
 * pilot requests is written here — only which fields changed. `actor_id` has
 * no foreign key, so the log outlives the account. `ip_hash` is the
 * daily-rotating keyed hash used for rate limiting, never a raw address.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    actorId: uuid("actor_id").notNull(),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    details: jsonb("details").notNull().default({}),
    ipHash: text("ip_hash"),
  },
  (table) => [
    index("admin_audit_log_occurred_at_idx").on(table.occurredAt.desc()),
    check("admin_audit_log_actor_role_valid", sql`${table.actorRole} in ('admin', 'reviewer', 'viewer')`),
    check("admin_audit_log_action_length", sql`char_length(${table.action}) between 1 and 64`),
  ],
);

/**
 * How a pilot request is being handled — kept apart from what the vendor
 * submitted (pilot_applications). One row per request, created on the first
 * admin change, deleted with the request. Server-only (drizzle/migrations/0015_*).
 *
 * Commercial signals are separate timestamps, never one "stage": a verbal
 * yes is not a written commitment, and neither is a payment. The contact
 * statuses must match CONTACT_STATUSES in src/lib/admin/review.ts.
 */
export const pilotApplicationReviews = pgTable(
  "pilot_application_reviews",
  {
    applicationId: uuid("application_id")
      .primaryKey()
      .references(() => pilotApplications.id, { onDelete: "cascade" }),
    contactStatus: text("contact_status").notNull().default("not_contacted"),
    notes: text("notes"),
    profilePublishConsentAt: timestamp("profile_publish_consent_at", { withTimezone: true }),
    verbalWillingnessToPayAt: timestamp("verbal_willingness_to_pay_at", { withTimezone: true }),
    writtenCommitmentAt: timestamp("written_commitment_at", { withTimezone: true }),
    paymentReceivedAt: timestamp("payment_received_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid("updated_by").notNull(),
  },
  (table) => [
    check(
      "pilot_application_reviews_contact_status_valid",
      sql`${table.contactStatus} in ('not_contacted', 'contacted', 'replied', 'call_held', 'declined')`,
    ),
    check("pilot_application_reviews_notes_length", sql`coalesce(char_length(${table.notes}), 0) <= 4000`),
  ],
);
