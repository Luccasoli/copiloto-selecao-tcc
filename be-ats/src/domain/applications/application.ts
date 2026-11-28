import type { Job, ScreeningQuestion, Stage } from "../jobs/job.js";

export type ApplicationStatus =
  | "active"
  | "hired"
  | "rejected"
  | "withdrawn";

export type ScreeningAnswer =
  | { questionId: string; prompt: string; text: string }
  | {
      questionId: string;
      prompt: string;
      optionId: string;
      optionLabel: string;
    };

export type ScreeningAnswerInput =
  | { questionId: string; text: string; optionId?: undefined }
  | { questionId: string; optionId: string; text?: undefined };

export function cloneScreeningAnswer(answer: ScreeningAnswer): ScreeningAnswer {
  return "text" in answer
    ? {
        questionId: answer.questionId,
        prompt: answer.prompt,
        text: answer.text,
      }
    : {
        questionId: answer.questionId,
        prompt: answer.prompt,
        optionId: answer.optionId,
        optionLabel: answer.optionLabel,
      };
}

export interface Application {
  id: string;
  candidateId: string;
  jobId: string;
  resumeSnapshot: string;
  status: ApplicationStatus;
  currentStageId: string;
  screeningAnswers: readonly ScreeningAnswer[];
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface StageTransition {
  id: string;
  applicationId: string;
  fromStageId: string;
  toStageId: string;
  actorId: string;
  occurredAt: Date;
}

export type ApplicationDecisionKind =
  | "stage_move"
  | "hire"
  | "reject"
  | "withdraw"
  | "reopen"
  | "screening_knockout";

/** Stable system justification for create-time eliminatory screening knockout. */
export const SCREENING_KNOCKOUT_JUSTIFICATION =
  "Screening knockout: eliminatory answer outside the passing set.";

export interface ApplicationDecision {
  id: string;
  applicationId: string;
  kind: ApplicationDecisionKind;
  justification: string;
  actorId: string;
  occurredAt: Date;
  citedEvaluationIds: readonly string[];
  stageTransitionId: string | null;
}

export type CreateApplicationResult =
  | {
      ok: true;
      application: Application;
      job: Job;
      decision: ApplicationDecision | null;
    }
  | {
      ok: false;
      code:
        | "invalid_input"
        | "job_not_open"
        | "incomplete_rubric"
        | "application_conflict";
    };

export function normalizeScreeningAnswers(input: {
  questions: readonly ScreeningQuestion[];
  answers: readonly ScreeningAnswerInput[];
}): { ok: true; answers: ScreeningAnswer[] } | { ok: false } {
  if (input.answers.length !== input.questions.length) {
    return { ok: false };
  }

  const answersByQuestionId = new Map<string, ScreeningAnswerInput>();
  for (const answer of input.answers) {
    if (answersByQuestionId.has(answer.questionId)) {
      return { ok: false };
    }
    answersByQuestionId.set(answer.questionId, answer);
  }

  const normalized: ScreeningAnswer[] = [];
  for (const question of input.questions) {
    const answer = answersByQuestionId.get(question.id);
    if (answer === undefined) {
      return { ok: false };
    }

    if (question.kind === "free_text") {
      if (!("text" in answer) || "optionId" in answer) {
        return { ok: false };
      }
      const text = answer.text.trim();
      if (text.length === 0) {
        return { ok: false };
      }
      normalized.push({
        questionId: question.id,
        prompt: question.prompt,
        text,
      });
      continue;
    }

    if (!("optionId" in answer) || "text" in answer) {
      return { ok: false };
    }
    const option = question.options.find(
      (candidate) => candidate.id === answer.optionId,
    );
    if (option === undefined) {
      return { ok: false };
    }
    normalized.push({
      questionId: question.id,
      prompt: question.prompt,
      optionId: answer.optionId,
      optionLabel: option.label,
    });
  }

  return { ok: true, answers: normalized };
}

function failsEliminatoryScreening(input: {
  questions: readonly ScreeningQuestion[];
  answers: readonly ScreeningAnswer[];
}): boolean {
  const answersByQuestionId = new Map(
    input.answers.map((answer) => [answer.questionId, answer]),
  );
  for (const question of input.questions) {
    if (question.kind !== "single_choice" || !question.eliminatory) {
      continue;
    }
    const answer = answersByQuestionId.get(question.id);
    if (answer === undefined || !("optionId" in answer)) {
      throw new Error(
        `expected normalized option answer for eliminatory question ${question.id}`,
      );
    }
    if (!question.passingOptionIds.includes(answer.optionId)) {
      return true;
    }
  }
  return false;
}

export function createApplication(input: {
  candidateId: string;
  job: Job;
  resumeSnapshot: string;
  screeningAnswers: readonly ScreeningAnswerInput[];
  hasExistingApplication: boolean;
  actorId: string;
  createId: () => string;
  now: () => Date;
}): CreateApplicationResult {
  if (input.resumeSnapshot.trim().length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  if (input.hasExistingApplication) {
    return { ok: false, code: "application_conflict" };
  }

  if (input.job.status !== "open") {
    return { ok: false, code: "job_not_open" };
  }

  const screeningAnswers = normalizeScreeningAnswers({
    questions: input.job.screeningQuestions,
    answers: input.screeningAnswers,
  });
  if (!screeningAnswers.ok) {
    return { ok: false, code: "invalid_input" };
  }

  const firstStage = [...input.job.stages].sort(
    (left, right) => left.position - right.position,
  )[0];
  if (firstStage === undefined) {
    return { ok: false, code: "invalid_input" };
  }

  const createdAt = input.now();
  let job = input.job;

  if (job.configurationFrozenAt === null) {
    for (const stage of job.stages) {
      const hasCriterion = job.criteria.some(
        (criterion) => criterion.stageId === stage.id,
      );
      if (!hasCriterion) {
        return { ok: false, code: "incomplete_rubric" };
      }
    }

    job = {
      ...job,
      configurationFrozenAt: createdAt,
      version: job.version + 1,
      updatedAt: createdAt,
    };
  }

  const knockedOut = failsEliminatoryScreening({
    questions: input.job.screeningQuestions,
    answers: screeningAnswers.answers,
  });
  const applicationId = input.createId();
  const application: Application = {
    id: applicationId,
    candidateId: input.candidateId,
    jobId: job.id,
    resumeSnapshot: input.resumeSnapshot,
    status: knockedOut ? "rejected" : "active",
    currentStageId: firstStage.id,
    screeningAnswers: screeningAnswers.answers,
    version: 1,
    createdAt,
    updatedAt: createdAt,
  };

  const decision: ApplicationDecision | null = knockedOut
    ? {
        id: input.createId(),
        applicationId,
        kind: "screening_knockout",
        justification: SCREENING_KNOCKOUT_JUSTIFICATION,
        actorId: input.actorId,
        occurredAt: createdAt,
        citedEvaluationIds: [],
        stageTransitionId: null,
      }
    : null;

  return {
    ok: true,
    application,
    decision,
    job,
  };
}

export type MoveApplicationResult =
  | {
      ok: true;
      application: Application;
      stageTransition: StageTransition;
      decision: ApplicationDecision;
    }
  | {
      ok: false;
      code:
        | "invalid_input"
        | "version_conflict"
        | "application_not_active"
        | "same_stage"
        | "stage_not_in_process";
    };

export function moveApplication(input: {
  application: Application;
  stages: readonly Stage[];
  targetStageId: string;
  justification: string;
  expectedVersion: number;
  actorId: string;
  citedEvaluationIds: readonly string[];
  createId: () => string;
  now: () => Date;
}): MoveApplicationResult {
  if (input.expectedVersion !== input.application.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.application.status !== "active") {
    return { ok: false, code: "application_not_active" };
  }

  if (input.justification.trim().length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  if (input.targetStageId === input.application.currentStageId) {
    return { ok: false, code: "same_stage" };
  }

  const targetStage = input.stages.find(
    (stage) => stage.id === input.targetStageId,
  );
  if (targetStage === undefined) {
    return { ok: false, code: "stage_not_in_process" };
  }

  const occurredAt = input.now();
  const stageTransitionId = input.createId();
  const decisionId = input.createId();

  return {
    ok: true,
    application: {
      ...input.application,
      currentStageId: targetStage.id,
      version: input.application.version + 1,
      updatedAt: occurredAt,
    },
    stageTransition: {
      id: stageTransitionId,
      applicationId: input.application.id,
      fromStageId: input.application.currentStageId,
      toStageId: targetStage.id,
      actorId: input.actorId,
      occurredAt,
    },
    decision: {
      id: decisionId,
      applicationId: input.application.id,
      kind: "stage_move",
      justification: input.justification,
      actorId: input.actorId,
      occurredAt,
      citedEvaluationIds: [...input.citedEvaluationIds],
      stageTransitionId,
    },
  };
}

export type ChangeApplicationStatusResult =
  | {
      ok: true;
      application: Application;
      decision: ApplicationDecision;
    }
  | {
      ok: false;
      code:
        | "invalid_input"
        | "version_conflict"
        | "invalid_status_transition";
    };

const TERMINAL_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  "hired",
  "rejected",
  "withdrawn",
]);

function changeApplicationStatus(input: {
  application: Application;
  expectedVersion: number;
  from: ApplicationStatus | "terminal";
  to: ApplicationStatus;
  kind: Exclude<ApplicationDecisionKind, "stage_move" | "screening_knockout">;
  justification: string | undefined;
  justificationRequired: boolean;
  actorId: string;
  citedEvaluationIds: readonly string[];
  createId: () => string;
  now: () => Date;
}): ChangeApplicationStatusResult {
  if (input.expectedVersion !== input.application.version) {
    return { ok: false, code: "version_conflict" };
  }

  const fromMatches =
    input.from === "terminal"
      ? TERMINAL_STATUSES.has(input.application.status)
      : input.application.status === input.from;
  if (!fromMatches) {
    return { ok: false, code: "invalid_status_transition" };
  }

  const justification = (input.justification ?? "").trim();
  if (input.justificationRequired && justification.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const occurredAt = input.now();
  return {
    ok: true,
    application: {
      ...input.application,
      status: input.to,
      version: input.application.version + 1,
      updatedAt: occurredAt,
    },
    decision: {
      id: input.createId(),
      applicationId: input.application.id,
      kind: input.kind,
      justification,
      actorId: input.actorId,
      occurredAt,
      citedEvaluationIds: [...input.citedEvaluationIds],
      stageTransitionId: null,
    },
  };
}

export function hireApplication(input: {
  application: Application;
  justification: string;
  expectedVersion: number;
  actorId: string;
  citedEvaluationIds: readonly string[];
  createId: () => string;
  now: () => Date;
}): ChangeApplicationStatusResult {
  return changeApplicationStatus({
    ...input,
    from: "active",
    to: "hired",
    kind: "hire",
    justificationRequired: true,
  });
}

export function rejectApplication(input: {
  application: Application;
  justification: string;
  expectedVersion: number;
  actorId: string;
  citedEvaluationIds: readonly string[];
  createId: () => string;
  now: () => Date;
}): ChangeApplicationStatusResult {
  return changeApplicationStatus({
    ...input,
    from: "active",
    to: "rejected",
    kind: "reject",
    justificationRequired: true,
  });
}

export function withdrawApplication(input: {
  application: Application;
  justification: string | undefined;
  expectedVersion: number;
  actorId: string;
  citedEvaluationIds: readonly string[];
  createId: () => string;
  now: () => Date;
}): ChangeApplicationStatusResult {
  return changeApplicationStatus({
    ...input,
    from: "active",
    to: "withdrawn",
    kind: "withdraw",
    justificationRequired: false,
  });
}

export function reopenApplication(input: {
  application: Application;
  justification: string;
  expectedVersion: number;
  actorId: string;
  citedEvaluationIds: readonly string[];
  createId: () => string;
  now: () => Date;
}): ChangeApplicationStatusResult {
  return changeApplicationStatus({
    ...input,
    from: "terminal",
    to: "active",
    kind: "reopen",
    justificationRequired: true,
  });
}
