import { describe, expect, it } from "vitest";

import {
  DEMO_CASES,
  OPEN_ROLE_DEMO_RUBRIC,
  OPEN_ROLE_SCREENING_QUESTIONS,
  OPEN_ROLE_SEED_APPLICATIONS,
  resumeSnapshotForProfile,
  screeningAnswersForOpenRoleDemo,
  SEED_CANDIDATE_PROFILES,
} from "../../src/demo/seed-fixtures.js";
import type { JobRepresentation } from "../../src/application/contracts/commands.js";

const demoQuestions: JobRepresentation["screeningQuestions"] = OPEN_ROLE_SCREENING_QUESTIONS.map(
  (question, position) => {
    if (question.kind === "single_choice") {
      return {
        id: `q${String(position)}`,
        prompt: question.prompt,
        position,
        kind: "single_choice" as const,
        options: question.options.map((option) => ({ ...option })),
        eliminatory: true,
        passingOptionIds: [...(question.passingOptionIds ?? [])],
      };
    }
    return {
      id: `q${String(position)}`,
      prompt: question.prompt,
      position,
      kind: "free_text" as const,
    };
  },
);

function freeTextAnswers(profile: (typeof SEED_CANDIDATE_PROFILES)[number]): string[] {
  return screeningAnswersForOpenRoleDemo(demoQuestions, profile)
    .filter((answer): answer is { questionId: string; text: string } => "text" in answer)
    .map((answer) => answer.text);
}

describe("seed-fixtures", () => {
  it("builds three screening answers per candidate profile", () => {
    for (const profile of SEED_CANDIDATE_PROFILES) {
      expect(screeningAnswersForOpenRoleDemo(demoQuestions, profile)).toHaveLength(3);
    }
  });

  it("keeps open-role roster aligned with profiles", () => {
    expect(OPEN_ROLE_SEED_APPLICATIONS.map((row) => row.profile).sort()).toEqual(
      [...SEED_CANDIDATE_PROFILES].sort(),
    );
    expect(
      OPEN_ROLE_SEED_APPLICATIONS.filter((row) => row.demoCase !== null),
    ).toHaveLength(2);
  });

  it("critério de triagem pede APIs HTTP com Postgres e filas em produção", () => {
    expect(OPEN_ROLE_DEMO_RUBRIC.screening.name).toBe("Backend em produção");
    const description = OPEN_ROLE_DEMO_RUBRIC.screening.description;
    expect(description).toMatch(/APIs HTTP/);
    expect(description).toMatch(/Postgres/);
    expect(description).toMatch(/filas/);
    expect(description).toMatch(/em produção/);
  });

  it("caso A (evidenceGap): currículo e triagem sem trecho para o critério de triagem", () => {
    const spec = DEMO_CASES.evidenceGap;
    const resume = resumeSnapshotForProfile(spec.profile);
    for (const pattern of spec.resumeMustMatch) {
      expect(resume).toMatch(pattern);
    }
    for (const pattern of spec.resumeMustNotMatch) {
      expect(resume, `caso A não deve casar ${String(pattern)}`).not.toMatch(pattern);
    }
    for (const answer of freeTextAnswers(spec.profile)) {
      for (const pattern of spec.screeningMustNotMatch) {
        expect(answer, `triagem do caso A não deve casar ${String(pattern)}`).not.toMatch(
          pattern,
        );
      }
    }
    expect(resume.length).toBeGreaterThan(200);
  });

  it("caso B (screeningConflict): triagem contradiz o currículo no critério de triagem", () => {
    const spec = DEMO_CASES.screeningConflict;
    const resume = resumeSnapshotForProfile(spec.profile);
    const [yearsAnswer, serviceAnswer] = freeTextAnswers(spec.profile);
    expect(yearsAnswer).toBeDefined();
    expect(serviceAnswer).toBeDefined();
    for (const pattern of spec.resumeMustMatch) {
      expect(resume).toMatch(pattern);
    }
    for (const pattern of spec.resumeMustNotMatch) {
      expect(resume).not.toMatch(pattern);
    }
    for (const pattern of spec.screeningYearsMustMatch) {
      expect(yearsAnswer).toMatch(pattern);
    }
    for (const pattern of spec.screeningServiceMustMatch) {
      expect(serviceAnswer).toMatch(pattern);
    }
    expect(resume.length).toBeGreaterThan(200);
  });
});
