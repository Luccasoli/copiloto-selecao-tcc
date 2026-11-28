import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobTemplateDto } from "../api/job-templates";
import type { JobTemplate, SectionKey, SectionState } from "./types";
import { createTemplateCommands } from "./template-commands";
import { jobKeys } from "./job-queries";
import { templateKeys, writeTemplateToCache } from "./template-queries";

vi.mock("../api/job-templates", () => ({
  createJobTemplate: vi.fn(),
  createJobTemplateFromJob: vi.fn(),
  updateJobTemplateSection: vi.fn(),
  createJobFromTemplate: vi.fn(),
  duplicateJob: vi.fn(),
  listJobTemplates: vi.fn(),
  getJobTemplate: vi.fn(),
}));

import {
  createJobFromTemplate as createJobFromTemplateApi,
  createJobTemplate as createJobTemplateApi,
  createJobTemplateFromJob as createJobTemplateFromJobApi,
  duplicateJob as duplicateJobApi,
  updateJobTemplateSection as updateJobTemplateSectionApi,
} from "../api/job-templates";

const createTemplateMock = vi.mocked(createJobTemplateApi);
const createFromJobMock = vi.mocked(createJobTemplateFromJobApi);
const updateSectionMock = vi.mocked(updateJobTemplateSectionApi);
const createFromTemplateMock = vi.mocked(createJobFromTemplateApi);
const duplicateJobMock = vi.mocked(duplicateJobApi);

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

