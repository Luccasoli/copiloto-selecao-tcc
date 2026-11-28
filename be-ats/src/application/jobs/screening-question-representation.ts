import type { ScreeningQuestion } from "../../domain/jobs/job.js";

export function toScreeningQuestionRepresentation(
  question: ScreeningQuestion,
):
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "free_text";
    }
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "single_choice";
      options: Array<{ id: string; label: string }>;
      eliminatory: boolean;
      passingOptionIds: string[];
    } {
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
      eliminatory: question.eliminatory,
      passingOptionIds: [...question.passingOptionIds],
    };
  }

  return {
    id: question.id,
    prompt: question.prompt,
    position: question.position,
    kind: "free_text",
  };
}
