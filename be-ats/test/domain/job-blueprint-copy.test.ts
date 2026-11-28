import { describe, expect, it } from "vitest";

import { createJobTemplateFromBlueprint } from "../../src/domain/job-templates/job-template.js";
import {
  createDraftJobFromBlueprint,
  type JobSectionBlueprint,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");

const SOURCE_STAGE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SOURCE_CRITERION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SOURCE_QUESTION_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function sequentialIds(ids: string[]): () => string {
  let next = 0;
  return () => {
    const id = ids[next];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    next += 1;
    return id;
  };
}

function richBlueprint(): JobSectionBlueprint {
  return {
    description: "Own hiring systems",
    department: "Engineering",
    employmentType: "full_time",
    seniority: "staff",
    headcount: 2,
    responsibilities: "Ship ATS features",
    requirements: "TypeScript",
    niceToHaves: "Domain modeling",
    workMode: "hybrid",
    location: "São Paulo",
    timezone: "America/Sao_Paulo",
    currency: "BRL",
    salaryMin: 10000,
    salaryMax: 20000,
    payPeriod: "monthly",
    benefitsSummary: "Health + dental",
    businessJustification: "Backfill",
    targetHireDate: "2026-09-01",
    costCenter: "ENG-100",
    hiringManagerName: "Pat Manager",
    backupRecruiterNote: "Ping on Slack",
    screeningQuestions: [
      {
        id: SOURCE_QUESTION_ID,
        prompt: "Why this role?",
        position: 0,
        kind: "free_text",
      },
    ],
    stages: [
      {
        id: SOURCE_STAGE_ID,
        name: "Screening",
        normalizedName: "screening",
        position: 0,
      },
    ],
    criteria: [
      {
        id: SOURCE_CRITERION_ID,
        stageId: SOURCE_STAGE_ID,
        name: "Communication",
        normalizedName: "communication",
        description: "Clear writing",
        position: 0,
      },
    ],
  };
}

describe("Job blueprint copy kernel", () => {
  it("creates a draft Job with reminted ids and stripped instance fields", () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
    ]);

    const result = createDraftJobFromBlueprint({
      title: "Staff Engineer — Q3",
      blueprint: richBlueprint(),
      createId,
      now: () => FIXED_NOW,
      sourcedFromTemplateId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    });

    expect(result).toEqual({
      ok: true,
      job: {
        id: "11111111-1111-4111-8111-111111111111",
        title: "Staff Engineer — Q3",
        description: "Own hiring systems",
        status: "draft",
        version: 1,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
        configurationFrozenAt: null,
        sourcedFromTemplateId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        sourcedFromJobId: null,
        department: "Engineering",
        employmentType: "full_time",
        seniority: "staff",
        headcount: 2,
        responsibilities: "Ship ATS features",
        requirements: "TypeScript",
        niceToHaves: "Domain modeling",
        workMode: "hybrid",
        location: "São Paulo",
        timezone: "America/Sao_Paulo",
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        benefitsSummary: "Health + dental",
        businessJustification: "Backfill",
        targetHireDate: null,
        costCenter: "ENG-100",
        hiringManagerName: null,
        backupRecruiterNote: "Ping on Slack",
        screeningQuestions: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            prompt: "Why this role?",
            position: 0,
            kind: "free_text",
          },
        ],
        stages: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            name: "Screening",
            normalizedName: "screening",
            position: 0,
          },
        ],
        criteria: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            stageId: "33333333-3333-4333-8333-333333333333",
            name: "Communication",
            normalizedName: "communication",
            description: "Clear writing",
            position: 0,
          },
        ],
      },
    });
  });

  it("rejects a blank title", () => {
    const result = createDraftJobFromBlueprint({
      title: "   ",
      blueprint: richBlueprint(),
      createId: sequentialIds(["11111111-1111-4111-8111-111111111111"]),
      now: () => FIXED_NOW,
    });

    expect(result).toEqual({ ok: false, code: "invalid_input" });
  });

  it("materializes an incomplete blueprint as draft without default Stages", () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
    ]);

    const result = createDraftJobFromBlueprint({
      title: "Bare draft",
      blueprint: {
        description: null,
        department: null,
        employmentType: null,
        seniority: null,
        headcount: null,
        responsibilities: null,
        requirements: null,
        niceToHaves: null,
        workMode: null,
        location: null,
        timezone: null,
        currency: null,
        salaryMin: null,
        salaryMax: null,
        payPeriod: null,
        benefitsSummary: null,
        businessJustification: null,
        targetHireDate: null,
        costCenter: null,
        hiringManagerName: null,
        backupRecruiterNote: null,
        screeningQuestions: [],
        stages: [],
        criteria: [],
      },
      createId,
      now: () => FIXED_NOW,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected createDraftJobFromBlueprint success");
    }
    expect(result.job).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Bare draft",
      status: "draft",
      stages: [],
      criteria: [],
      screeningQuestions: [],
      hiringManagerName: null,
      targetHireDate: null,
      sourcedFromTemplateId: null,
      sourcedFromJobId: null,
    });
  });

  it("creates a Job Template with reminted ids and stripped instance fields", () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
    ]);

    const result = createJobTemplateFromBlueprint({
      name: "Staff Engineer Blueprint",
      blueprint: richBlueprint(),
      createId,
      now: () => FIXED_NOW,
    });

    expect(result).toEqual({
      ok: true,
      template: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Staff Engineer Blueprint",
        version: 1,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
        title: null,
        description: "Own hiring systems",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "staff",
        headcount: 2,
        responsibilities: "Ship ATS features",
        requirements: "TypeScript",
        niceToHaves: "Domain modeling",
        workMode: "hybrid",
        location: "São Paulo",
        timezone: "America/Sao_Paulo",
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        benefitsSummary: "Health + dental",
        businessJustification: "Backfill",
        targetHireDate: null,
        costCenter: "ENG-100",
        hiringManagerName: null,
        backupRecruiterNote: "Ping on Slack",
        screeningQuestions: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            prompt: "Why this role?",
            position: 0,
            kind: "free_text",
          },
        ],
        stages: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            name: "Screening",
            normalizedName: "screening",
            position: 0,
          },
        ],
        criteria: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            stageId: "33333333-3333-4333-8333-333333333333",
            name: "Communication",
            normalizedName: "communication",
            description: "Clear writing",
            position: 0,
          },
        ],
      },
    });
  });

  it("rejects a blank catalog name when creating a template from a blueprint", () => {
    const result = createJobTemplateFromBlueprint({
      name: "   ",
      blueprint: richBlueprint(),
      createId: sequentialIds(["11111111-1111-4111-8111-111111111111"]),
      now: () => FIXED_NOW,
    });

    expect(result).toEqual({ ok: false, code: "invalid_input" });
  });

  it("remints single_choice option ids and remaps passingOptionIds on draft Job materialization", () => {
    const sourceYesId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const sourceNoId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
    ]);

    const result = createDraftJobFromBlueprint({
      title: "Staff Engineer — Q3",
      blueprint: {
        ...richBlueprint(),
        screeningQuestions: [
          {
            id: SOURCE_QUESTION_ID,
            prompt: "Authorized to work?",
            position: 0,
            kind: "single_choice",
            options: [
              { id: sourceYesId, label: "Yes" },
              { id: sourceNoId, label: "No" },
            ],
            eliminatory: true,
            passingOptionIds: [sourceYesId],
          },
        ],
      },
      createId,
      now: () => FIXED_NOW,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error("expected createDraftJobFromBlueprint success");
    }

    const question = result.job.screeningQuestions[0];
    expect(question).toEqual({
      id: "44444444-4444-4444-8444-444444444444",
      prompt: "Authorized to work?",
      position: 0,
      kind: "single_choice",
      options: [
        { id: "22222222-2222-4222-8222-222222222222", label: "Yes" },
        { id: "33333333-3333-4333-8333-333333333333", label: "No" },
      ],
      eliminatory: true,
      passingOptionIds: ["22222222-2222-4222-8222-222222222222"],
    });
    expect(question?.id).not.toBe(SOURCE_QUESTION_ID);
    if (question?.kind !== "single_choice") {
      throw new Error("expected single_choice question");
    }
    expect(question.options.map((option) => option.id)).not.toContain(
      sourceYesId,
    );
    expect(question.options.map((option) => option.id)).not.toContain(
      sourceNoId,
    );
  });
});
