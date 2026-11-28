import { describe, expect, it } from "vitest";

import {
  createDraftJob,
  evaluateJobSectionCompleteness,
  openJob,
  updateJobBasics,
  updateJobCandidateForm,
  updateJobCompensation,
  updateJobLocationWorkMode,
  updateJobRoleDetails,
  type Job,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");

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

function createIds(): () => string {
  return sequentialIds([
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
    "55555555-5555-4555-8555-555555555555",
    "66666666-6666-4666-8666-666666666666",
  ]);
}

describe("Job Section foundation", () => {
  it("creates a draft Job with only a title and default Hiring Process Stages", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });

    expect(created.ok).toBe(true);
    if (!created.ok) {
      throw new Error("expected draft");
    }

    expect(created.job).toMatchObject({
      title: "Staff Engineer",
      description: null,
      status: "draft",
      version: 1,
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
      criteria: [],
    });
    expect(created.job.stages).toHaveLength(3);
  });

  it("rejects blank title on create", () => {
    expect(
      createDraftJob({
        title: "   ",
        createId: createIds(),
        now: () => FIXED_NOW,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });

  it("reports Hiring Process complete and other Job Sections incomplete on a fresh draft", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const sections = evaluateJobSectionCompleteness(created.job);
    expect(sections.hiring_process).toEqual({
      status: "complete",
      missingFields: [],
    });
    expect(sections.evaluation_rubric).toEqual({
      status: "incomplete",
      missingFields: ["criteria"],
    });
    expect(sections.basics.status).toBe("incomplete");
    expect(sections.basics.missingFields).toEqual(
      expect.arrayContaining([
        "department",
        "employmentType",
        "seniority",
        "headcount",
      ]),
    );
    expect(sections.basics.missingFields).not.toContain("title");
    expect(sections.candidate_form).toEqual({
      status: "complete",
      missingFields: [],
    });
  });

  it("rejects opening an incomplete draft Job", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    expect(
      openJob({
        job: created.job,
        expectedVersion: 1,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "job_incomplete" });
  });

  it("opens a draft Job when every mandatory Job Section field is present", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const screeningStage = created.job.stages[0];
    if (screeningStage === undefined) {
      throw new Error("expected screening stage");
    }

    const complete: Job = {
      ...created.job,
      department: "Engineering",
      employmentType: "full_time",
      seniority: "senior",
      headcount: 1,
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "TypeScript.",
      workMode: "remote",
      location: null,
      currency: "BRL",
      salaryMin: 10000,
      salaryMax: 20000,
      payPeriod: "monthly",
      businessJustification: "Backfill.",
      targetHireDate: "2026-08-01",
      costCenter: "ENG-100",
      hiringManagerName: "Ada Recruiter",
      screeningQuestions: [
        {
          id: "55555555-5555-4555-8555-555555555555",
          prompt: "Are you eligible to work remotely?",
          position: 0,
          kind: "free_text",
        },
      ],
      criteria: [
        {
          id: "66666666-6666-4666-8666-666666666666",
          stageId: screeningStage.id,
          name: "Screening fit",
          normalizedName: "screening fit",
          description: "Baseline fit",
          position: 0,
        },
      ],
    };

    expect(evaluateJobSectionCompleteness(complete).evaluation_rubric).toEqual({
      status: "complete",
      missingFields: [],
    });

    const opened = openJob({
      job: complete,
      expectedVersion: 1,
      now: () => LATER,
    });
    expect(opened).toMatchObject({
      ok: true,
      job: { status: "open", version: 2, updatedAt: LATER },
    });
  });
});

