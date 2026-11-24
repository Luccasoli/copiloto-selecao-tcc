import type {
  ScreeningQuestion,
  ScreeningQuestionOption,
} from "../../domain/jobs/job.js";

type StoredOption = {
  id: string;
  label: string;
};

function parseOptions(value: unknown): ScreeningQuestionOption[] {
  const parsed =
    typeof value === "string"
      ? (JSON.parse(value) as unknown)
      : value;
  if (!Array.isArray(parsed)) {
    return [];
  }
  const options: ScreeningQuestionOption[] = [];
  for (const entry of parsed) {
    if (
      entry === null ||
      typeof entry !== "object" ||
      typeof (entry as StoredOption).id !== "string" ||
      typeof (entry as StoredOption).label !== "string"
    ) {
      continue;
    }
    options.push({
      id: (entry as StoredOption).id,
      label: (entry as StoredOption).label,
    });
  }
  return options;
}

export function mapScreeningQuestionRow(row: {
  id: string;
  prompt: string;
  position: number;
  kind: "free_text" | "single_choice";
  options: unknown;
  eliminatory: boolean;
  passing_option_ids: string[];
}): ScreeningQuestion {
  if (row.kind === "single_choice") {
    return {
      id: row.id,
      prompt: row.prompt,
      position: row.position,
      kind: "single_choice",
      options: parseOptions(row.options),
      eliminatory: row.eliminatory,
      passingOptionIds: [...row.passing_option_ids],
    };
  }

  return {
    id: row.id,
    prompt: row.prompt,
    position: row.position,
    kind: "free_text",
  };
}

export function screeningQuestionPersistenceValues(
  question: ScreeningQuestion,
): {
  kind: "free_text" | "single_choice";
  options: string;
  eliminatory: boolean;
  passing_option_ids: string[];
} {
  if (question.kind === "single_choice") {
    return {
      kind: "single_choice",
      options: JSON.stringify(
        question.options.map((option) => ({
          id: option.id,
          label: option.label,
        })),
      ),
      eliminatory: question.eliminatory,
      passing_option_ids: [...question.passingOptionIds],
    };
  }

  return {
    kind: "free_text",
    options: "[]",
    eliminatory: false,
    passing_option_ids: [],
  };
}
