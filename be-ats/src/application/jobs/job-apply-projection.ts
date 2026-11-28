import type { ScreeningQuestion } from "../../domain/jobs/job.js";
import type { JobApplyProjection } from "../contracts/queries.js";

export function toApplyProjectionScreeningQuestion(
  question: ScreeningQuestion,
): JobApplyProjection["screeningQuestions"][number] {
  if (question.kind === "single_choice") {
    return {
      id: question.id,
      prompt: question.prompt,
      position: question.position,
      kind: "single_choice",
      options: question.options.map((option) => ({
        id: option.id,
        label: option.label,
      })),
    };
  }

  return {
    id: question.id,
    prompt: question.prompt,
    position: question.position,
    kind: "free_text",
  };
}

export function toJobApplyProjection(job: {
  id: string;
  title: string;
  screeningQuestions: readonly ScreeningQuestion[];
}): JobApplyProjection {
  return {
    jobId: job.id,
    title: job.title,
    screeningQuestions: job.screeningQuestions.map(
      toApplyProjectionScreeningQuestion,
    ),
  };
}
