import { describe, expect, it } from "vitest";
import { formatProblem, type ProblemDetails } from "./problem";

function problem(overrides: Partial<ProblemDetails> = {}): ProblemDetails {
  return {
    type: "https://httpstatuses.com/409",
    title: "Conflict",
    status: 409,
    detail: "The command could not be completed.",
    instance: "/v1/jobs/x/open",
    code: "past_target_hire_date",
    correlationId: "corr-1",
    ...overrides,
  };
}

describe("formatProblem", () => {
  it("maps past_target_hire_date to actionable Portuguese copy", () => {
    expect(formatProblem(problem())).toBe(
      "A data-alvo de contratação está no passado. Atualize em Requisição e tente abrir de novo.",
    );
  });

  it("maps version_conflict", () => {
    expect(formatProblem(problem({ code: "version_conflict", status: 412 }))).toBe(
      "Alguém salvou antes de você. Recarregue e tente de novo.",
    );
  });

  it("maps incomplete_responses for evaluation submit", () => {
    expect(formatProblem(problem({ code: "incomplete_responses", status: 400 }))).toBe(
      "Informe nota e evidência para todos os critérios da etapa atual.",
    );
  });

  it("falls back to title — detail for unknown codes", () => {
    expect(formatProblem(problem({ code: "something_new" }))).toBe(
      "Conflict — The command could not be completed.",
    );
  });

  it("appends field errors when present", () => {
    expect(
      formatProblem(
        problem({
          code: "invalid_input",
          errors: [{ field: "title", message: "required" }],
        }),
      ),
    ).toBe("Os dados enviados são inválidos. (title: required)");
  });
});
