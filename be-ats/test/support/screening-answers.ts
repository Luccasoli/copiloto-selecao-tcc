import type { ScreeningQuestion } from "../../src/domain/jobs/job.js";
import type {
  ScreeningAnswer,
  ScreeningAnswerInput,
} from "../../src/domain/applications/application.js";

/** Build valid screening answers for every Screening Question on a Job. */
export function screeningAnswersForQuestions(
  questions: readonly ScreeningQuestion[],
  text = "yes",
): ScreeningAnswerInput[] {
  return questions.map((question) => {
    if (question.kind === "free_text") {
      return { questionId: question.id, text };
    }
    const option = question.options[0];
    if (option === undefined) {
      throw new Error("single_choice Screening Question missing options");
    }
    return { questionId: question.id, optionId: option.id };
  });
}

/** Expected persisted/read snapshots for answers built by screeningAnswersForQuestions. */
export function screeningAnswerSnapshotsForQuestions(
  questions: readonly ScreeningQuestion[],
  text = "yes",
): ScreeningAnswer[] {
  return questions.map((question) => {
    if (question.kind === "free_text") {
      return {
        questionId: question.id,
        prompt: question.prompt,
        text,
      };
    }
    const option = question.options[0];
    if (option === undefined) {
      throw new Error("single_choice Screening Question missing options");
    }
    return {
      questionId: question.id,
      prompt: question.prompt,
      optionId: option.id,
      optionLabel: option.label,
    };
  });
}
