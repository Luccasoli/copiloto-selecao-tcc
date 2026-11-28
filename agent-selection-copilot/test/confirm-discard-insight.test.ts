import { describe, expect, it, vi } from "vitest";

import {
  confirmIdempotencyKey,
  confirmInsight,
} from "../src/confirm-insight.js";
import { discardInsight } from "../src/discard-insight.js";
import { AtsReaderError } from "../src/ats-reader-error.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import type { AtsEvaluationWriter } from "../src/ats-evaluation-writer.js";
import type { AtsSelectionReaders } from "../src/ats-readers.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_CRITERION_DESIGN_ID,
  FIXTURE_CRITERION_TS_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  FIXTURE_STAGE_SCREENING_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";

const EVALUATION_ID = "80000000-0000-4000-8000-000000000001";

function readyResponses() {
  return [
    {
      criterionId: FIXTURE_CRITERION_TS_ID,
      score: 4,
      evidence: "5 years TypeScript",
    },
    {
      criterionId: FIXTURE_CRITERION_DESIGN_ID,
      score: 3,
      evidence: "Mentions APIs",
    },
  ];
}

async function seedReadyInsight() {
  const insights = createMemoryInsightStore();
  const insight = await insights.upsert({
    jobId: FIXTURE_JOB_ID,
    applicationId: FIXTURE_APPLICATION_ID,
    stageId: FIXTURE_STAGE_SCREENING_ID,
    criteriaVersion: 2,
    status: "pronto",
    suggestedEvaluation: {
      recommendation: "yes",
      recommendationRationale: "Bom alinhamento.",
      responses: [
        {
          criterionId: FIXTURE_CRITERION_TS_ID,
          criterionName: "TypeScript",
          score: 4,
          evidence: "5 years TypeScript",
          supportedByText: true,
        },
        {
          criterionId: FIXTURE_CRITERION_DESIGN_ID,
          criterionName: "System design",
          score: 3,
          evidence: "Mentions APIs",
          supportedByText: true,
        },
      ],
      alerts: [],
    },
  });
  return { insights, insight };
}

describe("confirmIdempotencyKey", () => {
  const draft = {
    recommendation: "yes" as const,
    responses: [{ criterionId: FIXTURE_CRITERION_TS_ID, score: 4, evidence: "x" }],
  };

  it("is stable for the same suggestion and content (retry is safe)", () => {
    expect(confirmIdempotencyKey("i1", draft)).toBe(confirmIdempotencyKey("i1", { ...draft }));
  });

  it("changes when the content changes, so a re-evaluated suggestion can be confirmed again", () => {
    const other = { ...draft, responses: [{ ...draft.responses[0]!, score: 5 }] };
    expect(confirmIdempotencyKey("i1", other)).not.toBe(confirmIdempotencyKey("i1", draft));
    expect(confirmIdempotencyKey("i1", draft)).toMatch(/^confirm-insight:i1:[0-9a-f]{16}$/);
  });
});