describe("Basics and Role details Job Section updates", () => {
  it("updates Basics and marks the section complete when mandatory fields are set", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const updated = updateJobBasics({
      job: created.job,
      expectedVersion: 1,
      title: " Principal Engineer ",
      department: " Engineering ",
      employmentType: "full_time",
      seniority: "principal",
      headcount: 2,
      now: () => LATER,
    });

    expect(updated).toMatchObject({
      ok: true,
      job: {
        title: "Principal Engineer",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "principal",
        headcount: 2,
        version: 2,
        updatedAt: LATER,
      },
    });
    if (!updated.ok) {
      throw new Error("expected basics update");
    }
    expect(evaluateJobSectionCompleteness(updated.job).basics).toEqual({
      status: "complete",
      missingFields: [],
    });
  });

  it("rejects Basics updates with blank fields, headcount below 1, or version conflict", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    expect(
      updateJobBasics({
        job: created.job,
        expectedVersion: 2,
        title: "Staff Engineer",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "senior",
        headcount: 1,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });

    expect(
      updateJobBasics({
        job: created.job,
        expectedVersion: 1,
        title: "Staff Engineer",
        department: "   ",
        employmentType: "full_time",
        seniority: "senior",
        headcount: 1,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobBasics({
        job: created.job,
        expectedVersion: 1,
        title: "Staff Engineer",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "senior",
        headcount: 0,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });

  it("updates Role details and marks the section complete without requiring nice-to-haves", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const updated = updateJobRoleDetails({
      job: created.job,
      expectedVersion: 1,
      description: " Build the ATS backend. ",
      responsibilities: " Own the API. ",
      requirements: " TypeScript. ",
      now: () => LATER,
    });

    expect(updated).toMatchObject({
      ok: true,
      job: {
        description: "Build the ATS backend.",
        responsibilities: "Own the API.",
        requirements: "TypeScript.",
        niceToHaves: null,
        version: 2,
        updatedAt: LATER,
      },
    });
    if (!updated.ok) {
      throw new Error("expected role details update");
    }
    expect(evaluateJobSectionCompleteness(updated.job).role_details).toEqual({
      status: "complete",
      missingFields: [],
    });

    const withNiceToHaves = updateJobRoleDetails({
      job: updated.job,
      expectedVersion: 2,
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "TypeScript.",
      niceToHaves: " GraphQL experience ",
      now: () => LATER,
    });
    expect(withNiceToHaves).toMatchObject({
      ok: true,
      job: { niceToHaves: "GraphQL experience", version: 3 },
    });
    if (!withNiceToHaves.ok) {
      throw new Error("expected nice-to-haves update");
    }

    const preserved = updateJobRoleDetails({
      job: withNiceToHaves.job,
      expectedVersion: 3,
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "Strong TypeScript.",
      now: () => LATER,
    });
    expect(preserved).toMatchObject({
      ok: true,
      job: {
        requirements: "Strong TypeScript.",
        niceToHaves: "GraphQL experience",
        version: 4,
      },
    });

    const cleared = updateJobRoleDetails({
      job: withNiceToHaves.job,
      expectedVersion: 3,
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "TypeScript.",
      niceToHaves: null,
      now: () => LATER,
    });
    expect(cleared).toMatchObject({
      ok: true,
      job: { niceToHaves: null, version: 4 },
    });
  });

  it("rejects Role details updates with blank mandatory fields or version conflict", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    expect(
      updateJobRoleDetails({
        job: created.job,
        expectedVersion: 2,
        description: "Build the ATS backend.",
        responsibilities: "Own the API.",
        requirements: "TypeScript.",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });

    expect(
      updateJobRoleDetails({
        job: created.job,
        expectedVersion: 1,
        description: "Build the ATS backend.",
        responsibilities: "   ",
        requirements: "TypeScript.",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });
});

describe("Location & work mode and Compensation Job Section updates", () => {
  it("reports Location & work mode and Compensation incomplete on a fresh draft", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const sections = evaluateJobSectionCompleteness(created.job);
    expect(sections.location_work_mode).toEqual({
      status: "incomplete",
      missingFields: ["workMode"],
    });
    expect(sections.compensation).toEqual({
      status: "incomplete",
      missingFields: ["currency", "salaryMin", "salaryMax", "payPeriod"],
    });
  });

  it("updates Location & work mode for remote without location and marks complete", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const updated = updateJobLocationWorkMode({
      job: created.job,
      expectedVersion: 1,
      workMode: "remote",
      now: () => LATER,
    });

    expect(updated).toMatchObject({
      ok: true,
      job: {
        workMode: "remote",
        location: null,
        timezone: null,
        version: 2,
        updatedAt: LATER,
      },
    });
    if (!updated.ok) {
      throw new Error("expected location update");
    }
    expect(
      evaluateJobSectionCompleteness(updated.job).location_work_mode,
    ).toEqual({
      status: "complete",
      missingFields: [],
    });
  });

  it("requires location for onsite and hybrid and accepts optional timezone", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    expect(
      updateJobLocationWorkMode({
        job: created.job,
        expectedVersion: 1,
        workMode: "onsite",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobLocationWorkMode({
        job: created.job,
        expectedVersion: 1,
        workMode: "hybrid",
        location: "   ",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    const onsite = updateJobLocationWorkMode({
      job: created.job,
      expectedVersion: 1,
      workMode: "onsite",
      location: " São Paulo ",
      timezone: " America/Sao_Paulo ",
      now: () => LATER,
    });
    expect(onsite).toMatchObject({
      ok: true,
      job: {
        workMode: "onsite",
        location: "São Paulo",
        timezone: "America/Sao_Paulo",
        version: 2,
      },
    });
    if (!onsite.ok) {
      throw new Error("expected onsite update");
    }
    expect(
      evaluateJobSectionCompleteness(onsite.job).location_work_mode,
    ).toEqual({
      status: "complete",
      missingFields: [],
    });

    const remoteKeepingLocation = updateJobLocationWorkMode({
      job: onsite.job,
      expectedVersion: 2,
      workMode: "remote",
      now: () => LATER,
    });
    expect(remoteKeepingLocation).toMatchObject({
      ok: true,
      job: {
        workMode: "remote",
        location: "São Paulo",
        timezone: "America/Sao_Paulo",
        version: 3,
      },
    });

    const clearedLocation = updateJobLocationWorkMode({
      job: onsite.job,
      expectedVersion: 2,
      workMode: "remote",
      location: null,
      now: () => LATER,
    });
    expect(clearedLocation).toMatchObject({
      ok: true,
      job: {
        workMode: "remote",
        location: null,
        timezone: "America/Sao_Paulo",
        version: 3,
      },
    });

    expect(
      updateJobLocationWorkMode({
        job: created.job,
        expectedVersion: 2,
        workMode: "remote",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });
  });

  it("rejects invalid Location updates without mutating the Job", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const before = structuredClone(created.job);
    const rejected = updateJobLocationWorkMode({
      job: created.job,
      expectedVersion: 1,
      workMode: "hybrid",
      now: () => LATER,
    });
    expect(rejected).toEqual({ ok: false, code: "invalid_input" });
    expect(created.job).toEqual(before);
  });

  it("updates Compensation and marks the section complete when mandatory fields are set", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const updated = updateJobCompensation({
      job: created.job,
      expectedVersion: 1,
      currency: "brl",
      salaryMin: 10000,
      salaryMax: 20000,
      payPeriod: "monthly",
      now: () => LATER,
    });

    expect(updated).toMatchObject({
      ok: true,
      job: {
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        benefitsSummary: null,
        version: 2,
        updatedAt: LATER,
      },
    });
    if (!updated.ok) {
      throw new Error("expected compensation update");
    }
    expect(evaluateJobSectionCompleteness(updated.job).compensation).toEqual({
      status: "complete",
      missingFields: [],
    });

    const withBenefits = updateJobCompensation({
      job: updated.job,
      expectedVersion: 2,
      currency: "BRL",
      salaryMin: 10000,
      salaryMax: 20000,
      payPeriod: "monthly",
      benefitsSummary: " Health and meal ",
      now: () => LATER,
    });
    expect(withBenefits).toMatchObject({
      ok: true,
      job: { benefitsSummary: "Health and meal", version: 3 },
    });
  });

  it("rejects Compensation updates that break currency, range, or concurrency rules without mutation", () => {
    const created = createDraftJob({
      title: "Staff Engineer",
      createId: createIds(),
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const before = structuredClone(created.job);

    expect(
      updateJobCompensation({
        job: created.job,
        expectedVersion: 2,
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });

    expect(
      updateJobCompensation({
        job: created.job,
        expectedVersion: 1,
        currency: "BR",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobCompensation({
        job: created.job,
        expectedVersion: 1,
        currency: "BRL",
        salaryMin: 20000,
        salaryMax: 10000,
        payPeriod: "monthly",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobCompensation({
        job: created.job,
        expectedVersion: 1,
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        benefitsSummary: "   ",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(created.job).toEqual(before);
  });
});

describe("Candidate form Job Section updates", () => {
  it("updates Candidate form with ordered Screening Questions and marks the section complete", () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
      "88888888-8888-4888-8888-888888888888",
    ]);
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const updated = updateJobCandidateForm({
      job: created.job,
      expectedVersion: 1,
      screeningQuestions: [
        { prompt: " Are you authorized to work? " },
        { prompt: "Years of TypeScript experience?" },
      ],
      createId,
      now: () => LATER,
    });

    expect(updated).toMatchObject({
      ok: true,
      job: {
        screeningQuestions: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            prompt: "Are you authorized to work?",
            position: 0,
            kind: "free_text",
          },
          {
            id: "66666666-6666-4666-8666-666666666666",
            prompt: "Years of TypeScript experience?",
            position: 1,
            kind: "free_text",
          },
        ],
        version: 2,
        updatedAt: LATER,
      },
    });
    if (!updated.ok) {
      throw new Error("expected candidate form update");
    }
    expect(evaluateJobSectionCompleteness(updated.job).candidate_form).toEqual({
      status: "complete",
      missingFields: [],
    });

    const replaced = updateJobCandidateForm({
      job: updated.job,
      expectedVersion: 2,
      screeningQuestions: [{ prompt: "Only question left" }],
      createId,
      now: () => LATER,
    });
    expect(replaced).toMatchObject({
      ok: true,
      job: {
        screeningQuestions: [
          {
            id: "77777777-7777-4777-8777-777777777777",
            prompt: "Only question left",
            position: 0,
            kind: "free_text",
          },
        ],
        version: 3,
      },
    });
    if (!replaced.ok) {
      throw new Error("expected replace");
    }

    const cleared = updateJobCandidateForm({
      job: replaced.job,
      expectedVersion: 3,
      screeningQuestions: [],
      createId,
      now: () => LATER,
    });
    expect(cleared).toMatchObject({
      ok: true,
      job: { screeningQuestions: [], version: 4 },
    });
    if (!cleared.ok) {
      throw new Error("expected clear");
    }
    expect(evaluateJobSectionCompleteness(cleared.job).candidate_form).toEqual({
      status: "complete",
      missingFields: [],
    });
  });

  it("accepts free_text and eliminatory single_choice Screening Questions and rejects invalid configs", () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
    ]);
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

    const updated = updateJobCandidateForm({
      job: created.job,
      expectedVersion: 1,
      screeningQuestions: [
        { prompt: "Tell us about yourself", kind: "free_text" },
        {
          prompt: "Authorized to work?",
          kind: "single_choice",
          options: [
            { id: yesId, label: " Yes " },
            { id: noId, label: "No" },
          ],
          eliminatory: true,
          passingOptionIds: [yesId],
        },
      ],
      createId,
      now: () => LATER,
    });

    expect(updated).toMatchObject({
      ok: true,
      job: {
        screeningQuestions: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            prompt: "Tell us about yourself",
            position: 0,
            kind: "free_text",
          },
          {
            id: "66666666-6666-4666-8666-666666666666",
            prompt: "Authorized to work?",
            position: 1,
            kind: "single_choice",
            options: [
              { id: yesId, label: "Yes" },
              { id: noId, label: "No" },
            ],
            eliminatory: true,
            passingOptionIds: [yesId],
          },
        ],
        version: 2,
      },
    });

    expect(
      updateJobCandidateForm({
        job: created.job,
        expectedVersion: 1,
        screeningQuestions: [
          {
            prompt: "Only one option",
            kind: "single_choice",
            options: [{ id: yesId, label: "Yes" }],
          },
        ],
        createId,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobCandidateForm({
        job: created.job,
        expectedVersion: 1,
        screeningQuestions: [
          {
            prompt: "Eliminatory without passing set",
            kind: "single_choice",
            options: [
              { id: yesId, label: "Yes" },
              { id: noId, label: "No" },
            ],
            eliminatory: true,
            passingOptionIds: [],
          },
        ],
        createId,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobCandidateForm({
        job: created.job,
        expectedVersion: 1,
        screeningQuestions: [
          {
            prompt: "Passing id not in options",
            kind: "single_choice",
            options: [
              { id: yesId, label: "Yes" },
              { id: noId, label: "No" },
            ],
            eliminatory: true,
            passingOptionIds: ["cccccccc-cccc-4ccc-8ccc-cccccccccccc"],
          },
        ],
        createId,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
  });

  it("rejects Candidate form updates that are blank or stale without mutation", () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
    ]);
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const before = structuredClone(created.job);

    expect(
      updateJobCandidateForm({
        job: created.job,
        expectedVersion: 2,
        screeningQuestions: [{ prompt: "Valid" }],
        createId,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });

    expect(
      updateJobCandidateForm({
        job: created.job,
        expectedVersion: 1,
        screeningQuestions: [{ prompt: "   " }],
        createId,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(created.job).toEqual(before);
  });
});

describe("Complete open path and post-open edits", () => {
  function completeDraft(job: Job, createId: () => string): Job {
    const screeningStage = job.stages[0];
    if (screeningStage === undefined) {
      throw new Error("expected screening stage");
    }

    return {
      ...job,
      department: "Engineering",
      employmentType: "full_time",
      seniority: "senior",
      headcount: 1,
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "TypeScript.",
      workMode: "remote",
      location: null,
      currency: "BRL",
      salaryMin: 10000,
      salaryMax: 20000,
      payPeriod: "monthly",
      businessJustification: "Backfill.",
      targetHireDate: "2026-08-01",
      costCenter: "ENG-100",
      hiringManagerName: "Ada Recruiter",
      screeningQuestions: [
        {
          id: createId(),
          prompt: "Are you eligible to work remotely?",
          position: 0,
          kind: "free_text",
        },
      ],
      criteria: [
        {
          id: createId(),
          stageId: screeningStage.id,
          name: "Screening fit",
          normalizedName: "screening fit",
          description: "Baseline fit",
          position: 0,
        },
      ],
    };
  }

  it("rejects opening when target hire date is before the open calendar date", () => {
    const createId = createIds();
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const complete = {
      ...completeDraft(created.job, createId),
      targetHireDate: "2026-07-17",
    };

    expect(
      openJob({
        job: complete,
        expectedVersion: 1,
        now: () => FIXED_NOW,
      }),
    ).toEqual({ ok: false, code: "past_target_hire_date" });
  });

  it("opens when target hire date equals the open calendar date", () => {
    const createId = createIds();
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const complete = {
      ...completeDraft(created.job, createId),
      targetHireDate: "2026-07-18",
    };

    expect(
      openJob({
        job: complete,
        expectedVersion: 1,
        now: () => FIXED_NOW,
      }),
    ).toMatchObject({ ok: true, job: { status: "open", version: 2 } });
  });

  it("allows editing sections 1–7 after open and keeps completeness accurate", () => {
    const createId = createIds();
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const opened = openJob({
      job: completeDraft(created.job, createId),
      expectedVersion: 1,
      now: () => LATER,
    });
    if (!opened.ok) {
      throw new Error("expected open");
    }

    expect(evaluateJobSectionCompleteness(opened.job)).toMatchObject({
      basics: { status: "complete", missingFields: [] },
      role_details: { status: "complete", missingFields: [] },
      location_work_mode: { status: "complete", missingFields: [] },
      compensation: { status: "complete", missingFields: [] },
      requisition: { status: "complete", missingFields: [] },
      hiring_team: { status: "complete", missingFields: [] },
      candidate_form: { status: "complete", missingFields: [] },
      hiring_process: { status: "complete", missingFields: [] },
      evaluation_rubric: { status: "complete", missingFields: [] },
    });

    const basics = updateJobBasics({
      job: opened.job,
      expectedVersion: 2,
      title: "Principal Engineer",
      department: "Platform",
      employmentType: "full_time",
      seniority: "principal",
      headcount: 2,
      now: () => LATER,
    });
    expect(basics).toMatchObject({
      ok: true,
      job: {
        status: "open",
        title: "Principal Engineer",
        department: "Platform",
        version: 3,
      },
    });
    if (!basics.ok) {
      throw new Error("expected basics update");
    }
    expect(evaluateJobSectionCompleteness(basics.job).basics).toEqual({
      status: "complete",
      missingFields: [],
    });

    const compensation = updateJobCompensation({
      job: basics.job,
      expectedVersion: 3,
      currency: "USD",
      salaryMin: 12000,
      salaryMax: 22000,
      payPeriod: "monthly",
      now: () => LATER,
    });
    expect(compensation).toMatchObject({
      ok: true,
      job: {
        status: "open",
        currency: "USD",
        salaryMin: 12000,
        salaryMax: 22000,
        version: 4,
      },
    });
  });

  it("rejects clearing mandatory fields or breaking cross-field rules after open", () => {
    const createId = createIds();
    const created = createDraftJob({
      title: "Staff Engineer",
      createId,
      now: () => FIXED_NOW,
    });
    if (!created.ok) {
      throw new Error("expected draft");
    }

    const opened = openJob({
      job: completeDraft(created.job, createId),
      expectedVersion: 1,
      now: () => LATER,
    });
    if (!opened.ok) {
      throw new Error("expected open");
    }

    const before = structuredClone(opened.job);

    expect(
      updateJobBasics({
        job: opened.job,
        expectedVersion: 2,
        title: "Principal Engineer",
        department: "   ",
        employmentType: "full_time",
        seniority: "senior",
        headcount: 1,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobRoleDetails({
        job: opened.job,
        expectedVersion: 2,
        description: "Updated",
        responsibilities: "   ",
        requirements: "TypeScript",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobLocationWorkMode({
        job: opened.job,
        expectedVersion: 2,
        workMode: "onsite",
        location: null,
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    expect(
      updateJobCompensation({
        job: opened.job,
        expectedVersion: 2,
        currency: "BRL",
        salaryMin: 20000,
        salaryMax: 10000,
        payPeriod: "monthly",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });

    const cleared = updateJobCandidateForm({
      job: opened.job,
      expectedVersion: 2,
      screeningQuestions: [],
      createId,
      now: () => LATER,
    });
    expect(cleared).toMatchObject({
      ok: true,
      job: { screeningQuestions: [], version: 3 },
    });

    expect(opened.job).toEqual(before);
  });
});
