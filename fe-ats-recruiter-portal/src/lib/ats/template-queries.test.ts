import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/job-templates", () => ({
  listJobTemplates: vi.fn(),
  getJobTemplate: vi.fn(),
}));

import { getJobTemplate, listJobTemplates } from "../api/job-templates";
import type { JobTemplateCatalogDto } from "../api/job-templates";
import { mapJobTemplateCatalogDto } from "../api/template-mapper";
import { ensureTemplatesList, templateKeys } from "./template-queries";

const listJobTemplatesMock = vi.mocked(listJobTemplates);
const getJobTemplateMock = vi.mocked(getJobTemplate);

const ACTOR = "actor-ada";

function catalogDto(overrides: Partial<JobTemplateCatalogDto> = {}): JobTemplateCatalogDto {
  return {
    id: "tpl-1",
    name: "Faculty Blueprint",
    title: null,
    department: null,
    jobSections: {
      basics: { status: "incomplete", missingFields: ["title"] },
      role_details: { status: "incomplete", missingFields: [] },
      location_work_mode: { status: "incomplete", missingFields: [] },
      compensation: { status: "incomplete", missingFields: [] },
      requisition: { status: "incomplete", missingFields: [] },
      hiring_team: { status: "incomplete", missingFields: [] },
      candidate_form: { status: "complete", missingFields: [] },
      hiring_process: { status: "incomplete", missingFields: [] },
      evaluation_rubric: { status: "incomplete", missingFields: [] },
    },
    ...overrides,
  };
}

describe("ensureTemplatesList", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    listJobTemplatesMock.mockReset();
    getJobTemplateMock.mockReset();
  });

  it("loads the catalog projection once and does not fetch template details", async () => {
    const dtos = [catalogDto({ id: "tpl-a" }), catalogDto({ id: "tpl-b", name: "B" })];
    listJobTemplatesMock.mockResolvedValue({
      ok: true,
      data: dtos,
      etag: null,
      status: 200,
    });

    const result = await ensureTemplatesList(queryClient, ACTOR);

    expect(result).toEqual(dtos.map(mapJobTemplateCatalogDto));
    expect(listJobTemplatesMock).toHaveBeenCalledTimes(1);
    expect(getJobTemplateMock).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(templateKeys.list(ACTOR))).toEqual(
      dtos.map(mapJobTemplateCatalogDto),
    );
  });
});