function templateFixture(overrides: Partial<JobTemplate> = {}): JobTemplate {
  return {
    id: "tpl-1",
    name: "Blueprint",
    screeningQuestions: [],
    stages: [{ id: "stage-a", name: "Screen" }],
    criteria: [],
    jobSections: emptySections(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function dtoFromTemplate(template: JobTemplate, version = 1): JobTemplateDto {
  return {
    id: template.id,
    name: template.name,
    version,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
    title: template.title ?? null,
    department: template.department ?? null,
    employmentType: template.employmentType ?? null,
    seniority: template.seniority ?? null,
    headcount: template.headcount ?? null,
    screeningQuestions: template.screeningQuestions,
    hiringProcess: { stages: template.stages },
    evaluationRubric: {
      stages: template.stages.map((s) => ({
        stageId: s.id,
        criteria: template.criteria
          .filter((c) => c.stageId === s.id)
          .map((c) => ({ id: c.id, name: c.name, description: c.description })),
      })),
    },
    jobSections: template.jobSections,
  };
}

describe("createTemplateCommands", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    createTemplateMock.mockReset();
    createFromJobMock.mockReset();
    updateSectionMock.mockReset();
    createFromTemplateMock.mockReset();
    duplicateJobMock.mockReset();
  });

  it("createJobTemplate writes detail cache and prepends list id", async () => {
    const created = templateFixture({ id: "tpl-new", name: "New Blueprint" });
    createTemplateMock.mockResolvedValue({
      ok: true,
      data: dtoFromTemplate(created),
      etag: '"job-template:tpl-new:1"',
      status: 201,
    });
    queryClient.setQueryData(templateKeys.list(ACTOR), [
      { id: "tpl-old", name: "Old", jobSections: emptySections() },
    ]);

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const template = await commands.createJobTemplate({ name: "  New Blueprint  " });

    expect(createTemplateMock).toHaveBeenCalledWith(ACTOR, "New Blueprint");
    expect(template.id).toBe("tpl-new");
    expect(queryClient.getQueryData(templateKeys.detail(ACTOR, "tpl-new"))).toMatchObject({
      id: "tpl-new",
      name: "New Blueprint",
    });
    expect(queryClient.getQueryData(templateKeys.list(ACTOR))).toMatchObject([
      { id: "tpl-new", name: "New Blueprint" },
      { id: "tpl-old", name: "Old" },
    ]);
  });

  it("updateTemplate persists basics with catalog name as title fallback", async () => {
    const current = templateFixture({
      name: "Blueprint",
      department: "Eng",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    });
    writeTemplateToCache(queryClient, ACTOR, current);

    updateSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromTemplate({ ...current, department: "Physics", title: "Blueprint" }, 2),
      etag: '"job-template:tpl-1:2"',
      status: 200,
    });

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    await commands.updateTemplate("tpl-1", { department: "Physics" });

    expect(updateSectionMock).toHaveBeenCalledWith(ACTOR, "tpl-1", "basics", {
      title: "Blueprint",
      department: "Physics",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    });
  });

  it("createJobFromTemplate writes Job cache and prepends job list id", async () => {
    createFromTemplateMock.mockResolvedValue({
      ok: true,
      data: {
        id: "job-new",
        title: "Staff Engineer",
        status: "draft",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        screeningQuestions: [],
        hiringProcess: { stages: [] },
        evaluationRubric: { stages: [] },
        jobSections: emptySections(),
      },
      etag: '"job:job-new:1"',
      status: 201,
    });
    queryClient.setQueryData(jobKeys.list(ACTOR), [
      { id: "job-old", title: "Old", status: "draft", jobSections: emptySections() },
    ]);

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.createJobFromTemplate({
      templateId: "tpl-1",
      title: "  Staff Engineer  ",
    });

    expect(result.ok).toBe(true);
    expect(createFromTemplateMock).toHaveBeenCalledWith(ACTOR, {
      templateId: "tpl-1",
      title: "Staff Engineer",
    });
    expect(queryClient.getQueryData(jobKeys.detail(ACTOR, "job-new"))).toMatchObject({
      id: "job-new",
      title: "Staff Engineer",
    });
    expect(queryClient.getQueryData(jobKeys.list(ACTOR))).toMatchObject([
      { id: "job-new", title: "Staff Engineer", status: "draft" },
      { id: "job-old", title: "Old", status: "draft" },
    ]);
  });

  it("duplicateJob writes Job cache", async () => {
    duplicateJobMock.mockResolvedValue({
      ok: true,
      data: {
        id: "job-dup",
        title: "Copy",
        status: "draft",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        screeningQuestions: [],
        hiringProcess: { stages: [] },
        evaluationRubric: { stages: [] },
        jobSections: emptySections(),
      },
      etag: '"job:job-dup:1"',
      status: 201,
    });

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.duplicateJob({ jobId: "job-1", title: "Copy" });

    expect(result.ok).toBe(true);
    expect(duplicateJobMock).toHaveBeenCalledWith(ACTOR, "job-1", "Copy");
    expect(queryClient.getQueryData(jobKeys.detail(ACTOR, "job-dup"))).toMatchObject({
      id: "job-dup",
      title: "Copy",
    });
  });

  it("createJobTemplateFromJob writes template cache", async () => {
    createFromJobMock.mockResolvedValue({
      ok: true,
      data: dtoFromTemplate(templateFixture({ id: "tpl-from-job", name: "From Job" })),
      etag: '"job-template:tpl-from-job:1"',
      status: 201,
    });

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.createJobTemplateFromJob({
      jobId: "job-1",
      name: "From Job",
    });

    expect(result.ok).toBe(true);
    expect(createFromJobMock).toHaveBeenCalledWith(ACTOR, {
      jobId: "job-1",
      name: "From Job",
    });
    expect(queryClient.getQueryData(templateKeys.detail(ACTOR, "tpl-from-job"))).toMatchObject({
      id: "tpl-from-job",
      name: "From Job",
    });
  });

  it("addTemplateScreeningQuestion persists candidate_form and refreshes cache", async () => {
    writeTemplateToCache(queryClient, ACTOR, templateFixture());
    const withQuestion = templateFixture({
      screeningQuestions: [
        {
          id: "q-1",
          prompt: "Por que você?",
          position: 0,
          kind: "free_text",
        },
      ],
    });
    updateSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromTemplate(withQuestion, 2),
      etag: '"job-template:tpl-1:2"',
      status: 200,
    });

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.addTemplateScreeningQuestion("tpl-1", {
      prompt: "Por que você?",
      kind: "free_text",
    });

    expect(result).toEqual({ ok: true });
    expect(updateSectionMock).toHaveBeenCalledWith(
      ACTOR,
      "tpl-1",
      "candidate_form",
      expect.objectContaining({
        screeningQuestions: [
          expect.objectContaining({ prompt: "Por que você?", kind: "free_text" }),
        ],
      }),
    );
    expect(
      queryClient.getQueryData<JobTemplate>(templateKeys.detail(ACTOR, "tpl-1"))
        ?.screeningQuestions,
    ).toEqual(withQuestion.screeningQuestions);
  });

  it("addTemplateStage persists hiring_process", async () => {
    writeTemplateToCache(queryClient, ACTOR, templateFixture());
    const updated = templateFixture({
      stages: [
        { id: "stage-a", name: "Screen" },
        { id: "stage-b", name: "Onsite" },
      ],
    });
    updateSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromTemplate(updated, 2),
      etag: '"job-template:tpl-1:2"',
      status: 200,
    });

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.addTemplateStage("tpl-1", "  Onsite  ");

    expect(result).toEqual({ ok: true });
    expect(updateSectionMock).toHaveBeenCalledWith(
      ACTOR,
      "tpl-1",
      "hiring_process",
      expect.objectContaining({
        stages: expect.arrayContaining([
          expect.objectContaining({ id: "stage-a", name: "Screen" }),
          expect.objectContaining({ name: "Onsite" }),
        ]),
      }),
    );
    expect(
      queryClient.getQueryData<JobTemplate>(templateKeys.detail(ACTOR, "tpl-1"))?.stages,
    ).toEqual(updated.stages);
  });

  it("addTemplateStage refuses duplicate stage names without calling API", async () => {
    writeTemplateToCache(queryClient, ACTOR, templateFixture());
    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });

    const result = await commands.addTemplateStage("tpl-1", "screen");

    expect(result).toEqual({ ok: false, error: "Já existe uma etapa com esse nome." });
    expect(updateSectionMock).not.toHaveBeenCalled();
  });

  it("addTemplateCriterion persists evaluation_rubric for an existing Stage", async () => {
    writeTemplateToCache(queryClient, ACTOR, templateFixture());
    const updated = templateFixture({
      criteria: [
        {
          id: "crit-1",
          name: "Comms",
          description: "Clear writing",
          stageId: "stage-a",
        },
      ],
    });
    updateSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromTemplate(updated, 2),
      etag: '"job-template:tpl-1:2"',
      status: 200,
    });

    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.addTemplateCriterion("tpl-1", {
      name: "Comms",
      description: "Clear writing",
      stageId: "stage-a",
    });

    expect(result).toEqual({ ok: true });
    expect(updateSectionMock).toHaveBeenCalledWith(
      ACTOR,
      "tpl-1",
      "evaluation_rubric",
      expect.objectContaining({
        stages: [
          {
            stageId: "stage-a",
            criteria: [expect.objectContaining({ name: "Comms", description: "Clear writing" })],
          },
        ],
      }),
    );
  });

  it("removeTemplateStage refuses when Criterion is linked", async () => {
    writeTemplateToCache(
      queryClient,
      ACTOR,
      templateFixture({
        criteria: [{ id: "crit-1", name: "Comms", description: "Clear", stageId: "stage-a" }],
      }),
    );
    const commands = createTemplateCommands({ queryClient, actorId: ACTOR });

    const result = await commands.removeTemplateStage("tpl-1", "stage-a");

    expect(result).toEqual({
      ok: false,
      error: "Não é possível remover: 1 critério(s) ligado(s) a esta etapa.",
    });
    expect(updateSectionMock).not.toHaveBeenCalled();
  });
});
