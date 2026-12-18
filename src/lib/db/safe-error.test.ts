import { inspect } from "node:util";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { AppError, ErrorCode, toAppError } from "@/lib/errors";
import { createTestDb } from "./test-harness";
import { pilotApplicationReviews, pilotApplications } from "./schema";
import type { AppDatabase } from "./rls";
import { withDbErrorNormalization } from "./rls";
import { DatabaseOperationError, isDatabaseError, loggableError, sanitizeDbMessage, summarizeDbError } from "./safe-error";

// Values an applicant or an admin could type. None may reach a log line or an error message.
const SECRET_EMAIL = "jane.applicant@private-example.test";
const SECRET_NOTE = "Prefers a call on her personal number";
const SECRET_COMPANY = "Q";

let db: AppDatabase;

beforeAll(async () => {
  ({ db } = (await createTestDb()) as unknown as { db: AppDatabase });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function application(overrides: Partial<typeof pilotApplications.$inferInsert> = {}) {
  return {
    companyName: "Example Co",
    websiteUrl: "https://example.test",
    websiteHost: "example.test",
    workEmail: SECRET_EMAIL,
    emailNormalized: SECRET_EMAIL,
    consentToContact: true,
    consentedAt: new Date(),
    interestPilotProfile: true,
    ...overrides,
  };
}

/** Everything a log line or a caller could see: every console.error argument and the thrown error, deeply. */
function exposed(logged: unknown[][], thrown: unknown): string {
  const deep = (value: unknown) => (typeof value === "string" ? value : inspect(value, { depth: 10, showHidden: true }));
  return [...logged.flat().map(deep), deep(thrown), String(thrown)].join("\n");
}

async function failThroughNormalization(fn: () => Promise<unknown>) {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const thrown = await withDbErrorNormalization(fn).then(
    () => {
      throw new Error("expected the operation to fail");
    },
    (error: unknown) => error,
  );
  return { thrown, logged: log.mock.calls, text: exposed(log.mock.calls, thrown) };
}

function expectNothingSensitive(text: string) {
  expect(text).not.toContain(SECRET_EMAIL);
  expect(text).not.toContain("private-example.test");
  expect(text).not.toContain(SECRET_NOTE);
  expect(text).not.toMatch(/params:/);
  expect(text).not.toMatch(/Failed query/);
  expect(text).not.toMatch(/Failing row contains|Key \(/);
}

describe("database errors never log or rethrow the values being written", () => {
  it("a check-constraint violation on a pilot request: safe summary only", async () => {
    const { thrown, logged, text } = await failThroughNormalization(() =>
      db.insert(pilotApplications).values(application({ companyName: SECRET_COMPANY })),
    );
    expectNothingSensitive(text);
    expect(text).not.toContain(`"${SECRET_COMPANY}"`);
    expect(thrown).toBeInstanceOf(DatabaseOperationError);
    const summary = (thrown as DatabaseOperationError).summary;
    expect(summary).toMatchObject({
      code: "23514",
      constraint: "pilot_applications_lengths",
      table: "pilot_applications",
      operation: "insert pilot_applications",
    });
    // The diagnostics an operator needs are still there, in one line.
    expect(logged).toHaveLength(1);
    expect(String(logged[0][0])).toMatch(/^Database operation failed: .*code=23514.*op=insert pilot_applications.*constraint=pilot_applications_lengths/);
  });

  it("a unique violation, whose driver detail names the duplicate email: detail is dropped", async () => {
    await db.insert(pilotApplications).values(application({ websiteHost: "dup.example.test" }));
    const { thrown, text } = await failThroughNormalization(() =>
      db.insert(pilotApplications).values(application({ websiteHost: "dup.example.test" })),
    );
    expectNothingSensitive(text);
    expect((thrown as DatabaseOperationError).summary).toMatchObject({
      code: "23505",
      constraint: "pilot_applications_email_host_idx",
    });
  });

  it("an invalid input value echoed in the server's own message is redacted", async () => {
    const { thrown, text } = await failThroughNormalization(() =>
      db.select().from(pilotApplications).where(eq(pilotApplications.id, `not-a-uuid ${SECRET_EMAIL}`)),
    );
    expectNothingSensitive(text);
    expect((thrown as DatabaseOperationError).summary).toMatchObject({ code: "22P02" });
    expect((thrown as DatabaseOperationError).summary.message).toMatch(/invalid input syntax for type uuid: "\[redacted\]"/);
  });

  it("an over-long internal note on a review is not logged", async () => {
    const [row] = await db
      .insert(pilotApplications)
      .values(application({ websiteHost: "notes.example.test" }))
      .returning({ id: pilotApplications.id });
    const { thrown, text } = await failThroughNormalization(() =>
      db.insert(pilotApplicationReviews).values({
        applicationId: row.id,
        notes: `${SECRET_NOTE} ${"x".repeat(4000)}`,
        updatedBy: "00000000-0000-4000-8000-000000000001",
      }),
    );
    expectNothingSensitive(text);
    expect((thrown as DatabaseOperationError).summary).toMatchObject({
      code: "23514",
      constraint: "pilot_application_reviews_notes_length",
    });
  });

  it("an error raised inside a transaction is summarized the same way", async () => {
    const { thrown, text } = await failThroughNormalization(() =>
      db.transaction(async (tx) => {
        await tx.insert(pilotApplications).values(application({ companyName: SECRET_COMPANY }));
      }),
    );
    expectNothingSensitive(text);
    expect(thrown).toBeInstanceOf(DatabaseOperationError);
  });

  it("intentional AppErrors and non-database errors keep their behavior", async () => {
    const appError = new AppError(ErrorCode.NOT_FOUND, "No agent found.");
    await expect(withDbErrorNormalization(() => Promise.reject(appError))).rejects.toBe(appError);

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(withDbErrorNormalization(() => Promise.reject(new Error("simulated failure")))).rejects.toThrow(
      "simulated failure",
    );
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe("loggableError and toAppError, for errors caught outside withDbErrorNormalization", () => {
  async function rawDrizzleError(): Promise<unknown> {
    return db
      .insert(pilotApplications)
      .values(application({ companyName: SECRET_COMPANY }))
      .then(
        () => null,
        (error: unknown) => error,
      );
  }

  it("the raw driver error really does carry the values (so the protection matters)", async () => {
    const raw = await rawDrizzleError();
    expect(inspect(raw, { depth: 10 })).toContain(SECRET_EMAIL);
    expect(isDatabaseError(raw)).toBe(true);
  });

  it("loggableError turns a database error into a one-line safe summary", async () => {
    const line = loggableError(await rawDrizzleError());
    expect(typeof line).toBe("string");
    expectNothingSensitive(String(line));
    expect(String(line)).toMatch(/code=23514/);
  });

  it("loggableError leaves other errors untouched, so their diagnostics are kept", () => {
    const other = new TypeError("fetch failed");
    expect(loggableError(other)).toBe(other);
    expect(isDatabaseError(other)).toBe(false);
  });

  it("toAppError logs only the safe summary and still answers with a generic error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = toAppError(await rawDrizzleError());
    expect(result.code).toBe(ErrorCode.INTERNAL_ERROR);
    expectNothingSensitive(exposed(log.mock.calls, result));
  });

  it("a summary built from a DatabaseOperationError is reused, not rebuilt", async () => {
    const summary = summarizeDbError(await rawDrizzleError());
    const wrapped = new DatabaseOperationError(summary);
    expect(summarizeDbError(wrapped)).toBe(summary);
    expect(isDatabaseError(wrapped)).toBe(true);
  });
});

describe("sanitizeDbMessage", () => {
  it("keeps names Postgres quotes, removes input values and anything email-like", () => {
    expect(sanitizeDbMessage('permission denied for table agents')).toBe("permission denied for table agents");
    expect(sanitizeDbMessage('new row for relation "pilot_applications" violates check constraint "pilot_applications_lengths"')).toBe(
      'new row for relation "pilot_applications" violates check constraint "pilot_applications_lengths"',
    );
    expect(sanitizeDbMessage(`invalid input value for enum contact_status: "${SECRET_EMAIL}"`)).toBe(
      'invalid input value for enum contact_status: "[redacted]"',
    );
    expect(sanitizeDbMessage(`could not find ${SECRET_EMAIL} anywhere`)).toBe("could not find [redacted] anywhere");
  });

  it("caps the length", () => {
    expect(sanitizeDbMessage("a".repeat(500)).length).toBeLessThanOrEqual(201);
  });
});
