import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import {
  isJobRepresentation,
} from "../../src/application/ats-application.js";
import type { JobRepresentation } from "../../src/application/contracts/commands.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import {
  SEED_JOB_CREATION_COPILOT,
  SEED_SELECTION_COPILOT,
} from "../../src/demo/seed-constants.js";
import { completeStoredDraftJob } from "../support/complete-job.js";

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

const EXCLUDED_OPS = [
  "createJob",
  "createApplication",
  "moveApplication",
  "hireApplication",
  "rejectApplication",
  "openJob",
  "closeJob",
  "listJobs",
] as const;

async function prepareOpenJob(
  harness: ReturnType<typeof createMemoryAtsHarness>,
  recruiter: Actor,
): Promise<{ jobId: string; screeningQuestions: JobRepresentation["screeningQuestions"] }> {
  const created = await harness.application.execute(
    { type: "createJob", title: "Selection Probe Role" },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ type: "createJob" }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded" || !isJobRepresentation(created.value)) {
    throw new Error("expected createJob");
  }

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: created.value.id,
  });

  const opened = await harness.application.execute(
    {
      type: "openJob",
      jobId: created.value.id,
      expectedVersion: created.value.version,
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ type: "openJob" }),
      },
    },
  );
  expect(opened.outcome).toBe("succeeded");
  if (opened.outcome !== "succeeded" || !isJobRepresentation(opened.value)) {
    throw new Error("expected openJob");
  }

  return {
    jobId: created.value.id,
    screeningQuestions: opened.value.screeningQuestions,
  };
}

describe("Selection Copilot automation Actor [ATS-DEMO]", () => {
  it("exposes a narrow selection allowlist distinct from Job Creation Copilot", () => {
    expect([...SEED_SELECTION_COPILOT.allowedOperations].sort()).toEqual(
      ["getApplication", "getJob", "listApplications", "submitEvaluation"],
    );
    for (const op of EXCLUDED_OPS) {
      expect(SEED_SELECTION_COPILOT.allowedOperations).not.toContain(op);
    }
    expect(SEED_SELECTION_COPILOT.displayName).toBe(
      "Selection Copilot Automation (synthetic)",
    );
    expect(SEED_SELECTION_COPILOT.token).toBe("seed-token-selection-copilot");
    expect(SEED_SELECTION_COPILOT.id).not.toBe(SEED_JOB_CREATION_COPILOT.id);
  });

  it("allows getJob and listApplications with Delegated-Recruiter-Id", async () => {
    const harness = createMemoryAtsHarness();
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const copiloto = await harness.provisionActor({
      id: SEED_SELECTION_COPILOT.id,
      type: "automation",
      displayName: SEED_SELECTION_COPILOT.displayName,
      active: true,
      token: SEED_SELECTION_COPILOT.token,
      allowedOperations: [...SEED_SELECTION_COPILOT.allowedOperations],
    });

    const jobResult = await prepareOpenJob(harness, recruiter);

    const jobQuery = await harness.application.query(
      { type: "getJob", jobId: jobResult.jobId },
      {
        actor: copiloto,
        correlationId: randomUUID(),
        delegatedRecruiterId: recruiter.id,
      },
    );
    expect(jobQuery.outcome).toBe("succeeded");
    if (jobQuery.outcome !== "succeeded") {
      throw new Error("expected getJob");
    }
    expect(jobQuery.value).toMatchObject({ id: jobResult.jobId });

    const listResult = await harness.application.query(
      { type: "listApplications", jobId: jobResult.jobId },
      {
        actor: copiloto,
        correlationId: randomUUID(),
        delegatedRecruiterId: recruiter.id,
      },
    );
    expect(listResult.outcome).toBe("succeeded");
    if (listResult.outcome !== "succeeded") {
      throw new Error("expected listApplications");
    }
    expect(listResult.value).toMatchObject({ data: [] });
  });

  it("rejects createJob outside the selection allowlist", async () => {
    const harness = createMemoryAtsHarness();
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const copiloto = await harness.provisionActor({
      id: SEED_SELECTION_COPILOT.id,
      type: "automation",
      displayName: SEED_SELECTION_COPILOT.displayName,
      active: true,
      token: SEED_SELECTION_COPILOT.token,
      allowedOperations: [...SEED_SELECTION_COPILOT.allowedOperations],
    });

    const result = await harness.application.execute(
      { type: "createJob", title: "Forbidden" },
      {
        actor: copiloto,
        correlationId: randomUUID(),
        delegatedRecruiterId: recruiter.id,
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ type: "createJob" }),
        },
      },
    );

    expect(result.outcome).toBe("rejected");
    if (result.outcome !== "rejected") {
      throw new Error("expected rejection");
    }
    expect(result.code).toBe("operation_not_allowed");
  });
});
