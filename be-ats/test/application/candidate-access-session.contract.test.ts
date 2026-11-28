import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import type { AtsApplication } from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

interface AccessChallengeCapture {
  email: string;
  token: string;
  expiresAt: Date;
}

interface CandidateAccessHarness {
  application: AtsApplication;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  captureLastAccessChallenge(): AccessChallengeCapture | null;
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
const CHALLENGE_EXPIRED_AT = new Date("2026-07-18T13:20:00.000Z");
const SESSION_EXPIRED_AT = new Date("2026-07-19T14:00:00.000Z");
const IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  "ffffffff-ffff-4fff-8fff-ffffffffffff",
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
  "66666666-6666-4666-8666-666666666666",
  "77777777-7777-4777-8777-777777777777",
  "88888888-8888-4888-8888-888888888888",
];

const PORTAL_OPS = [
  "requestCandidateAccess",
  "verifyCandidateAccess",
  "revokeCandidateAccessSession",
] as const;

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

function createIdFactory(ids: string[] = IDS): () => string {
  let nextId = 0;
  return () => {
    const id = ids[nextId];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    nextId += 1;
    return id;
  };
}

function createTokenFactory(tokens: string[]): () => string {
  let next = 0;
  return () => {
    const token = tokens[next];
    if (token === undefined) {
      throw new Error("exhausted deterministic tokens");
    }
    next += 1;
    return token;
  };
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
      createAccessToken?: () => string;
    }): Promise<{
      harness: CandidateAccessHarness;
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
      createAccessToken?: () => string;
    }): Promise<{
      harness: CandidateAccessHarness;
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
])("Candidate Access Session on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  async function provisionPortal(
    harness: CandidateAccessHarness,
  ): Promise<Actor> {
    return harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
  }

  async function requestAccess(
    harness: CandidateAccessHarness,
    portal: Actor,
    email: string,
  ) {
    return harness.application.execute(
      { type: "requestCandidateAccess", email },
      {
        actor: portal,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ email }),
        },
      },
    );
  }

  run("issues an access challenge for a valid email that the harness can capture", async () => {
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => FIXED_NOW,
      createAccessToken: () => "challenge-token-ada",
    });

    try {
      const portal = await provisionPortal(harness);

      const result = await requestAccess(
        harness,
        portal,
        "Ada.Lovelace@Example.COM",
      );

      expect(result).toEqual({
        outcome: "succeeded",
        operationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        value: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          email: "Ada.Lovelace@Example.COM",
          challengeExpiresAt: "2026-07-18T13:15:00.000Z",
          version: 1,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T13:00:00.000Z",
        },
      });

      expect(harness.captureLastAccessChallenge()).toEqual({
        email: "Ada.Lovelace@Example.COM",
        token: "challenge-token-ada",
        expiresAt: new Date("2026-07-18T13:15:00.000Z"),
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects verify with a wrong token using a stable code", async () => {
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory(["challenge-token-ada"]),
    });

    try {
      const portal = await provisionPortal(harness);
      await requestAccess(harness, portal, "ada@example.com");

      const result = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "wrong-token",
          name: "Ada Lovelace",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ token: "wrong" }),
          },
        },
      );

      expect(result.outcome).toBe("rejected");
      if (result.outcome !== "rejected") {
        throw new Error("expected rejection");
      }
      expect(result.code).toBe("access_challenge_invalid");
    } finally {
      await cleanup();
    }
  });

  run("rejects verify with an expired challenge using a stable code", async () => {
    let currentNow = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => currentNow,
      createAccessToken: createTokenFactory(["challenge-token-ada"]),
    });

    try {
      const portal = await provisionPortal(harness);
      await requestAccess(harness, portal, "ada@example.com");

      currentNow = CHALLENGE_EXPIRED_AT;
      const result = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "challenge-token-ada",
          name: "Ada Lovelace",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ expired: true }),
          },
        },
      );

      expect(result.outcome).toBe("rejected");
      if (result.outcome !== "rejected") {
        throw new Error("expected rejection");
      }
      expect(result.code).toBe("access_challenge_expired");
    } finally {
      await cleanup();
    }
  });

  run("successful verify for a new email requires name and returns a session bound to candidateId", async () => {
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const portal = await provisionPortal(harness);
      expect(portal.type).toBe("automation");

      await requestAccess(harness, portal, "ada@example.com");

      const missingName = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "challenge-token-ada",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ missingName: true }),
          },
        },
      );
      expect(missingName.outcome).toBe("rejected");
      if (missingName.outcome !== "rejected") {
        throw new Error("expected rejection");
      }
      expect(missingName.code).toBe("invalid_input");

      // Re-issue challenge after failed verify did not consume the token on invalid_input
      // Actually looking at the code - invalid_input for missing name happens AFTER token check
      // and BEFORE deleteChallenge. So challenge is still valid. Good - we can verify again.
      const result = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "challenge-token-ada",
          name: "Ada Lovelace",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ name: "Ada Lovelace" }),
          },
        },
      );

      expect(result).toEqual({
        outcome: "succeeded",
        operationId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
        value: {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          candidateId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          sessionToken: "session-token-ada",
          expiresAt: "2026-07-19T13:00:00.000Z",
          version: 1,
          createdAt: "2026-07-18T13:00:00.000Z",
          updatedAt: "2026-07-18T13:00:00.000Z",
        },
      });

      const audit = await harness.findAuditEntry(
        "ffffffff-ffff-4fff-8fff-ffffffffffff",
      );
      expect(audit).not.toBeNull();
      expect(audit?.operationName).toBe("verifyCandidateAccess");
      expect(audit?.result).toBe("succeeded");
      expect(audit?.actorId).toBe(portal.id);
      expect(audit?.resourceIds).toContain(
        "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      );
    } finally {
      await cleanup();
    }
  });

  run("verify for an existing email reuses that Candidate without requiring name", async () => {
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const portal = await provisionPortal(harness);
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
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected createCandidate success");
      }
      const candidateId = created.value.id;

      await requestAccess(harness, portal, "ADA@example.com");

      const result = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ADA@example.com",
          token: "challenge-token-ada",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reuse: true }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected verify success");
      }
      expect(result.value).toMatchObject({
        candidateId,
        sessionToken: "session-token-ada",
      });
    } finally {
      await cleanup();
    }
  });

  run("session expiry and revoke reject subsequent session-gated calls", async () => {
    let currentNow = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => currentNow,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
        "challenge-token-2",
        "session-token-2",
      ]),
    });

    try {
      const portal = await provisionPortal(harness);
      await requestAccess(harness, portal, "ada@example.com");
      const verified = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "challenge-token-ada",
          name: "Ada Lovelace",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ verify: 1 }),
          },
        },
      );
      expect(verified.outcome).toBe("succeeded");
      if (verified.outcome !== "succeeded") {
        throw new Error("expected verify success");
      }
      const sessionToken =
        "sessionToken" in verified.value
          ? verified.value.sessionToken
          : undefined;
      expect(sessionToken).toBe("session-token-ada");

      const revoked = await harness.application.execute(
        {
          type: "revokeCandidateAccessSession",
          sessionToken: "session-token-ada",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ revoke: 1 }),
          },
        },
      );
      expect(revoked.outcome).toBe("succeeded");
      if (revoked.outcome !== "succeeded") {
        throw new Error("expected revoke success");
      }
      expect(revoked.value).toEqual({
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        candidateId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        revoked: true,
        version: 1,
        createdAt: "2026-07-18T13:00:00.000Z",
        updatedAt: "2026-07-18T13:00:00.000Z",
      });

      const afterRevoke = await harness.application.execute(
        {
          type: "revokeCandidateAccessSession",
          sessionToken: "session-token-ada",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ revoke: 2 }),
          },
        },
      );
      expect(afterRevoke.outcome).toBe("rejected");
      if (afterRevoke.outcome !== "rejected") {
        throw new Error("expected rejection");
      }
      expect(afterRevoke.code).toBe("candidate_access_session_invalid");

      await requestAccess(harness, portal, "ada@example.com");
      const verifiedAgain = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "challenge-token-2",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ verify: 2 }),
          },
        },
      );
      expect(verifiedAgain.outcome).toBe("succeeded");

      currentNow = SESSION_EXPIRED_AT;
      const expired = await harness.application.execute(
        {
          type: "revokeCandidateAccessSession",
          sessionToken: "session-token-2",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ revoke: 3 }),
          },
        },
      );
      expect(expired.outcome).toBe("rejected");
      if (expired.outcome !== "rejected") {
        throw new Error("expected rejection");
      }
      expect(expired.code).toBe("candidate_access_session_expired");
    } finally {
      await cleanup();
    }
  });

  run("portal automation Actor is technical author and ActorType has no candidate", async () => {
    const { harness, cleanup } = await create({
      createId: createIdFactory(),
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const portal = await provisionPortal(harness);
      expect(portal.type).toBe("automation");
      expect(portal.type).not.toBe("candidate");

      await requestAccess(harness, portal, "ada@example.com");
      const result = await harness.application.execute(
        {
          type: "verifyCandidateAccess",
          email: "ada@example.com",
          token: "challenge-token-ada",
          name: "Ada Lovelace",
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ author: true }),
          },
        },
      );
      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected success");
      }

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit?.actorId).toBe(portal.id);
      expect(audit?.operationName).toBe("verifyCandidateAccess");
    } finally {
      await cleanup();
    }
  });
});
