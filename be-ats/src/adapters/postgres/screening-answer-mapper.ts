import type { ScreeningAnswer } from "../../domain/applications/application.js";
import { cloneScreeningAnswer } from "../../domain/applications/application.js";

export function mapScreeningAnswers(value: unknown): ScreeningAnswer[] {
  if (!Array.isArray(value)) {
    throw new Error("screening_answers must be a JSON array");
  }

  const answers: ScreeningAnswer[] = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== "object") {
      throw new Error("screening_answers entries must be objects");
    }
    const record = entry as Record<string, unknown>;
    if (typeof record.questionId !== "string") {
      throw new Error("screening answer questionId must be a string");
    }
    const prompt =
      typeof record.prompt === "string" && record.prompt.length > 0
        ? record.prompt
        : "(prompt unavailable)";
    if (typeof record.text === "string" && record.optionId === undefined) {
      answers.push({
        questionId: record.questionId,
        prompt,
        text: record.text,
      });
      continue;
    }
    if (typeof record.optionId === "string" && record.text === undefined) {
      const optionLabel =
        typeof record.optionLabel === "string" && record.optionLabel.length > 0
          ? record.optionLabel
          : "(label unavailable)";
      answers.push({
        questionId: record.questionId,
        prompt,
        optionId: record.optionId,
        optionLabel,
      });
      continue;
    }
    throw new Error("screening answer must have text or optionId");
  }
  return answers;
}

export function screeningAnswersPersistenceValue(
  answers: readonly ScreeningAnswer[],
): string {
  return JSON.stringify(answers.map(cloneScreeningAnswer));
}
