import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobDto } from "../api/jobs";
import type { Job, SectionKey, SectionState } from "./types";
import { applicationKeys } from "./application-queries";
import { createJobCommands } from "./job-commands";
import { jobKeys, writeJobToCache } from "./job-queries";

vi.mock("../api/jobs", () => ({
  createJob: vi.fn(),
  updateJobSection: vi.fn(),
  openJob: vi.fn(),
  closeJob: vi.fn(),
  reopenJob: vi.fn(),
  listJobs: vi.fn(),
  getJob: vi.fn(),
}));

import {
  closeJob as closeJobApi,
  createJob as createJobApi,
  openJob as openJobApi,
  reopenJob as reopenJobApi,
  updateJobSection as updateJobSectionApi,
} from "../api/jobs";

const createJobMock = vi.mocked(createJobApi);
const updateJobSectionMock = vi.mocked(updateJobSectionApi);
const openJobMock = vi.mocked(openJobApi);
const closeJobMock = vi.mocked(closeJobApi);
const reopenJobMock = vi.mocked(reopenJobApi);

const ACTOR = "actor-ada";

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
    status: "draft",
    screeningQuestions: [],
    stages: [{ id: "stage-a", name: "Screen" }],
    criteria: [],
    jobSections: emptySections(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function dtoFromJob(job: Job, version = 1): JobDto {
  return {
    id: job.id,
    title: job.title,
    status: job.status,
    version,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    department: job.department,
    screeningQuestions: job.screeningQuestions,
    hiringProcess: { stages: job.stages },
    evaluationRubric: {
      stages: job.stages.map((s) => ({
        stageId: s.id,
        criteria: job.criteria
          .filter((c) => c.stageId === s.id)
          .map((c) => ({ id: c.id, name: c.name, description: c.description })),
      })),
    },
    jobSections: job.jobSections,
  };
}

describe("createJobCommands", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    createJobMock.mockReset();
    updateJobSectionMock.mockReset();
    openJobMock.mockReset();
    closeJobMock.mockReset();
    reopenJobMock.mockReset();
  });

  it("createJob writes detail cache and prepends list id", async () => {
    const created = jobFixture({ id: "job-new", title: "New Role" });
    createJobMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(created),
      etag: '"job:job-new:1"',
      status: 201,
    });
    queryClient.setQueryData(jobKeys.list(ACTOR), [
      { id: "job-old", title: "Old", status: "draft", jobSections: emptySections() },
    ]);

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const job = await commands.createJob("  New Role  ");

    expect(createJobMock).toHaveBeenCalledWith(ACTOR, "New Role");
    expect(job.id).toBe("job-new");
    expect(queryClient.getQueryData(jobKeys.detail(ACTOR, "job-new"))).toMatchObject({
      id: "job-new",
      title: "New Role",
    });
    expect(queryClient.getQueryData(jobKeys.list(ACTOR))).toMatchObject([
      { id: "job-new", title: "New Role", status: "draft" },
      { id: "job-old", title: "Old", status: "draft" },
    ]);
  });

  it("updateJob persists section body via updateJobSection and refreshes cache", async () => {
    const current = jobFixture({
      title: "Engineer",
      department: "Eng",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    });
    writeJobToCache(queryClient, ACTOR, current);

    const updated = jobFixture({
      ...current,
      title: "Senior Engineer",
      department: "Eng",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    });
    updateJobSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(updated, 2),
      etag: '"job:job-1:2"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.updateJob("job-1", { title: "Senior Engineer" });

    expect(updateJobSectionMock).toHaveBeenCalledWith(ACTOR, "job-1", "basics", {
      title: "Senior Engineer",
      department: "Eng",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    });
    expect(result?.title).toBe("Senior Engineer");
    expect(queryClient.getQueryData<Job>(jobKeys.detail(ACTOR, "job-1"))?.title).toBe(
      "Senior Engineer",
    );
  });

  it("updateJob basics keeps cached fields when form patch sends undefined empties", async () => {
    const current = jobFixture({
      title: "Engineer",
      department: "Physics",
      employmentType: "full_time",
      seniority: "senior",
      headcount: 2,
    });
    writeJobToCache(queryClient, ACTOR, current);

    updateJobSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob({ ...current, title: "sssfdfd" }, 2),
      etag: '"job:job-1:2"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    // Mirrors SectionEditor submit: empty strings coerced with `|| undefined`.
    await commands.updateJob("job-1", {
      title: "sssfdfd",
      department: undefined,
      employmentType: undefined,
      seniority: undefined,
      headcount: 1,
    });

    expect(updateJobSectionMock).toHaveBeenCalledWith(ACTOR, "job-1", "basics", {
      title: "sssfdfd",
      department: "Physics",
      employmentType: "full_time",
      seniority: "senior",
      headcount: 1,
    });
  });

  it("freezes hiring_process mutations when Job has Applications", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture());
    queryClient.setQueryData(applicationKeys.existsForJob(ACTOR, "job-1"), true);

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.addStage("job-1", "Onsite");

    expect(result).toEqual({
      ok: false,
      error: "Processo seletivo e rubrica de avaliação estão congelados após a primeira inscrição.",
    });
    expect(updateJobSectionMock).not.toHaveBeenCalled();
  });

  it("addScreeningQuestion persists candidate_form and refreshes cache", async () => {
    const current = jobFixture();
    writeJobToCache(queryClient, ACTOR, current);

    const withQuestion = jobFixture({
      screeningQuestions: [
        {
          id: "q-1",
          prompt: "Por que você?",
          position: 0,
          kind: "free_text",
        },
      ],
    });
    updateJobSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(withQuestion, 2),
      etag: '"job:job-1:2"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.addScreeningQuestion("job-1", {
      prompt: "Por que você?",
      kind: "free_text",
    });

    expect(result).toEqual({ ok: true });
    expect(updateJobSectionMock).toHaveBeenCalledWith(
      ACTOR,
      "job-1",
      "candidate_form",
      expect.objectContaining({
        screeningQuestions: [
          expect.objectContaining({ prompt: "Por que você?", kind: "free_text" }),
        ],
      }),
    );
    expect(
      queryClient.getQueryData<Job>(jobKeys.detail(ACTOR, "job-1"))?.screeningQuestions,
    ).toEqual(withQuestion.screeningQuestions);
  });

  it("addStage persists hiring_process when Job has no Applications", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture());

    const updated = jobFixture({
      stages: [
        { id: "stage-a", name: "Screen" },
        { id: "stage-b", name: "Onsite" },
      ],
    });
    updateJobSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(updated, 2),
      etag: '"job:job-1:2"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.addStage("job-1", "  Onsite  ");

    expect(result).toEqual({ ok: true });
    expect(updateJobSectionMock).toHaveBeenCalledWith(
      ACTOR,
      "job-1",
      "hiring_process",
      expect.objectContaining({
        stages: expect.arrayContaining([
          expect.objectContaining({ id: "stage-a", name: "Screen" }),
          expect.objectContaining({ name: "Onsite" }),
        ]),
      }),
    );
    expect(queryClient.getQueryData<Job>(jobKeys.detail(ACTOR, "job-1"))?.stages).toEqual(
      updated.stages,
    );
  });

  it("addCriterion persists evaluation_rubric for an existing Stage", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture());

    const updated = jobFixture({
      criteria: [
        {
          id: "crit-1",
          name: "Comms",
          description: "Clear writing",
          stageId: "stage-a",
        },
      ],
    });
    updateJobSectionMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(updated, 2),
      etag: '"job:job-1:2"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.addCriterion("job-1", {
      name: "Comms",
      description: "Clear writing",
      stageId: "stage-a",
    });

    expect(result).toEqual({ ok: true });
    expect(updateJobSectionMock).toHaveBeenCalledWith(
      ACTOR,
      "job-1",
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

  it("removeCriterion is frozen when Job has Applications", async () => {
    writeJobToCache(
      queryClient,
      ACTOR,
      jobFixture({
        criteria: [{ id: "crit-1", name: "Comms", description: "Clear", stageId: "stage-a" }],
      }),
    );
    queryClient.setQueryData(applicationKeys.existsForJob(ACTOR, "job-1"), true);

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.removeCriterion("job-1", "crit-1");

    expect(result).toEqual({
      ok: false,
      error: "Processo seletivo e rubrica de avaliação estão congelados após a primeira inscrição.",
    });
    expect(updateJobSectionMock).not.toHaveBeenCalled();
  });

  it("openJob updates cache status from API response", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture({ status: "draft" }));
    openJobMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(jobFixture({ status: "open" }), 2),
      etag: '"job:job-1:2"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.openJob("job-1");

    expect(result).toEqual({ ok: true });
    expect(openJobMock).toHaveBeenCalledWith(ACTOR, "job-1");
    expect(queryClient.getQueryData<Job>(jobKeys.detail(ACTOR, "job-1"))?.status).toBe("open");
  });

  it("openJob refuses closed Jobs without calling the API", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture({ status: "closed" }));

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    const result = await commands.openJob("job-1");

    expect(result).toEqual({
      ok: false,
      error: "Use Reabrir para uma vaga fechada.",
    });
    expect(openJobMock).not.toHaveBeenCalled();
  });

  it("closeJob and reopenJob refresh cache from API", async () => {
    writeJobToCache(queryClient, ACTOR, jobFixture({ status: "open" }));
    closeJobMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(jobFixture({ status: "closed" }), 2),
      etag: '"job:job-1:2"',
      status: 200,
    });
    reopenJobMock.mockResolvedValue({
      ok: true,
      data: dtoFromJob(jobFixture({ status: "open" }), 3),
      etag: '"job:job-1:3"',
      status: 200,
    });

    const commands = createJobCommands({
      queryClient,
      actorId: ACTOR,
    });

    expect(await commands.closeJob("job-1")).toEqual({ ok: true });
    expect(queryClient.getQueryData<Job>(jobKeys.detail(ACTOR, "job-1"))?.status).toBe("closed");

    expect(await commands.reopenJob("job-1")).toEqual({ ok: true });
    expect(queryClient.getQueryData<Job>(jobKeys.detail(ACTOR, "job-1"))?.status).toBe("open");
  });
});
