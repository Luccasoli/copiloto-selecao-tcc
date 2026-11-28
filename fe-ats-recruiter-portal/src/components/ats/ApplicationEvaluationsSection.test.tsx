import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ApplicationEvaluationsSection } from "./ApplicationEvaluationsSection";
import type { Criterion, Evaluation, Stage } from "@/lib/ats/types";

const stages: Stage[] = [{ id: "stage-b", name: "Interview" }];
const criteria: Criterion[] = [
  {
    id: "crit-1",
    name: "System design",
    description: "Depth of design",
    stageId: "stage-b",
  },
];

const evaluations: Evaluation[] = [
  {
    id: "eval-1",
    stageId: "stage-b",
    actorId: "ada",
    recommendation: "yes",
    responses: [
      {
        criterionId: "crit-1",
        score: 4,
        evidence: "Solid system design answers.",
      },
    ],
    supersedesEvaluationId: null,
    recordedAt: "2026-01-03T00:00:00.000Z",
  },
  {
    id: "eval-2",
    stageId: "stage-b",
    actorId: "ada",
    recommendation: "strong_yes",
    responses: [
      {
        criterionId: "crit-1",
        score: 5,
        evidence: "Corrected: outstanding depth.",
      },
    ],
    supersedesEvaluationId: "eval-1",
    recordedAt: "2026-01-04T00:00:00.000Z",
  },
];

describe("ApplicationEvaluationsSection", () => {
  it("shows a clear empty state when there are no evaluations", () => {
    render(
      <ApplicationEvaluationsSection
        evaluations={[]}
        stages={stages}
        criteria={criteria}
        actorName={(id) => id}
      />,
    );

    expect(screen.getByRole("heading", { name: "Avaliações" })).toBeInTheDocument();
    expect(screen.getByText("Sem avaliações registradas.")).toBeInTheDocument();
    expect(screen.queryByText("Insight")).not.toBeInTheDocument();
  });

  it("shows recommendation, criterion scores, evidence, and supersede history", () => {
    render(
      <ApplicationEvaluationsSection
        evaluations={evaluations}
        stages={stages}
        criteria={criteria}
        actorName={(id) => (id === "ada" ? "Ada Lovelace" : id)}
      />,
    );

    expect(screen.getByText("Forte sim")).toBeInTheDocument();
    expect(screen.getByText("Sim")).toBeInTheDocument();
    expect(screen.getByText("(substituída)")).toBeInTheDocument();
    expect(screen.getAllByText("System design")).toHaveLength(2);
    expect(screen.getByText(/nota 5/i)).toBeInTheDocument();
    expect(screen.getByText("Corrected: outstanding depth.")).toBeInTheDocument();
    expect(screen.getByText(/substitui avaliação anterior/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Ada Lovelace/)).toHaveLength(2);
    expect(screen.queryByText("Ainda não é avaliação oficial")).not.toBeInTheDocument();
  });
});
