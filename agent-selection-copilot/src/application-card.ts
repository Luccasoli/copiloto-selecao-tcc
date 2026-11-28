import type { ApplicationDetail } from "./ats-types.js";
import { PLACEHOLDERS, redact } from "./graph/redact.js";
import { statusForLlm } from "./application-list-card.js";

export type ApplicationContextCard = {
  kind: "application_context";
  scope: {
    jobId: string;
    applicationId: string;
    delegatedRecruiterId: string;
  };
  job: {
    id: string;
    title: string;
  };
  candidate: {
    id: string;
    name: string;
    email: string;
  };
  stage: {
    id: string;
    name: string;
  } | null;
  application: {
    status: string;
    version: number;
  };
  screening: {
    answers: Array<{
      questionId: string;
      prompt: string;
      answer: string;
    }>;
  };
  resume: {
    snapshot: string;
  };
  assistantMessage: string | null;
};

export type BuildApplicationContextCardInput = {
  application: ApplicationDetail;
  jobId: string;
  applicationId: string;
  delegatedRecruiterId: string;
  assistantMessage?: string | null;
};

function screeningAnswerText(
  answer: ApplicationDetail["screeningAnswers"][number],
): string {
  return "text" in answer ? answer.text : answer.optionLabel;
}

function resolveStage(
  application: ApplicationDetail,
): ApplicationContextCard["stage"] {
  const stages = application.job.hiringProcess?.stages;
  if (stages === undefined) {
    return null;
  }
  const stage = stages.find((item) => item.id === application.currentStageId);
  if (stage === undefined) {
    return null;
  }
  return { id: stage.id, name: stage.name };
}

export function buildApplicationContextCard(
  input: BuildApplicationContextCardInput,
): ApplicationContextCard {
  const { application, jobId, applicationId, delegatedRecruiterId } = input;

  return {
    kind: "application_context",
    scope: {
      jobId,
      applicationId,
      delegatedRecruiterId,
    },
    job: {
      id: application.job.id,
      title: application.job.title,
    },
    candidate: {
      id: application.candidate.id,
      name: application.candidate.name,
      email: application.candidate.email,
    },
    stage: resolveStage(application),
    application: {
      status: application.status,
      version: application.version,
    },
    screening: {
      answers: application.screeningAnswers.map((answer) => ({
        questionId: answer.questionId,
        prompt: answer.prompt,
        answer: screeningAnswerText(answer),
      })),
    },
    resume: {
      snapshot: application.resumeSnapshot,
    },
    assistantMessage: input.assistantMessage ?? null,
  };
}

/**
 * What a free question about one application sends to the model: the same
 * anonymized view the evaluation graph uses (resume and screening through
 * `redact`), without the candidate's name, e-mail or any id. The card shown
 * to the recruiter keeps the real data; only the model is blind.
 */
export function serializeApplicationContextForLlm(
  card: ApplicationContextCard,
): string {
  const known = { name: card.candidate.name, email: card.candidate.email };
  const hide = (text: string) => redact({ text, known }).text;
  return JSON.stringify(
    {
      job: { title: card.job.title },
      candidate: "identidade oculta",
      stage: card.stage === null ? null : { name: card.stage.name },
      application: { status: statusForLlm(card.application.status) },
      screening: {
        answers: card.screening.answers.map((answer) => ({
          prompt: answer.prompt,
          answer: hide(answer.answer),
        })),
      },
      resume: { snapshot: hide(card.resume.snapshot) },
    },
    null,
    2,
  );
}

/** Puts the real name and e-mail back into the answer shown to the recruiter. */
export function restoreApplicationIdentity(
  text: string,
  card: ApplicationContextCard,
): string {
  return text
    .split(PLACEHOLDERS.name)
    .join(card.candidate.name)
    .split(PLACEHOLDERS.email)
    .join(card.candidate.email);
}
