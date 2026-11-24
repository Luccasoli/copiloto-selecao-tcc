import { describe, expect, it } from "vitest";
import { groupApplicationsByStage } from "./group-applications-by-stage";
import type { ApplicationCatalogItem, Stage } from "./types";

function app(
  overrides: Partial<ApplicationCatalogItem> & Pick<ApplicationCatalogItem, "id" | "currentStageId">,
): ApplicationCatalogItem {
  return {
    candidateId: "c1",
    jobId: "j1",
    status: "active",
    currentStageName: "—",
    candidateName: "Candidate",
    candidateEmail: "c@example.com",
    jobTitle: "Job",
    ...overrides,
  };
}

describe("groupApplicationsByStage", () => {
  const stages: Stage[] = [
    { id: "s1", name: "Screening" },
    { id: "s2", name: "Interview" },
    { id: "s3", name: "Offer" },
  ];

  it("returns columns in hiring-process order with empty cards when there are no applications", () => {
    expect(groupApplicationsByStage(stages, [])).toEqual([
      { stage: stages[0], applications: [] },
      { stage: stages[1], applications: [] },
      { stage: stages[2], applications: [] },
    ]);
  });

  it("places each application in its current stage column", () => {
    const apps = [
      app({ id: "a1", currentStageId: "s2", candidateName: "Bob", currentStageName: "Interview" }),
      app({ id: "a2", currentStageId: "s1", candidateName: "Ada", currentStageName: "Screening" }),
      app({ id: "a3", currentStageId: "s2", candidateName: "Cara", currentStageName: "Interview" }),
    ];

    expect(groupApplicationsByStage(stages, apps)).toEqual([
      { stage: stages[0], applications: [apps[1]] },
      { stage: stages[1], applications: [apps[0], apps[2]] },
      { stage: stages[2], applications: [] },
    ]);
  });

  it("appends a Sem etapa column only when applications have an unknown stage id", () => {
    const orphan = app({
      id: "a9",
      currentStageId: "gone",
      candidateName: "Orphan",
      currentStageName: "Gone",
    });

    expect(groupApplicationsByStage(stages, [orphan])).toEqual([
      { stage: stages[0], applications: [] },
      { stage: stages[1], applications: [] },
      { stage: stages[2], applications: [] },
      { stage: { id: "__unassigned__", name: "Sem etapa" }, applications: [orphan] },
    ]);
  });
});
