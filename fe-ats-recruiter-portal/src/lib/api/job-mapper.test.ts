import { describe, expect, it } from "vitest";
import { sectionBodyFromJob } from "./job-mapper";
import type {
  Criterion,
  Job,
  ScreeningQuestion,
  SectionKey,
  SectionState,
  Stage,
} from "../ats/types";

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

function baseJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    title: "Engineer",
    status: "draft",
    screeningQuestions: [],
    stages: [],
    criteria: [],
    jobSections: emptySections(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("sectionBodyFromJob write bodies", () => {
  it("omits Screening Question id but keeps option ids on candidate_form", () => {
    const optionA = { id: "opt-a", label: "Sim" };
    const optionB = { id: "opt-b", label: "Não" };
    const questions: ScreeningQuestion[] = [
      {
        id: "q-free",
        prompt: "Por que você?",
        position: 0,
        kind: "free_text",
      },
      {
        id: "q-choice",
        prompt: "Tem visto?",
        position: 1,
        kind: "single_choice",
        options: [optionA, optionB],
        eliminatory: true,
        passingOptionIds: ["opt-a"],
      },
    ];
    const job = baseJob({ screeningQuestions: questions });

    const body = sectionBodyFromJob("candidate_form", job) as {
      screeningQuestions: Array<Record<string, unknown>>;
    };

    expect(body.screeningQuestions).toHaveLength(2);
    expect(body.screeningQuestions[0]).toEqual({
      prompt: "Por que você?",
      kind: "free_text",
    });
    expect(body.screeningQuestions[0]).not.toHaveProperty("id");
    expect(body.screeningQuestions[1]).toEqual({
      prompt: "Tem visto?",
      kind: "single_choice",
      options: [
        { id: "opt-a", label: "Sim" },
        { id: "opt-b", label: "Não" },
      ],
      eliminatory: true,
      passingOptionIds: ["opt-a"],
    });
    expect(body.screeningQuestions[1]).not.toHaveProperty("id");
  });

  it("sends Stage id only when it already existed on previous hiring_process", () => {
    const known: Stage = { id: "stage-known", name: "Screen" };
    const previous = baseJob({ stages: [known] });
    const next = baseJob({
      stages: [
        { id: "stage-known", name: "Screening" },
        { id: "stage-new-client-uuid", name: "Interview" },
      ],
    });

    const body = sectionBodyFromJob("hiring_process", next, previous) as {
      stages: Array<{ id?: string; name: string }>;
    };

    expect(body.stages).toEqual([{ id: "stage-known", name: "Screening" }, { name: "Interview" }]);
  });

  it("keeps Criterion id when stage unchanged; omits id when Criterion moves Stage", () => {
    const stages: Stage[] = [
      { id: "stage-a", name: "Screen" },
      { id: "stage-b", name: "Interview" },
    ];
    const previousCriteria: Criterion[] = [
      {
        id: "crit-stay",
        name: "Comms",
        description: "Clear",
        stageId: "stage-a",
      },
      {
        id: "crit-move",
        name: "Depth",
        description: "Solid",
        stageId: "stage-a",
      },
    ];
    const previous = baseJob({ stages, criteria: previousCriteria });
    const next = baseJob({
      stages,
      criteria: [
        {
          id: "crit-stay",
          name: "Comms",
          description: "Clearer",
          stageId: "stage-a",
        },
        {
          id: "crit-move",
          name: "Depth",
          description: "Solid",
          stageId: "stage-b",
        },
        {
          id: "crit-brand-new",
          name: "Culture",
          description: "Fit",
          stageId: "stage-b",
        },
      ],
    });

    const body = sectionBodyFromJob("evaluation_rubric", next, previous) as {
      stages: Array<{
        stageId: string;
        criteria: Array<{ id?: string; name: string; description: string }>;
      }>;
    };

    expect(body.stages).toEqual([
      {
        stageId: "stage-a",
        criteria: [{ id: "crit-stay", name: "Comms", description: "Clearer" }],
      },
      {
        stageId: "stage-b",
        criteria: [
          { name: "Depth", description: "Solid" },
          { name: "Culture", description: "Fit" },
        ],
      },
    ]);
  });

  it("basics JSON body always includes OpenAPI-required keys", () => {
    const body = sectionBodyFromJob("basics", baseJob({ title: "Role" }));
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      title: "Role",
      department: "",
      employmentType: null,
      seniority: null,
      headcount: null,
    });
  });

  it("role_details JSON body keeps required keys and nulls optional niceToHaves", () => {
    const body = sectionBodyFromJob(
      "role_details",
      baseJob({
        description: "Desc",
        responsibilities: "Resp",
        requirements: "Req",
      }),
    );
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      description: "Desc",
      responsibilities: "Resp",
      requirements: "Req",
      niceToHaves: null,
    });
  });

  it("role_details clears empty niceToHaves to null", () => {
    const body = sectionBodyFromJob(
      "role_details",
      baseJob({
        description: "Desc",
        responsibilities: "Resp",
        requirements: "Req",
        niceToHaves: "",
      }),
    );
    expect(JSON.parse(JSON.stringify(body))).toMatchObject({ niceToHaves: null });
  });

  it("location_work_mode JSON body keeps workMode and nulls optional fields", () => {
    const body = sectionBodyFromJob("location_work_mode", baseJob({ workMode: "remote" }));
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      workMode: "remote",
      location: null,
      timezone: null,
    });
  });

  it("compensation JSON body keeps required keys and nulls optional benefits", () => {
    const body = sectionBodyFromJob(
      "compensation",
      baseJob({
        currency: "USD",
        salaryMin: 10,
        salaryMax: 20,
        payPeriod: "yearly",
      }),
    );
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      currency: "USD",
      salaryMin: 10,
      salaryMax: 20,
      payPeriod: "yearly",
      benefitsSummary: null,
    });
  });

  it("requisition JSON body always includes OpenAPI-required keys", () => {
    const body = sectionBodyFromJob("requisition", baseJob());
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      businessJustification: "",
      targetHireDate: "",
      costCenter: "",
    });
  });

  it("hiring_team JSON body keeps hiringManagerName and nulls optional note", () => {
    const body = sectionBodyFromJob("hiring_team", baseJob({ hiringManagerName: "Ada" }));
    expect(JSON.parse(JSON.stringify(body))).toEqual({
      hiringManagerName: "Ada",
      backupRecruiterNote: null,
    });
  });
});