describe("confirmInsight", () => {
  it("claims, submits with stable idempotency key, then marks confirmado", async () => {
    const { insights, insight } = await seedReadyInsight();
    const submitEvaluation = vi.fn<AtsEvaluationWriter["submitEvaluation"]>(
      async () => ({ ok: true, evaluationId: EVALUATION_ID }),
    );
    const getApplication = vi.fn(async () => fixtureApplicationDetail());
    const readers = {
      getApplication,
    } as unknown as AtsSelectionReaders;

    const result = await confirmInsight(
      {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        recommendation: "no",
        responses: readyResponses().map((row) =>
          row.criterionId === FIXTURE_CRITERION_TS_ID
            ? { ...row, evidence: "Edited evidence" }
            : row,
        ),
      },
      {
        insights,
        readers,
        writer: { submitEvaluation },
      },
    );

    expect(result).toEqual({
      ok: true,
      applicationId: FIXTURE_APPLICATION_ID,
      evaluationId: EVALUATION_ID,
    });
    expect(submitEvaluation).toHaveBeenCalledWith({
      applicationId: FIXTURE_APPLICATION_ID,
      expectedVersion: 1,
      recommendation: "no",
      responses: [
        {
          criterionId: FIXTURE_CRITERION_TS_ID,
          score: 4,
          evidence: "Edited evidence",
        },
        {
          criterionId: FIXTURE_CRITERION_DESIGN_ID,
          score: 3,
          evidence: "Mentions APIs",
        },
      ],
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      idempotencyKey: confirmIdempotencyKey(insight.id, {
        recommendation: "no",
        responses: [
          { criterionId: FIXTURE_CRITERION_TS_ID, score: 4, evidence: "Edited evidence" },
          { criterionId: FIXTURE_CRITERION_DESIGN_ID, score: 3, evidence: "Mentions APIs" },
        ],
      }),
    });
    const stored = await insights.getById(insight.id);
    expect(stored?.status).toBe("confirmado");
    expect(stored?.confirmedEvaluationId).toBe(EVALUATION_ID);
  });

  it("re-confirm of confirmado returns the same evaluationId without writer", async () => {
    const { insights, insight } = await seedReadyInsight();
    const submitEvaluation = vi.fn<AtsEvaluationWriter["submitEvaluation"]>(
      async () => ({ ok: true, evaluationId: EVALUATION_ID }),
    );
    const deps = {
      insights,
      readers: {
        getApplication: vi.fn(async () => fixtureApplicationDetail()),
      } as unknown as AtsSelectionReaders,
      writer: { submitEvaluation },
    };
    const input = {
      insightId: insight.id,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      recommendation: "yes" as const,
      responses: readyResponses(),
    };

    await confirmInsight(input, deps);
    const second = await confirmInsight(input, deps);

    expect(second).toEqual({
      ok: true,
      applicationId: FIXTURE_APPLICATION_ID,
      evaluationId: EVALUATION_ID,
    });
    expect(submitEvaluation).toHaveBeenCalledOnce();
  });

  it("does not call writer when insight is missing", async () => {
    const insights = createMemoryInsightStore();
    const submitEvaluation = vi.fn();
    const result = await confirmInsight(
      {
        insightId: "90000000-0000-4000-8000-000000000099",
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        recommendation: "yes",
        responses: readyResponses(),
      },
      {
        insights,
        readers: {
          getApplication: vi.fn(),
        } as unknown as AtsSelectionReaders,
        writer: { submitEvaluation },
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("insight_not_found");
    }
    expect(submitEvaluation).not.toHaveBeenCalled();
  });

  it("refuses blank evidence without calling writer", async () => {
    const { insights, insight } = await seedReadyInsight();
    const submitEvaluation = vi.fn();
    const result = await confirmInsight(
      {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        recommendation: "yes",
        responses: [
          {
            criterionId: FIXTURE_CRITERION_TS_ID,
            score: 4,
            evidence: "   ",
          },
        ],
      },
      {
        insights,
        readers: {
          getApplication: vi.fn(),
        } as unknown as AtsSelectionReaders,
        writer: { submitEvaluation },
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("invalid_input");
    }
    expect(submitEvaluation).not.toHaveBeenCalled();
    expect(await insights.getById(insight.id)).not.toBeNull();
  });

  it("releases claim when ATS write fails", async () => {
    const { insights, insight } = await seedReadyInsight();
    const result = await confirmInsight(
      {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        recommendation: "yes",
        responses: readyResponses(),
      },
      {
        insights,
        readers: {
          getApplication: vi.fn(async () => fixtureApplicationDetail()),
        } as unknown as AtsSelectionReaders,
        writer: {
          submitEvaluation: async () => ({
            ok: false,
            code: "incomplete_responses",
          }),
        },
      },
    );
    expect(result.ok).toBe(false);
    expect((await insights.getById(insight.id))?.status).toBe("pronto");
  });
  it("recovers a claim cut between ATS write and mark without writing twice", async () => {
    const { insights, insight } = await seedReadyInsight();
    // Idempotent ATS: same key returns the evaluation already written.
    const written = new Map<string, string>();
    let crash = true;
    const submitEvaluation = vi.fn<AtsEvaluationWriter["submitEvaluation"]>(
      async (input) => {
        const evaluationId =
          written.get(input.idempotencyKey ?? "") ?? `eval-${written.size + 1}`;
        written.set(input.idempotencyKey ?? "", evaluationId);
        if (crash) {
          // Process dies after the ATS committed, before markConfirmed.
          crash = false;
          throw new Error("process died");
        }
        return { ok: true, evaluationId };
      },
    );
    const deps = {
      insights,
      readers: {
        getApplication: vi.fn(async () => fixtureApplicationDetail()),
      } as unknown as AtsSelectionReaders,
      writer: { submitEvaluation },
    };
    const input = {
      insightId: insight.id,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      recommendation: "yes" as const,
      responses: readyResponses(),
    };

    await expect(confirmInsight(input, deps)).rejects.toThrow("process died");
    expect((await insights.getById(insight.id))?.status).toBe("confirmando");
    expect(await confirmInsight(input, deps)).toMatchObject({
      ok: false,
      code: "insight_confirm_in_progress",
    });

    // Startup recovery (bootstrap/main.ts).
    expect(await insights.releaseStaleConfirmClaims()).toBe(1);

    expect(await confirmInsight(input, deps)).toEqual({
      ok: true,
      applicationId: FIXTURE_APPLICATION_ID,
      evaluationId: "eval-1",
    });
    expect(written.size).toBe(1);
    const stored = await insights.getById(insight.id);
    expect(stored?.status).toBe("confirmado");
    expect(stored?.confirmedEvaluationId).toBe("eval-1");
  });
});

describe("discardInsight", () => {
  it("probes getApplication then deletes with zero writes", async () => {
    const { insights, insight } = await seedReadyInsight();
    const getApplication = vi.fn(async () => fixtureApplicationDetail());
    const result = await discardInsight(
      {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      },
      {
        insights,
        readers: { getApplication } as unknown as AtsSelectionReaders,
      },
    );
    expect(result).toEqual({
      ok: true,
      applicationId: FIXTURE_APPLICATION_ID,
    });
    expect(getApplication).toHaveBeenCalledWith({
      applicationId: FIXTURE_APPLICATION_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });
    expect(await insights.getById(insight.id)).toBeNull();
  });

  it("refuses discard when getApplication rejects", async () => {
    const { insights, insight } = await seedReadyInsight();
    const result = await discardInsight(
      {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      },
      {
        insights,
        readers: {
          getApplication: async () => {
            throw new AtsReaderError("getApplication", "forbidden");
          },
        } as unknown as AtsSelectionReaders,
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("discard_forbidden");
      expect(result.status).toBe(403);
    }
    expect(await insights.getById(insight.id)).not.toBeNull();
  });

  it("returns not_found when insight is missing", async () => {
    const insights = createMemoryInsightStore();
    const result = await discardInsight(
      {
        insightId: "90000000-0000-4000-8000-000000000099",
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      },
      {
        insights,
        readers: {
          getApplication: vi.fn(),
        } as unknown as AtsSelectionReaders,
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("insight_not_found");
    }
  });
});
