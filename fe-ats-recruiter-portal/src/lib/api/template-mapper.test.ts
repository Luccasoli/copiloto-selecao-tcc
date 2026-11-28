import { describe, expect, it } from "vitest";
import { inferTemplateSectionKey, sectionBodyFromTemplate } from "./template-mapper";
import type { JobTemplate, SectionKey, SectionState } from "../ats/types";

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

function baseTemplate(overrides: Partial<JobTemplate> = {}): JobTemplate {
  return {
    id: "tpl-1",
    name: "Staff Blueprint",
    screeningQuestions: [],
    stages: [],
    criteria: [],
    jobSections: emptySections(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("sectionBodyFromTemplate", () => {
  it("basics uses catalog name as title when blueprint title is absent", () => {
    const template = baseTemplate({
      department: "Eng",
      employmentType: "full_time",
      seniority: "staff",
      headcount: 1,
    });

    expect(sectionBodyFromTemplate("basics", template)).toEqual({
      title: "Staff Blueprint",
      department: "Eng",
      employmentType: "full_time",
      seniority: "staff",
      headcount: 1,
    });
  });

  it("requisition and hiring_team use placeholders when instance fields are absent", () => {
    const template = baseTemplate({
      businessJustification: "Growth",
      costCenter: "CC-1",
      backupRecruiterNote: "Ben covers",
    });

    expect(sectionBodyFromTemplate("requisition", template)).toEqual({
      businessJustification: "Growth",
      targetHireDate: "2099-12-31",
      costCenter: "CC-1",
    });
    expect(sectionBodyFromTemplate("hiring_team", template)).toEqual({
      hiringManagerName: "TBD",
      backupRecruiterNote: "Ben covers",
    });
  });

  it("omits Screening Question id but keeps option ids on candidate_form", () => {
    const template = baseTemplate({
      screeningQuestions: [
        {
          id: "q-1",
          prompt: "Tem visto?",
          position: 0,
          kind: "single_choice",
          options: [
            { id: "opt-a", label: "Sim" },
            { id: "opt-b", label: "Não" },
          ],
          eliminatory: true,
          passingOptionIds: ["opt-a"],
        },
      ],
    });

    const body = sectionBodyFromTemplate("candidate_form", template) as {
      screeningQuestions: Array<Record<string, unknown>>;
    };
    expect(body.screeningQuestions[0]).not.toHaveProperty("id");
    expect(body.screeningQuestions[0]).toMatchObject({
      prompt: "Tem visto?",
      kind: "single_choice",
      options: [
        { id: "opt-a", label: "Sim" },
        { id: "opt-b", label: "Não" },
      ],
      eliminatory: true,
      passingOptionIds: ["opt-a"],
    });
  });
});

describe("inferTemplateSectionKey", () => {
  it("does not treat catalog name rename as a section", () => {
    expect(inferTemplateSectionKey({ name: "New catalog name" })).toBeNull();
  });

  it("maps department patch to basics", () => {
    expect(inferTemplateSectionKey({ department: "Physics" })).toBe("basics");
  });
});
