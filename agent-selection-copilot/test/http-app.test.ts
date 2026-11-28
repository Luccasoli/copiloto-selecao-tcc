import { describe, expect, it, vi } from "vitest";

import { createSelectionHttpApp } from "../src/http-app.js";
import { createMemoryInsightStore } from "../src/insights/memory-store.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_CRITERION_DESIGN_ID,
  FIXTURE_CRITERION_TS_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  FIXTURE_STAGE_SCREENING_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";

const stubReaders = {
  listTools: async () => ["listApplications"],
  listApplications: async () => ({ data: [], nextCursor: null, hasMore: false }),
  getApplication: async () => fixtureApplicationDetail(),
  getJob: async () => ({
    id: FIXTURE_JOB_ID,
    title: "Senior Backend Engineer (Platform)",
    status: "open",
    version: 2,
    hiringProcess: fixtureApplicationDetail().job.hiringProcess,
  }),
};

describe("Selection HTTP app", () => {
  it("returns ready on GET /health/ready", async () => {
    const app = createSelectionHttpApp({
      readers: stubReaders,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
    });

    const response = await app.inject({ method: "GET", url: "/health/ready" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ready" });
  });

  it("returns structured card on POST /v1/chat/turn", async () => {
    const app = createSelectionHttpApp({
      readers: stubReaders,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      llm: null,
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/chat/turn",
      payload: {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Qual a etapa?",
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      llm: { enabled: false },
      card: {
        kind: "application_context",
        scope: {
          jobId: FIXTURE_JOB_ID,
          applicationId: FIXTURE_APPLICATION_ID,
          delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        },
        stage: { name: "Screening" },
        screening: {
          answers: expect.arrayContaining([
            expect.objectContaining({ prompt: "Years of experience?" }),
          ]),
        },
        resume: {
          snapshot: expect.stringContaining("Jane Doe"),
        },
        assistantMessage: null,
      },
    });
  });

  it("returns application_list card for job-scoped POST /v1/chat/turn", async () => {
    const app = createSelectionHttpApp({
      readers: {
        ...stubReaders,
        listApplications: async () => ({
          data: [
            {
              id: FIXTURE_APPLICATION_ID,
              candidateId: "40000000-0000-4000-8000-000000000001",
              jobId: FIXTURE_JOB_ID,
              status: "active",
              currentStageId: "30000000-0000-4000-8000-000000000001",
              currentStageName: "Screening",
              candidateName: "Jane Doe",
              candidateEmail: "jane@example.com",
              jobTitle: "Senior Backend Engineer (Platform)",
            },
          ],
          nextCursor: null,
          hasMore: false,
        }),
      },
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      llm: null,
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/chat/turn",
      payload: {
        jobId: FIXTURE_JOB_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Quantos inscritos?",
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      card: {
        kind: "application_list",
        list: {
          caption: "1 inscrito nesta vaga",
          rows: [
            expect.objectContaining({
              candidateName: "Jane Doe",
              stageName: "Screening",
            }),
          ],
        },
      },
    });
  });

  it("validates POST /v1/chat/turn body", async () => {
    const app = createSelectionHttpApp({
      readers: stubReaders,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/chat/turn",
      payload: {
        jobId: "not-a-uuid",
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        message: "Oi",
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: "invalid_input" });
  });

  it("exposes MCP tools on GET /v1/probe/mcp when debug probe is enabled", async () => {
    const app = createSelectionHttpApp({
      readers: {
        ...stubReaders,
        listTools: async () => [
          "listApplications",
          "getApplication",
          "getJob",
          "submitEvaluation",
        ],
        listApplications: async () => ({
          data: [
            {
              id: FIXTURE_APPLICATION_ID,
              candidateId: "40000000-0000-4000-8000-000000000001",
              jobId: FIXTURE_JOB_ID,
              status: "active",
              currentStageId: "30000000-0000-4000-8000-000000000001",
              currentStageName: "Screening",
              candidateName: "Jane Doe",
              candidateEmail: "jane@example.com",
              jobTitle: "Senior Backend Engineer (Platform)",
            },
          ],
          nextCursor: null,
          hasMore: false,
        }),
      },
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      debugProbeEnabled: true,
    });

    const response = await app.inject({ method: "GET", url: "/v1/probe/mcp" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listApplications: { jobId: FIXTURE_JOB_ID, count: 1 },
      tools: expect.arrayContaining(["listApplications", "getApplication"]),
    });
  });

  it("does not register /v1/probe/mcp when debug probe is disabled", async () => {
    const app = createSelectionHttpApp({
      readers: stubReaders,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      debugProbeEnabled: false,
    });

    const response = await app.inject({ method: "GET", url: "/v1/probe/mcp" });
    expect(response.statusCode).toBe(404);
  });

  it("POSTs /v1/insights/confirm and returns evaluationId", async () => {
    const insights = createMemoryInsightStore();
    const insight = await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
      suggestedEvaluation: {
        recommendation: "yes",
        recommendationRationale: "Ok",
        responses: [],
        alerts: [],
      },
    });
    const submitEvaluation = vi.fn(async () => ({
      ok: true as const,
      evaluationId: "80000000-0000-4000-8000-000000000001",
    }));

    const app = createSelectionHttpApp({
      readers: stubReaders,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      insights,
      evaluationWriter: { submitEvaluation },
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/insights/confirm",
      payload: {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
        recommendation: "yes",
        responses: [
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
        ],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      applicationId: FIXTURE_APPLICATION_ID,
      evaluationId: "80000000-0000-4000-8000-000000000001",
    });
    expect(submitEvaluation).toHaveBeenCalledOnce();
    const stored = await insights.getById(insight.id);
    expect(stored?.status).toBe("confirmado");
    expect(stored?.confirmedEvaluationId).toBe(
      "80000000-0000-4000-8000-000000000001",
    );
  });

  it("POSTs /v1/insights/discard without calling evaluationWriter", async () => {
    const insights = createMemoryInsightStore();
    const insight = await insights.upsert({
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      stageId: FIXTURE_STAGE_SCREENING_ID,
      criteriaVersion: 2,
      status: "pronto",
    });
    const submitEvaluation = vi.fn();

    const app = createSelectionHttpApp({
      readers: stubReaders,
      probeDelegatedRecruiterId: FIXTURE_RECRUITER_ID,
      probeJobId: FIXTURE_JOB_ID,
      insights,
      evaluationWriter: { submitEvaluation },
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/insights/discard",
      payload: {
        insightId: insight.id,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      applicationId: FIXTURE_APPLICATION_ID,
      discarded: true,
    });
    expect(submitEvaluation).not.toHaveBeenCalled();
    expect(await insights.getById(insight.id)).toBeNull();
  });
});
