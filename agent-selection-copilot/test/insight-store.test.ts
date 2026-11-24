import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";

import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import { createPostgresInsightStore } from "../src/insights/postgres-store.js";

const APP = "20000000-0000-4000-8000-000000000001";
const JOB = "10000000-0000-4000-8000-000000000006";
const STAGE_A = "30000000-0000-4000-8000-000000000001";
const STAGE_B = "30000000-0000-4000-8000-000000000002";

describe("memory InsightStore", () => {
  it("persists and retrieves an insight by application+stage+criteriaVersion", async () => {
    const store = createMemoryInsightStore();
    const saved = await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "analisando",
    });

    expect(saved.status).toBe("analisando");
    const loaded = await store.get({
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
    });
    expect(loaded).toEqual(saved);
  });

  it("updates the same key from analisando to pronto with payload and cost", async () => {
    const store = createMemoryInsightStore();
    await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "analisando",
    });

    const ready = await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: {
        recommendation: "yes",
        recommendationRationale: "Bom alinhamento técnico sem alertas.",
        responses: [
          {
            criterionId: "70000000-0000-4000-8000-000000000001",
            criterionName: "TypeScript",
            score: 4,
            evidence: "5 years TypeScript",
            supportedByText: true,
          },
        ],
        alerts: [],
      },
      cost: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
    });

    expect(ready.status).toBe("pronto");
    expect(ready.suggestedEvaluation?.recommendation).toBe("yes");
    expect(ready.cost?.totalTokens).toBe(150);
  });

  it("invalidates insights for other stages of the same application", async () => {
    const store = createMemoryInsightStore();
    await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "pronto",
    });
    await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_B,
      criteriaVersion: 2,
      status: "pronto",
    });

    const removed = await store.invalidateForApplication(APP, STAGE_B);
    expect(removed).toBe(1);
    expect(
      await store.get({
        applicationId: APP,
        stageId: STAGE_A,
        criteriaVersion: 2,
      }),
    ).toBeNull();
    expect(
      await store.get({
        applicationId: APP,
        stageId: STAGE_B,
        criteriaVersion: 2,
      }),
    ).not.toBeNull();
  });

  it("lists insights for a job (newest first)", async () => {
    const store = createMemoryInsightStore();
    const otherJob = "10000000-0000-4000-8000-000000000099";
    const appB = "20000000-0000-4000-8000-000000000002";

    await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "pronto",
    });
    await store.upsert({
      jobId: JOB,
      applicationId: appB,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "analisando",
    });
    await store.upsert({
      jobId: otherJob,
      applicationId: "20000000-0000-4000-8000-000000000099",
      stageId: STAGE_A,
      criteriaVersion: 1,
      status: "pronto",
    });

    const listed = await store.listByJob(JOB);
    expect(listed).toHaveLength(2);
    expect(listed.map((row) => row.applicationId).sort()).toEqual(
      [APP, appB].sort(),
    );
    expect(listed.every((row) => row.jobId === JOB)).toBe(true);

    const pageOnly = await store.listByJob(JOB, { applicationIds: [APP] });
    expect(pageOnly).toHaveLength(1);
    expect(pageOnly[0]?.applicationId).toBe(APP);
  });

  it("loads, claims, marks confirmed, and deletes by id", async () => {
    const store = createMemoryInsightStore();
    const saved = await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "pronto",
    });

    expect(await store.getById(saved.id)).toEqual(saved);
    const claimed = await store.claimForConfirm(saved.id);
    expect(claimed?.status).toBe("confirmando");
    expect(await store.claimForConfirm(saved.id)).toBeNull();

    const confirmed = await store.markConfirmed(
      saved.id,
      "80000000-0000-4000-8000-000000000001",
    );
    expect(confirmed?.status).toBe("confirmado");
    expect(confirmed?.confirmedEvaluationId).toBe(
      "80000000-0000-4000-8000-000000000001",
    );

    expect(await store.deleteById(saved.id)).toBe(true);
    expect(await store.getById(saved.id)).toBeNull();
    expect(await store.deleteById(saved.id)).toBe(false);
  });

  it("releases claims left in confirmando by a dead process", async () => {
    const store = createMemoryInsightStore();
    const stuck = await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_A,
      criteriaVersion: 2,
      status: "pronto",
    });
    const done = await store.upsert({
      jobId: JOB,
      applicationId: APP,
      stageId: STAGE_B,
      criteriaVersion: 2,
      status: "pronto",
    });
    await store.claimForConfirm(stuck.id);
    await store.claimForConfirm(done.id);
    await store.markConfirmed(done.id, "80000000-0000-4000-8000-000000000001");

    expect(await store.releaseStaleConfirmClaims()).toBe(1);
    expect((await store.getById(stuck.id))?.status).toBe("pronto");
    expect((await store.getById(done.id))?.status).toBe("confirmado");
    expect(await store.claimForConfirm(stuck.id)).not.toBeNull();
    expect(await store.releaseStaleConfirmClaims()).toBe(1);
    expect(await store.releaseStaleConfirmClaims()).toBe(0);
  });
});

describe("postgres InsightStore", () => {
  it("releases only confirmando rows back to pronto on startup", async () => {
    const query = vi.fn(async () => ({ rows: [], rowCount: 3 }));
    const store = createPostgresInsightStore({ query } as unknown as Pool);

    expect(await store.releaseStaleConfirmClaims()).toBe(3);
    expect(query).toHaveBeenCalledOnce();
    const sql = String((query.mock.calls[0] as unknown[])[0]).replace(/\s+/g, " ");
    expect(sql).toContain("UPDATE selection_copilot.insights");
    expect(sql).toContain("SET status = 'pronto'");
    expect(sql).toContain("WHERE status = 'confirmando'");
  });
});
