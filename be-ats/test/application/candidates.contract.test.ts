import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import type { AtsApplication } from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface CandidateHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
    delegatedRecruiterId: string | null;
    correlationId: string;
    causationId: string | null;
    resourceIds: string[];
  } | null>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");
const IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
];

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: CandidateHarness;
      cleanup: () => Promise<void>;
    }> =>
      Promise.resolve({
        harness: createMemoryAtsHarness(options ?? {}),
        cleanup: () => Promise.resolve(),
      }),
  },
  {
    name: "postgres",
    create: async (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: CandidateHarness;
      cleanup: () => Promise<void>;
    }> => {
      if (testDatabaseUrl === undefined) {
        throw new Error("TEST_DATABASE_URL is required for postgres suite");
      }

      const isolated = await createIsolatedPostgres(testDatabaseUrl);
      return {
        harness: createPostgresAtsHarness(isolated.database, options ?? {}),
        cleanup: () => isolated.cleanup(),
      };
    },
  },
])("Candidates on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates a Candidate with normalized unique email via execute", async () => {
    let nextId = 0;
    const { harness, cleanup } = await create({
      createId: () => {
        const id = IDS[nextId];
        if (id === undefined) {
          throw new Error("exhausted deterministic ids");
        }
        nextId += 1;
        return id;
      },
      now: () => FIXED_NOW,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const correlationId = randomUUID();
      const result = await harness.application.execute(
        {
          type: "createCandidate",
          name: "Ada Lovelace",
          email: "Ada.Lovelace@Example.COM",
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              name: "Ada Lovelace",
              email: "Ada.Lovelace@Example.COM",
            }),
          },
        },
      );

      expect(result).toEqual({
        outcome: "succeeded",
        operationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        value: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          name: "Ada Lovelace",
          email: "Ada.Lovelace@Example.COM",
          version: 1,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T13:00:00.000Z",
        },
      });

      const audit = await harness.findAuditEntry(
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      );
      expect(audit).toEqual({
        operationName: "createCandidate",
        result: "succeeded",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects duplicate normalized email with audited email_conflict and no partial state", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const first = await harness.application.execute(
        {
          type: "createCandidate",
          name: "First",
          email: "shared@example.com",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ first: true }),
          },
        },
      );
      expect(first.outcome).toBe("succeeded");

      const correlationId = randomUUID();
      const duplicate = await harness.application.execute(
        {
          type: "createCandidate",
          name: "Second",
          email: "Shared@Example.COM",
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ second: true }),
          },
        },
      );

      expect(duplicate.outcome).toBe("rejected");
      if (duplicate.outcome !== "rejected" || duplicate.operationId === undefined) {
        throw new Error("expected rejected createCandidate with operationId");
      }
      expect(duplicate.code).toBe("email_conflict");

      const audit = await harness.findAuditEntry(duplicate.operationId);
      expect(audit).toEqual({
        operationName: "createCandidate",
        result: "rejected",
        actorId: recruiter.id,
        delegatedRecruiterId: null,
        correlationId,
        causationId: null,
        resourceIds: [],
      });

      const listed = await harness.application.query(
        { type: "listCandidates" },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id:
                first.outcome === "succeeded" || first.outcome === "replayed"
                  ? first.value.id
                  : "",
              name: "First",
              email: "shared@example.com",
              applicationCount: 0,
            },
          ],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects concurrent createCandidate email races with one success and one audited conflict", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const results = await Promise.all([
        harness.application.execute(
          {
            type: "createCandidate",
            name: "Racer A",
            email: "race@example.com",
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "a" }),
            },
          },
        ),
        harness.application.execute(
          {
            type: "createCandidate",
            name: "Racer B",
            email: "Race@Example.COM",
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "b" }),
            },
          },
        ),
      ]);

      const successes = results.filter((result) => result.outcome === "succeeded");
      const conflicts = results.filter(
        (result) =>
          result.outcome === "rejected" && result.code === "email_conflict",
      );
      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(1);

      const conflict = conflicts[0];
      if (
        conflict === undefined ||
        conflict.outcome !== "rejected" ||
        conflict.operationId === undefined
      ) {
        throw new Error("expected audited email_conflict");
      }
      const audit = await harness.findAuditEntry(conflict.operationId);
      expect(audit).toMatchObject({
        operationName: "createCandidate",
        result: "rejected",
        resourceIds: [],
      });

      const listed = await harness.application.query(
        { type: "listCandidates" },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: successes[0]?.value.id, applicationCount: 0 }],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("updates Candidate identity with expectedVersion and leaves only Candidate mutated", async () => {
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const created = await harness.application.execute(
        {
          type: "createCandidate",
          name: "Ada Lovelace",
          email: "ada@example.com",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ create: true }),
          },
        },
      );
      if (created.outcome !== "succeeded") {
        throw new Error("expected createCandidate success");
      }

      clock = LATER;
      const updated = await harness.application.execute(
        {
          type: "updateCandidate",
          candidateId: created.value.id,
          expectedVersion: 1,
          name: "Augusta Ada",
          email: "augusta@example.com",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ update: true }),
          },
        },
      );

      expect(updated.outcome).toBe("succeeded");
      if (updated.outcome !== "succeeded") {
        throw new Error("expected updateCandidate success");
      }
      expect(updated.operationId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(updated.value).toEqual({
        id: created.value.id,
        name: "Augusta Ada",
        email: "augusta@example.com",
        version: 2,
        createdAt: "2026-07-18T13:00:00.000Z",
        updatedAt: "2026-07-18T14:00:00.000Z",
      });

      const detail = await harness.application.query(
        { type: "getCandidate", candidateId: created.value.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detail).toEqual({
        outcome: "succeeded",
        value: {
          id: created.value.id,
          name: "Augusta Ada",
          email: "augusta@example.com",
          version: 2,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T14:00:00.000Z",
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects updateCandidate email collisions without partial write", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const first = await harness.application.execute(
        {
          type: "createCandidate",
          name: "First",
          email: "first@example.com",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ first: true }),
          },
        },
      );
      const second = await harness.application.execute(
        {
          type: "createCandidate",
          name: "Second",
          email: "second@example.com",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ second: true }),
          },
        },
      );
      if (first.outcome !== "succeeded" || second.outcome !== "succeeded") {
        throw new Error("expected createCandidate success");
      }

      const conflict = await harness.application.execute(
        {
          type: "updateCandidate",
          candidateId: second.value.id,
          expectedVersion: 1,
          email: "First@Example.COM",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ conflict: true }),
          },
        },
      );
      expect(conflict).toMatchObject({
        outcome: "rejected",
        code: "email_conflict",
      });

      const detail = await harness.application.query(
        { type: "getCandidate", candidateId: second.value.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getCandidate success");
      }
      expect(detail.value).toEqual({
        id: second.value.id,
        name: "Second",
        email: "second@example.com",
        version: 1,
        createdAt: second.value.createdAt,
        updatedAt: second.value.updatedAt,
      });
    } finally {
      await cleanup();
    }
  });

  run("searches normalized name and email case-insensitively with keyset pagination", async () => {
    let clock = new Date("2026-07-18T10:00:00.000Z");
    const { harness, cleanup } = await create({
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const createTimes = [
        new Date("2026-07-18T10:00:00.000Z"),
        new Date("2026-07-18T11:00:00.000Z"),
        new Date("2026-07-18T12:00:00.000Z"),
        new Date("2026-07-18T13:00:00.000Z"),
      ];
      const specs = [
        { name: "Ada Lovelace", email: "ada@example.com" },
        { name: "Grace Hopper", email: "grace@example.com" },
        { name: "Ada Byron", email: "byron@example.com" },
        { name: "Katherine Johnson", email: "katherine@example.com" },
      ];
      const ids: string[] = [];
      for (const [index, spec] of specs.entries()) {
        const createTime = createTimes[index];
        if (createTime === undefined) {
          throw new Error("expected create time");
        }
        clock = createTime;
        const created = await harness.application.execute(
          {
            type: "createCandidate",
            name: spec.name,
            email: spec.email,
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor(spec),
            },
          },
        );
        if (created.outcome !== "succeeded") {
          throw new Error("expected createCandidate success");
        }
        ids.push(created.value.id);
      }

      const byName = await harness.application.query(
        { type: "listCandidates", q: "ADA", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(byName).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: ids[2] }, { id: ids[0] }],
          page: { nextCursor: null },
        },
      });

      const byEmail = await harness.application.query(
        { type: "listCandidates", q: "Grace@Example", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(byEmail).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: ids[1] }],
          page: { nextCursor: null },
        },
      });

      const firstPage = await harness.application.query(
        { type: "listCandidates", limit: 2 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(firstPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: ids[3] }, { id: ids[2] }],
        },
      });
      if (firstPage.outcome !== "succeeded" || !("page" in firstPage.value)) {
        throw new Error("expected Candidate list page");
      }
      expect(firstPage.value.page.nextCursor).not.toBeNull();
      const nextCursor = firstPage.value.page.nextCursor;
      if (nextCursor === null) {
        throw new Error("expected next cursor");
      }

      const secondPage = await harness.application.query(
        { type: "listCandidates", limit: 2, cursor: nextCursor },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(secondPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [{ id: ids[1] }, { id: ids[0] }],
          page: { nextCursor: null },
        },
      });

      const mismatched = await harness.application.query(
        {
          type: "listCandidates",
          q: "ada",
          limit: 2,
          cursor: nextCursor,
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(mismatched).toEqual({
        outcome: "rejected",
        code: "invalid_cursor",
      });
    } finally {
      await cleanup();
    }
  });

  run("returns a catalog projection with name, email, and applicationCount", async () => {
    let clock = new Date("2026-07-18T10:00:00.000Z");
    const { harness, cleanup } = await create({
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      async function execute(command: Parameters<AtsApplication["execute"]>[0]) {
        const result = await harness.application.execute(command, {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor(command),
          },
        });
        if (result.outcome !== "succeeded") {
          throw new Error(`expected success for ${command.type}`);
        }
        return result.value;
      }

      const created = await execute({
        type: "createCandidate",
        name: "Grace Hopper",
        email: "grace@example.com",
      });

      const emptyListed = await harness.application.query(
        { type: "listCandidates", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(emptyListed).toEqual({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: created.id,
              name: "Grace Hopper",
              email: "grace@example.com",
              applicationCount: 0,
            },
          ],
          page: { nextCursor: null },
        },
      });

      const draft = await execute({ type: "createJob", title: "Count Job" });
      if (!("hiringProcess" in draft)) {
        throw new Error("expected JobRepresentation");
      }
      const withRubric = await execute({
        type: "reconfigureEvaluationRubric",
        jobId: draft.id,
        expectedVersion: draft.version,
        stages: draft.hiringProcess.stages.map((stage) => ({
          stageId: stage.id,
          criteria: [
            {
              name: `Criterion for ${stage.name}`,
              description: `Evaluate ${stage.name}`,
            },
          ],
        })),
      });
      if (!("version" in withRubric)) {
        throw new Error("expected JobRepresentation");
      }
      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: withRubric.id,
      });
      const job = await execute({
        type: "openJob",
        jobId: withRubric.id,
        expectedVersion: withRubric.version,
      });
      if (!("screeningQuestions" in job)) {
        throw new Error("expected JobRepresentation");
      }
      clock = new Date("2026-07-18T11:00:00.000Z");
      await execute({
        type: "createApplication",
        candidateId: created.id,
        jobId: job.id,
        resumeSnapshot: "Resume",
        screeningAnswers: screeningAnswersForQuestions(job.screeningQuestions),
      });

      const listed = await harness.application.query(
        { type: "listCandidates", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toEqual({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: created.id,
              name: "Grace Hopper",
              email: "grace@example.com",
              applicationCount: 1,
            },
          ],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });
});
