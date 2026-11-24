import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/applications", () => ({
  listApplications: vi.fn(),
  getApplication: vi.fn(),
}));

import { getApplication, listApplications } from "../api/applications";
import type { ApplicationCatalogDto } from "../api/applications";
import { mapApplicationCatalogDto } from "../api/application-mapper";
import { applicationKeys, ensureApplicationsList } from "./application-queries";

const listApplicationsMock = vi.mocked(listApplications);
const getApplicationMock = vi.mocked(getApplication);

const ACTOR = "actor-ada";

function catalogDto(overrides: Partial<ApplicationCatalogDto> = {}): ApplicationCatalogDto {
  return {
    id: "app-1",
    candidateId: "cand-1",
    jobId: "job-1",
    status: "active",
    currentStageId: "stage-1",
    currentStageName: "Screening",
    candidateName: "Ada",
    candidateEmail: "ada@example.com",
    jobTitle: "Engineer",
    ...overrides,
  };
}

describe("ensureApplicationsList", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    listApplicationsMock.mockReset();
    getApplicationMock.mockReset();
  });

  it("loads the catalog projection once and does not fetch Application details", async () => {
    const dtos = [
      catalogDto({ id: "app-a", candidateName: "A" }),
      catalogDto({ id: "app-b", candidateName: "B" }),
    ];
    listApplicationsMock.mockResolvedValue({
      ok: true,
      data: dtos,
      etag: null,
      status: 200,
    });

    const result = await ensureApplicationsList(queryClient, ACTOR);

    expect(result).toEqual(dtos.map(mapApplicationCatalogDto));
    expect(listApplicationsMock).toHaveBeenCalledTimes(1);
    expect(listApplicationsMock).toHaveBeenCalledWith(ACTOR, {});
    expect(getApplicationMock).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(applicationKeys.list(ACTOR))).toEqual(
      dtos.map(mapApplicationCatalogDto),
    );
  });
});
