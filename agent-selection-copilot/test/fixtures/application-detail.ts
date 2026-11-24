import type { ApplicationDetail } from "../../src/ats-types.js";

export const FIXTURE_JOB_ID = "10000000-0000-4000-8000-000000000006";
export const FIXTURE_APPLICATION_ID = "20000000-0000-4000-8000-000000000001";
export const FIXTURE_RECRUITER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const FIXTURE_STAGE_SCREENING_ID = "30000000-0000-4000-8000-000000000001";
export const FIXTURE_CRITERION_TS_ID = "70000000-0000-4000-8000-000000000001";
export const FIXTURE_CRITERION_DESIGN_ID = "70000000-0000-4000-8000-000000000002";

export function fixtureApplicationDetail(
  overrides: Partial<ApplicationDetail> = {},
): ApplicationDetail {
  return {
    id: FIXTURE_APPLICATION_ID,
    jobId: FIXTURE_JOB_ID,
    candidateId: "40000000-0000-4000-8000-000000000001",
    status: "active",
    currentStageId: FIXTURE_STAGE_SCREENING_ID,
    version: 1,
    resumeSnapshot: "Jane Doe — 5 years TypeScript, React, Node.",
    screeningAnswers: [
      {
        questionId: "50000000-0000-4000-8000-000000000001",
        prompt: "Years of experience?",
        text: "5+",
      },
      {
        questionId: "50000000-0000-4000-8000-000000000002",
        prompt: "Work authorization?",
        optionId: "60000000-0000-4000-8000-000000000001",
        optionLabel: "Yes",
      },
    ],
    candidate: {
      id: "40000000-0000-4000-8000-000000000001",
      name: "Jane Doe",
      email: "jane@example.com",
    },
    job: {
      id: FIXTURE_JOB_ID,
      title: "Senior Backend Engineer (Platform)",
      status: "open",
      version: 2,
      hiringProcess: {
        stages: [
          {
            id: FIXTURE_STAGE_SCREENING_ID,
            name: "Screening",
            position: 0,
          },
          {
            id: "30000000-0000-4000-8000-000000000002",
            name: "Interview",
            position: 1,
          },
        ],
      },
      evaluationRubric: {
        stages: [
          {
            stageId: FIXTURE_STAGE_SCREENING_ID,
            criteria: [
              {
                id: FIXTURE_CRITERION_TS_ID,
                name: "TypeScript",
                description: "Solid TypeScript experience",
                position: 0,
              },
              {
                id: FIXTURE_CRITERION_DESIGN_ID,
                name: "System design",
                description: "API and consistency trade-offs",
                position: 1,
              },
            ],
          },
        ],
      },
    },
    ...overrides,
  };
}
