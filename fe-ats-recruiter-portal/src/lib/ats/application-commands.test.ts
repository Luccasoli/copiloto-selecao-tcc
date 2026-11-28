import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ApplicationDecisionDto,
  ApplicationDetailDto,
  ApplicationDto,
  ApplicationStatusChangeDto,
  MoveApplicationDto,
  StageTransitionDto,
} from "../api/applications";
import type { Application, Job, SectionKey, SectionState } from "./types";
import { createApplicationCommands } from "./application-commands";
import { applicationKeys, writeApplicationToCache } from "./application-queries";
import { candidateKeys } from "./candidate-queries";
import { writeJobToCache } from "./job-queries";

vi.mock("../api/applications", () => ({
  createApplication: vi.fn(),
  getApplication: vi.fn(),
  moveApplication: vi.fn(),
  hireApplication: vi.fn(),
  rejectApplication: vi.fn(),
  withdrawApplication: vi.fn(),
  reopenApplication: vi.fn(),
  submitEvaluation: vi.fn(),
}));

import {
  createApplication as createApplicationApi,
  getApplication as getApplicationApi,
  hireApplication as hireApplicationApi,
  moveApplication as moveApplicationApi,
  rejectApplication as rejectApplicationApi,
  reopenApplication as reopenApplicationApi,
  submitEvaluation as submitEvaluationApi,
  withdrawApplication as withdrawApplicationApi,
} from "../api/applications";
import type { EvaluationSubmitDto } from "../api/applications";

const createMock = vi.mocked(createApplicationApi);
const getMock = vi.mocked(getApplicationApi);
const moveMock = vi.mocked(moveApplicationApi);
const hireMock = vi.mocked(hireApplicationApi);
const rejectMock = vi.mocked(rejectApplicationApi);
const withdrawMock = vi.mocked(withdrawApplicationApi);
const reopenMock = vi.mocked(reopenApplicationApi);
const submitEvaluationMock = vi.mocked(submitEvaluationApi);

const ACTOR = "ada";

function emptySections(): Record<SectionKey, SectionState> {
  const incomplete = (): SectionState => ({ status: "incomplete", missingFields: [] });
  return {
    basics: incomplete(),
    role_details: incomplete(),
    location_work_mode: incomplete(),
    compensation: incomplete(),
    requisition: incomplete(),
    hiring_team: incomplete(),
    candidate_form: incomplete(),
    hiring_process: incomplete(),
    evaluation_rubric: incomplete(),
  };
}

