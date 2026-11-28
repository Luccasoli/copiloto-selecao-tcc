import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/jobs", () => ({
  listJobs: vi.fn(),
  getJob: vi.fn(),
}));

import { getJob, listJobs } from "../api/jobs";
import type { JobCatalogDto } from "../api/jobs";
import { ensureJobsList, jobKeys } from "./job-queries";
import { mapJobCatalogDto } from "../api/job-mapper";

const listJobsMock = vi.mocked(listJobs);
const getJobMock = vi.mocked(getJob);

const ACTOR = "actor-ada";

function catalogDto(overrides: Partial<JobCatalogDto> = {}): JobCatalogDto {
  return {
    id: "job-1",
    title: "Engineer",
    status: "draft",
    department: null,
    applicationCount: 0,
    jobSections: {
      basics: { status: "incomplete", missingFields: ["department"] },
      role_details: { status: "incomplete", missingFields: [] },
      location_work_mode: { status: "incomplete", missingFields: [] },
      compensation: { status: "incomplete", missingFields: [] },
      requisition: { status: "incomplete", missingFields: [] },
      hiring_team: { status: "incomplete", missingFields: [] },
      candidate_form: { status: "complete", missingFields: [] },
      hiring_process: { status: "complete", missingFields: [] },
      evaluation_rubric: { status: "incomplete", missingFields: [] },
    },
    ...overrides,
  };
}

describe("ensureJobsList", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    listJobsMock.mockReset();
    getJobMock.mockReset();
  });

  it("loads the catalog projection once and does not fetch Job details", async () => {
    const dtos = [catalogDto({ id: "job-a", title: "A" }), catalogDto({ id: "job-b", title: "B" })];
    listJobsMock.mockResolvedValue({
      ok: true,
      data: dtos,
      etag: null,
      status: 200,
    });

    const result = await ensureJobsList(queryClient, ACTOR);

    expect(result).toEqual(dtos.map(mapJobCatalogDto));
    expect(listJobsMock).toHaveBeenCalledTimes(1);
    expect(listJobsMock).toHaveBeenCalledWith(ACTOR);
    expect(getJobMock).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(jobKeys.list(ACTOR))).toEqual(dtos.map(mapJobCatalogDto));
  });
});
