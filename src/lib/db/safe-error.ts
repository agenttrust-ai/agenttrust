/**
 * Database errors carry the values that were being written. Drizzle's
 * `DrizzleQueryError` puts every query parameter into its message
 * ("Failed query: … params: …") and keeps them on `.params`, and the driver
 * error underneath can carry a `detail` such as `Key (email)=(…)` or
 * `Failing row contains (…)`. Logging such an error, or rethrowing its
 * message, copies applicant emails, notes and other personal data into the
 * production logs.
 *
 * This module turns any database error into a summary built only from safe
 * fields: the SQLSTATE code, severity, schema/table/column/constraint names,
 * the statement kind and target table, and the server's primary message with
 * any quoted input value and anything that looks like an email removed. It
 * never reads `params`, `detail`, `hint`, `where`, the query text beyond its
 * first table name, or the driver's internal query.
 */

export type DbErrorSummary = {
  /** Error class names from the outermost error to the driver error, e.g. "DrizzleQueryError<PostgresError". */
  kind: string;
  /** SQLSTATE (e.g. "23505") or a Node/driver error code (e.g. "ECONNREFUSED"). */
  code?: string;
  severity?: string;
  schema?: string;
  table?: string;
  column?: string;
  constraint?: string;
  /** Statement kind and first target table, e.g. "insert pilot_applications". */
  operation?: string;
  /** The server's primary message with input values and email-like text removed. */
  message?: string;
};

const MAX_CAUSE_DEPTH = 5;
const IDENTIFIER = /^[A-Za-z0-9_$.-]{1,128}$/;
const ERROR_CODE = /^[A-Za-z0-9_]{2,40}$/;
const EMAIL_LIKE = /[^\s"'(),;:<>]+@[^\s"'(),;:<>]+/g;
// Postgres appends the offending input as `: "value"` (invalid input syntax,
// invalid enum value, out-of-range values, …). Identifiers it quotes elsewhere
// in a message are names, not data.
const QUOTED_INPUT_VALUE = /:\s*"(?:[^"\\]|\\.)*"/g;
const MAX_MESSAGE_LENGTH = 200;

type Fields = Record<string, unknown>;

function asFields(value: unknown): Fields | null {
  return typeof value === "object" && value !== null ? (value as Fields) : null;
}

function pick(fields: Fields, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = fields[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return undefined;
}

function identifier(value: string | undefined): string | undefined {
  return value && IDENTIFIER.test(value) ? value : undefined;
}

function errorName(fields: Fields): string {
  const name = typeof fields.name === "string" ? fields.name : undefined;
  const ctor = (fields as { constructor?: { name?: unknown } }).constructor?.name;
  const chosen = name && name !== "Error" ? name : typeof ctor === "string" && ctor !== "Object" ? ctor : name;
  return chosen && IDENTIFIER.test(chosen) ? chosen : "Error";
}

/** A driver error from Postgres itself: it has a SQLSTATE and a severity. */
function isServerError(fields: Fields): boolean {
  const code = fields.code;
  const severity = fields.severity ?? fields.severity_local;
  return typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) && typeof severity === "string";
}

function isDrizzleQueryError(fields: Fields): boolean {
  return fields.name === "DrizzleQueryError" || (typeof fields.query === "string" && "params" in fields);
}

function chain(error: unknown): Fields[] {
  const out: Fields[] = [];
  let current: unknown = error;
  while (out.length < MAX_CAUSE_DEPTH) {
    const fields = asFields(current);
    if (!fields || out.includes(fields)) break;
    out.push(fields);
    current = fields.cause;
  }
  return out;
}

/** True when the error, or anything in its cause chain, came from a database query or the database driver. */
export function isDatabaseError(error: unknown): boolean {
  if (error instanceof DatabaseOperationError) return true;
  return chain(error).some((fields) => isDrizzleQueryError(fields) || isServerError(fields));
}

export function sanitizeDbMessage(message: string): string {
  const cleaned = message
    .replace(QUOTED_INPUT_VALUE, ': "[redacted]"')
    .replace(EMAIL_LIKE, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > MAX_MESSAGE_LENGTH ? `${cleaned.slice(0, MAX_MESSAGE_LENGTH)}…` : cleaned;
}

function operationOf(query: string): string | undefined {
  const verb = /^\s*(select|insert|update|delete|with)\b/i.exec(query)?.[1]?.toLowerCase();
  if (!verb) return undefined;
  const table = /\b(?:into|update|from)\s+"([A-Za-z0-9_]+)"(?:\."([A-Za-z0-9_]+)")?/i.exec(query);
  const name = table ? (table[2] ?? table[1]) : undefined;
  return name ? `${verb} ${name}` : verb;
}

export function summarizeDbError(error: unknown): DbErrorSummary {
  if (error instanceof DatabaseOperationError) return error.summary;
  const links = chain(error);
  const summary: DbErrorSummary = { kind: links.map(errorName).join("<") || "Error" };
  const server = links.find(isServerError);
  const drizzle = links.find(isDrizzleQueryError);

  const source = server ?? links.find((fields) => typeof fields.code === "string") ?? null;
  if (source) {
    const code = pick(source, "code");
    if (code && ERROR_CODE.test(code)) summary.code = code;
  }
  if (server) {
    const severity = pick(server, "severity", "severity_local");
    if (severity && IDENTIFIER.test(severity)) summary.severity = severity;
    summary.schema = identifier(pick(server, "schema_name", "schema"));
    summary.table = identifier(pick(server, "table_name", "table"));
    summary.column = identifier(pick(server, "column_name", "column"));
    summary.constraint = identifier(pick(server, "constraint_name", "constraint"));
  }
  if (drizzle && typeof drizzle.query === "string") summary.operation = operationOf(drizzle.query);

  // Only a driver/server message: Drizzle's own message embeds every parameter.
  const messageSource = server ?? links.filter((fields) => !isDrizzleQueryError(fields)).at(-1);
  const rawMessage = messageSource ? pick(messageSource, "message") : undefined;
  if (rawMessage) summary.message = sanitizeDbMessage(rawMessage);

  for (const key of Object.keys(summary) as (keyof DbErrorSummary)[]) {
    if (summary[key] === undefined) delete summary[key];
  }
  return summary;
}

export function formatDbErrorSummary(summary: DbErrorSummary): string {
  const parts = [
    summary.message ?? "database error",
    `[${summary.kind}`,
    summary.code && `code=${summary.code}`,
    summary.operation && `op=${summary.operation}`,
    summary.table && `table=${summary.schema ? `${summary.schema}.` : ""}${summary.table}`,
    summary.column && `column=${summary.column}`,
    summary.constraint && `constraint=${summary.constraint}`,
  ].filter(Boolean);
  return `${parts.join(" ")}]`;
}

/**
 * What callers see instead of a raw database error: the same safe summary as
 * the log line, and no `cause`, so neither its message nor anything printed
 * for it can contain query parameters.
 */
export class DatabaseOperationError extends Error {
  readonly summary: DbErrorSummary;

  constructor(summary: DbErrorSummary) {
    super(formatDbErrorSummary(summary));
    this.name = "DatabaseOperationError";
    this.summary = summary;
  }
}

/**
 * Use when logging a caught error that may have come from the database:
 * database errors become a one-line safe summary; anything else is returned
 * unchanged so its diagnostics are kept.
 */
export function loggableError(error: unknown): unknown {
  if (!isDatabaseError(error)) return error;
  return `Database operation failed: ${formatDbErrorSummary(summarizeDbError(error))}`;
}