function jobFixture(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    title: "Engineer",
    status: "open",
    screeningQuestions: [],
    stages: [
      { id: "stage-a", name: "Screen" },
      { id: "stage-b", name: "Interview" },
    ],
    criteria: [],
    jobSections: emptySections(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function applicationDto(overrides: Partial<ApplicationDto> = {}): ApplicationDto {
  return {
    id: "app-1",
    candidateId: "cand-1",
    jobId: "job-1",
    resumeSnapshot: "resume text",
    status: "active",
    currentStageId: "stage-a",
    screeningAnswers: [{ questionId: "q-1", text: "Yes" }],
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function applicationFixture(overrides: Partial<Application> = {}): Application {
  const dto = applicationDto();
  return {
    id: dto.id,
    candidateId: dto.candidateId,
    jobId: dto.jobId,
    resumeSnapshot: dto.resumeSnapshot,
    screeningAnswers: [{ questionId: "q-1", text: "Yes" }],
    status: dto.status,
    currentStageId: dto.currentStageId,
    stageTransitions: [],
    decisions: [],
    evaluations: [],
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    ...overrides,
  };
}

function detailDto(app: ApplicationDto = applicationDto()): ApplicationDetailDto {
  return {
    ...app,
    candidate: {
      id: "cand-1",
      name: "Ada",
      email: "ada@example.com",
      version: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    job: {
      id: "job-1",
      title: "Engineer",
      status: "open",
      version: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      screeningQuestions: [],
      hiringProcess: {
        stages: [
          { id: "stage-a", name: "Screen" },
          { id: "stage-b", name: "Interview" },
        ],
      },
      evaluationRubric: { stages: [] },
      jobSections: {},
    },
    stageTransitions: [],
    decisions: [],
    evaluations: [],
    interviews: [],
    notes: [],
  };
}

function decisionDto(
  kind: ApplicationDecisionDto["kind"],
  justification: string,
  overrides: Partial<ApplicationDecisionDto> = {},
): ApplicationDecisionDto {
  return {
    id: "dec-1",
    applicationId: "app-1",
    kind,
    justification,
    actorId: ACTOR,
    occurredAt: "2026-01-02T00:00:00.000Z",
    citedEvaluationIds: [],
    stageTransitionId: null,
    ...overrides,
  };
}

function statusChange(
  app: ApplicationDto,
  decision: ApplicationDecisionDto,
): ApplicationStatusChangeDto {
  return {
    id: decision.id,
    version: app.version,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    application: app,
    decision,
  };
}

describe("createApplicationCommands", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    createMock.mockReset();
    getMock.mockReset();
    moveMock.mockReset();
    hireMock.mockReset();
    rejectMock.mockReset();
    withdrawMock.mockReset();
    reopenMock.mockReset();
    submitEvaluationMock.mockReset();
  });

  it("createApplication refuses when Job is missing from cache", async () => {
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.createApplication({
      candidateId: "cand-1",
      jobId: "job-missing",
      resumeSnapshot: "resume",
      screeningAnswers: [],
    });

    expect(result).toEqual({ ok: false, error: "Vaga não encontrada." });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("createApplication refuses when Job is not open", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture({ status: "draft" }));
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });

    const result = await commands.createApplication({
      candidateId: "cand-1",
      jobId: "job-1",
      resumeSnapshot: "resume",
      screeningAnswers: [],
    });

    expect(result).toEqual({
      ok: false,
      error: "Só é possível criar inscrição em vaga aberta.",
    });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("createApplication refuses blank resume without calling API", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture());
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });

    const result = await commands.createApplication({
      candidateId: "cand-1",
      jobId: "job-1",
      resumeSnapshot: "   ",
      screeningAnswers: [],
    });

    expect(result).toEqual({ ok: false, error: "Snapshot do currículo é obrigatório." });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("createApplication writes detail cache, prepends catalog rows, and flags knockout", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture());
    const oldRow = {
      id: "app-old",
      candidateId: "cand-1",
      jobId: "job-1",
      status: "active" as const,
      currentStageId: "stage-a",
      currentStageName: "Screen",
      candidateName: "Ada",
      candidateEmail: "ada@example.com",
      jobTitle: "Engineer",
    };
    queryClient.setQueryData(applicationKeys.list(ACTOR, {}), [oldRow]);
    queryClient.setQueryData(applicationKeys.list(ACTOR, { jobId: "job-1" }), [oldRow]);
    queryClient.setQueryData(applicationKeys.list(ACTOR, { candidateId: "cand-1" }), []);
    queryClient.setQueryData(candidateKeys.list(ACTOR), [
      { id: "cand-1", name: "Ada", email: "ada@example.com", applicationCount: 0 },
    ]);

    const created = applicationDto({ id: "app-new", status: "rejected" });
    createMock.mockResolvedValue({
      ok: true,
      data: created,
      etag: '"application:app-new:1"',
      status: 201,
    });
    getMock.mockResolvedValue({
      ok: true,
      data: detailDto(created),
      etag: '"application:app-new:1"',
      status: 200,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.createApplication({
      candidateId: "cand-1",
      jobId: "job-1",
      resumeSnapshot: "  resume text  ",
      screeningAnswers: [{ questionId: "q-1", text: "Yes" }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.knockedOut).toBe(true);
    expect(result.application.id).toBe("app-new");
    expect(createMock).toHaveBeenCalledWith(ACTOR, {
      candidateId: "cand-1",
      jobId: "job-1",
      resumeSnapshot: "resume text",
      screeningAnswers: [{ questionId: "q-1", text: "Yes" }],
    });
    expect(getMock).toHaveBeenCalledWith(ACTOR, "app-new");
    expect(
      queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-new")),
    ).toMatchObject({ id: "app-new", status: "rejected" });
    const newRow = {
      id: "app-new",
      candidateId: "cand-1",
      jobId: "job-1",
      status: "rejected",
      currentStageId: "stage-a",
      currentStageName: "Screen",
      candidateName: "Ada",
      candidateEmail: "ada@example.com",
      jobTitle: "Engineer",
    };
    expect(queryClient.getQueryData(applicationKeys.list(ACTOR, {}))).toEqual([newRow, oldRow]);
    expect(queryClient.getQueryData(applicationKeys.list(ACTOR, { jobId: "job-1" }))).toEqual([
      newRow,
      oldRow,
    ]);
    expect(
      queryClient.getQueryData(applicationKeys.list(ACTOR, { candidateId: "cand-1" })),
    ).toEqual([newRow]);
    expect(queryClient.getQueryData(applicationKeys.existsForJob(ACTOR, "job-1"))).toBe(true);
    expect(queryClient.getQueryData(candidateKeys.list(ACTOR))).toEqual([
      { id: "cand-1", name: "Ada", email: "ada@example.com", applicationCount: 1 },
    ]);
  });

  it("moveApplicationStage refuses blank justification", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });

    const result = await commands.moveApplicationStage("app-1", {
      toStageId: "stage-b",
      justification: "  ",
    });

    expect(result).toEqual({ ok: false, error: "Justificativa é obrigatória." });
    expect(moveMock).not.toHaveBeenCalled();
  });

  it("moveApplicationStage merges transition into cache", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const transition: StageTransitionDto = {
      id: "tr-1",
      applicationId: "app-1",
      fromStageId: "stage-a",
      toStageId: "stage-b",
      actorId: ACTOR,
      occurredAt: "2026-01-02T00:00:00.000Z",
    };
    const decision = decisionDto("stage_move", "Ready for interview", {
      stageTransitionId: "tr-1",
    });
    const moved = applicationDto({ currentStageId: "stage-b", version: 2 });
    const payload: MoveApplicationDto = {
      id: "tr-1",
      version: 2,
      createdAt: moved.createdAt,
      updatedAt: moved.updatedAt,
      application: moved,
      stageTransition: transition,
      decision,
    };
    moveMock.mockResolvedValue({
      ok: true,
      data: payload,
      etag: '"application:app-1:2"',
      status: 200,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.moveApplicationStage("app-1", {
      toStageId: "stage-b",
      justification: "  Ready for interview  ",
    });

    expect(result.ok).toBe(true);
    expect(moveMock).toHaveBeenCalledWith(ACTOR, "app-1", {
      stageId: "stage-b",
      justification: "Ready for interview",
    });
    const cached = queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1"));
    expect(cached?.currentStageId).toBe("stage-b");
    expect(cached?.stageTransitions).toHaveLength(1);
    expect(cached?.stageTransitions[0]).toMatchObject({
      id: "tr-1",
      justification: "Ready for interview",
    });
    expect(cached?.decisions[0]).toMatchObject({ kind: "stage_move" });
  });

  it("hireApplication updates status and appends decision", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const hired = applicationDto({ status: "hired", version: 2 });
    hireMock.mockResolvedValue({
      ok: true,
      data: statusChange(hired, decisionDto("hire", "Offer accepted")),
      etag: '"application:app-1:2"',
      status: 200,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.hireApplication("app-1", { justification: "Offer accepted" });

    expect(result.ok).toBe(true);
    expect(hireMock).toHaveBeenCalledWith(ACTOR, "app-1", { justification: "Offer accepted" });
    expect(
      queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1")),
    ).toMatchObject({
      status: "hired",
      decisions: [expect.objectContaining({ kind: "hire", justification: "Offer accepted" })],
    });
  });

  it("rejectApplication refuses blank justification", async () => {
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.rejectApplication("app-1", { justification: "" });

    expect(result).toEqual({ ok: false, error: "Justificativa é obrigatória." });
    expect(rejectMock).not.toHaveBeenCalled();
  });

  it("rejectApplication updates cache from API", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const rejected = applicationDto({ status: "rejected", version: 2 });
    rejectMock.mockResolvedValue({
      ok: true,
      data: statusChange(rejected, decisionDto("reject", "Not a fit")),
      etag: '"application:app-1:2"',
      status: 200,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.rejectApplication("app-1", { justification: "Not a fit" });

    expect(result.ok).toBe(true);
    expect(
      queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1"))?.status,
    ).toBe("rejected");
  });

  it("withdrawApplication allows omitted justification", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const withdrawn = applicationDto({ status: "withdrawn", version: 2 });
    withdrawMock.mockResolvedValue({
      ok: true,
      data: statusChange(withdrawn, decisionDto("withdraw", "")),
      etag: '"application:app-1:2"',
      status: 200,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.withdrawApplication("app-1", {});

    expect(result.ok).toBe(true);
    expect(withdrawMock).toHaveBeenCalledWith(ACTOR, "app-1", {});
    expect(
      queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1"))?.status,
    ).toBe("withdrawn");
  });

  it("reopenApplication restores active status in cache", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture({ status: "rejected" }));
    const reopened = applicationDto({ status: "active", version: 3 });
    reopenMock.mockResolvedValue({
      ok: true,
      data: statusChange(reopened, decisionDto("reopen", "Reconsider")),
      etag: '"application:app-1:3"',
      status: 200,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.reopenApplication("app-1", { justification: "Reconsider" });

    expect(result.ok).toBe(true);
    expect(reopenMock).toHaveBeenCalledWith(ACTOR, "app-1", { justification: "Reconsider" });
    expect(
      queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1"))?.status,
    ).toBe("active");
  });

  it("submitEvaluation refuses blank evidence without calling API", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });

    const result = await commands.submitEvaluation("app-1", {
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "   " }],
    });

    expect(result).toEqual({ ok: false, error: "Evidência é obrigatória em cada critério." });
    expect(submitEvaluationMock).not.toHaveBeenCalled();
  });

  it("submitEvaluation refuses when application is missing from cache", async () => {
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });

    const result = await commands.submitEvaluation("app-1", {
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
    });

    expect(result).toEqual({
      ok: false,
      error: "Inscrição não carregada. Recarregue e tente de novo.",
    });
    expect(submitEvaluationMock).not.toHaveBeenCalled();
  });

  it("submitEvaluation refuses non-active applications without calling API", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture({ status: "hired" }));
    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });

    const result = await commands.submitEvaluation("app-1", {
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
    });

    expect(result).toEqual({
      ok: false,
      error: "A inscrição precisa estar ativa para esta ação.",
    });
    expect(submitEvaluationMock).not.toHaveBeenCalled();
  });

  it("submitEvaluation merges evaluation into cache", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const app = applicationDto();
    const payload: EvaluationSubmitDto = {
      id: "eval-1",
      version: 1,
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
      applicationId: "app-1",
      stageId: "stage-a",
      actorId: ACTOR,
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "  Solid design  " }],
      supersedesEvaluationId: null,
      recordedAt: "2026-01-03T00:00:00.000Z",
      application: app,
    };
    submitEvaluationMock.mockResolvedValue({
      ok: true,
      data: payload,
      etag: '"application:app-1:1"',
      status: 201,
    });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const result = await commands.submitEvaluation("app-1", {
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "  Solid design  " }],
      supersedesEvaluationId: undefined,
    });

    expect(result.ok).toBe(true);
    expect(submitEvaluationMock).toHaveBeenCalledWith(ACTOR, "app-1", {
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid design" }],
    });
    const cached = queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1"));
    expect(cached?.evaluations).toEqual([
      {
        id: "eval-1",
        stageId: "stage-a",
        actorId: ACTOR,
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 4, evidence: "  Solid design  " }],
        supersedesEvaluationId: null,
        recordedAt: "2026-01-03T00:00:00.000Z",
      },
    ]);
  });

  it("submitEvaluation merges against freshest cache under concurrent writes", async () => {
    writeApplicationToCache(queryClient, ACTOR, applicationFixture());
    const app = applicationDto();
    let resolveFirst!: (value: {
      ok: true;
      data: EvaluationSubmitDto;
      etag: string;
      status: number;
    }) => void;
    const firstPending = new Promise<{
      ok: true;
      data: EvaluationSubmitDto;
      etag: string;
      status: number;
    }>((resolve) => {
      resolveFirst = resolve;
    });

    submitEvaluationMock
      .mockImplementationOnce(() => firstPending)
      .mockResolvedValueOnce({
        ok: true,
        data: {
          id: "eval-b",
          version: 1,
          createdAt: app.createdAt,
          updatedAt: app.updatedAt,
          applicationId: "app-1",
          stageId: "stage-a",
          actorId: ACTOR,
          recommendation: "no",
          responses: [{ criterionId: "crit-1", score: 2, evidence: "Weak" }],
          supersedesEvaluationId: null,
          recordedAt: "2026-01-03T01:00:00.000Z",
          application: app,
        },
        etag: '"application:app-1:1"',
        status: 201,
      });

    const commands = createApplicationCommands({ queryClient, actorId: ACTOR });
    const first = commands.submitEvaluation("app-1", {
      recommendation: "yes",
      responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
    });
    const second = await commands.submitEvaluation("app-1", {
      recommendation: "no",
      responses: [{ criterionId: "crit-1", score: 2, evidence: "Weak" }],
    });
    expect(second.ok).toBe(true);

    resolveFirst({
      ok: true,
      data: {
        id: "eval-a",
        version: 1,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
        applicationId: "app-1",
        stageId: "stage-a",
        actorId: ACTOR,
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
        supersedesEvaluationId: null,
        recordedAt: "2026-01-03T00:30:00.000Z",
        application: app,
      },
      etag: '"application:app-1:1"',
      status: 201,
    });
    const firstResult = await first;
    expect(firstResult.ok).toBe(true);

    const cached = queryClient.getQueryData<Application>(applicationKeys.detail(ACTOR, "app-1"));
    expect(cached?.evaluations.map((e) => e.id).sort()).toEqual(["eval-a", "eval-b"]);
  });
});
