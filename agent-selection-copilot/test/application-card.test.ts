import { describe, expect, it } from "vitest";

import {
  buildApplicationContextCard,
  restoreApplicationIdentity,
  serializeApplicationContextForLlm,
} from "../src/application-card.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  FIXTURE_STAGE_SCREENING_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";

describe("buildApplicationContextCard", () => {
  it("maps MCP application detail into a structured card (not a raw dump)", () => {
    const application = fixtureApplicationDetail();

    const card = buildApplicationContextCard({
      application,
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });

    expect(card).toEqual({
      kind: "application_context",
      scope: {
        jobId: FIXTURE_JOB_ID,
        applicationId: FIXTURE_APPLICATION_ID,
        delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      },
      job: { id: FIXTURE_JOB_ID, title: "Senior Backend Engineer (Platform)" },
      candidate: {
        id: "40000000-0000-4000-8000-000000000001",
        name: "Jane Doe",
        email: "jane@example.com",
      },
      stage: { id: FIXTURE_STAGE_SCREENING_ID, name: "Screening" },
      application: { status: "active", version: 1 },
      screening: {
        answers: [
          {
            questionId: "50000000-0000-4000-8000-000000000001",
            prompt: "Years of experience?",
            answer: "5+",
          },
          {
            questionId: "50000000-0000-4000-8000-000000000002",
            prompt: "Work authorization?",
            answer: "Yes",
          },
        ],
      },
      resume: {
        snapshot: "Jane Doe — 5 years TypeScript, React, Node.",
      },
      assistantMessage: null,
    });
  });

  it("leaves stage null when current stage id is unknown on the job", () => {
    const application = fixtureApplicationDetail({
      currentStageId: "99999999-9999-4999-8999-999999999999",
    });

    const card = buildApplicationContextCard({
      application,
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });

    expect(card.stage).toBeNull();
  });

  it("leaves stage null when hiring process stages are missing", () => {
    const application = fixtureApplicationDetail({
      job: {
        ...fixtureApplicationDetail().job,
        hiringProcess: { stages: [] },
      },
    });

    const card = buildApplicationContextCard({
      application,
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });

    expect(card.stage).toBeNull();
  });
});

describe("serializeApplicationContextForLlm", () => {
  const card = () =>
    buildApplicationContextCard({
      application: fixtureApplicationDetail({
        resumeSnapshot:
          "Jane Doe — jane@example.com\nDesenvolvedora backend, formada em 2019. Jane lidera o time de pagamentos.",
        screeningAnswers: [
          {
            questionId: "50000000-0000-4000-8000-000000000001",
            prompt: "Conte uma conquista.",
            text: "Fui a responsável pela migração; Jane Doe assinou o plano.",
          },
        ],
      }),
      jobId: FIXTURE_JOB_ID,
      applicationId: FIXTURE_APPLICATION_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });

  it("sends the model the anonymized resume and screening, without name, e-mail or ids", () => {
    const serialized = serializeApplicationContextForLlm(card());

    expect(serialized).not.toContain("Jane");
    expect(serialized).not.toContain("jane@example.com");
    expect(serialized).not.toContain("Desenvolvedora");
    expect(serialized).not.toContain(FIXTURE_RECRUITER_ID);
    expect(serialized).not.toContain("40000000-0000-4000-8000-000000000001");
    expect(serialized).toContain("[NOME]");
    expect(serialized).toContain("pagamentos");
    expect(serialized).toContain("Screening");
    expect(serialized).toContain("Senior Backend Engineer (Platform)");
  });

  it("puts the real identity back only in the text shown to the recruiter", () => {
    expect(restoreApplicationIdentity("[NOME] lidera o time; contato: [EMAIL].", card())).toBe(
      "Jane Doe lidera o time; contato: jane@example.com.",
    );
  });
});
