import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApplicationEvaluateForm } from "./ApplicationEvaluateForm";
import type { Criterion, Evaluation } from "@/lib/ats/types";

const criteria: Criterion[] = [
  {
    id: "crit-1",
    name: "System design",
    description: "Depth of design",
    stageId: "stage-b",
  },
  {
    id: "crit-other",
    name: "Other stage",
    description: "Ignore",
    stageId: "stage-a",
  },
];

const prior: Evaluation[] = [
  {
    id: "eval-1",
    stageId: "stage-b",
    actorId: "ada",
    recommendation: "yes",
    responses: [{ criterionId: "crit-1", score: 4, evidence: "Solid" }],
    supersedesEvaluationId: null,
    recordedAt: "2026-01-03T00:00:00.000Z",
  },
];

describe("ApplicationEvaluateForm", () => {
  it("blocks non-active applications", () => {
    render(
      <ApplicationEvaluateForm
        applicationId="app-1"
        applicationStatus="hired"
        currentStageId="stage-b"
        currentStageName="Interview"
        criteria={criteria}
        evaluations={[]}
        actorId="ada"
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByText(/só é possível avaliar inscrições ativas/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /gravar avaliação/i })).not.toBeInTheDocument();
  });

  it("waits for rubric instead of claiming criteria are missing", () => {
    render(
      <ApplicationEvaluateForm
        applicationId="app-1"
        applicationStatus="active"
        currentStageId="stage-b"
        currentStageName="Interview"
        criteria={[]}
        evaluations={[]}
        actorId="ada"
        criteriaReady={false}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByText(/carregando rubrica da etapa/i)).toBeInTheDocument();
    expect(screen.queryByText(/não tem critérios/i)).not.toBeInTheDocument();
  });

  it("only shows criteria for the current stage and submits HTTP payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });

    render(
      <ApplicationEvaluateForm
        applicationId="app-1"
        applicationStatus="active"
        currentStageId="stage-b"
        currentStageName="Interview"
        criteria={criteria}
        evaluations={prior}
        actorId="ada"
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText("System design")).toBeInTheDocument();
    expect(screen.getByText("Depth of design")).toBeInTheDocument();
    expect(screen.queryByText("Other stage")).not.toBeInTheDocument();
    expect(screen.queryByText("Insight")).not.toBeInTheDocument();
    expect(screen.getByText(/corrigir avaliação anterior/i)).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: /recomendação/i }));
    await user.click(await screen.findByRole("option", { name: "Sim" }));

    await user.click(screen.getByRole("combobox", { name: /nota/i }));
    await user.click(await screen.findByRole("option", { name: "4" }));

    await user.type(screen.getByLabelText(/evidência/i), "Solid system design answers.");

    await user.click(screen.getByRole("button", { name: /gravar avaliação/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        recommendation: "yes",
        responses: [
          {
            criterionId: "crit-1",
            score: 4,
            evidence: "Solid system design answers.",
          },
        ],
      });
    });
  });

  it("can attach optional supersedesEvaluationId", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });

    render(
      <ApplicationEvaluateForm
        applicationId="app-1"
        applicationStatus="active"
        currentStageId="stage-b"
        currentStageName="Interview"
        criteria={criteria}
        evaluations={prior}
        actorId="ada"
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: /recomendação/i }));
    await user.click(await screen.findByRole("option", { name: "Forte sim" }));

    await user.click(screen.getByRole("combobox", { name: /nota/i }));
    await user.click(await screen.findByRole("option", { name: "5" }));

    await user.type(screen.getByLabelText(/evidência/i), "Corrected depth.");

    await user.click(screen.getByRole("combobox", { name: /corrigir avaliação anterior/i }));
    await user.click(await screen.findByRole("option", { name: /sim ·/i }));

    await user.click(screen.getByRole("button", { name: /gravar avaliação/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        recommendation: "strong_yes",
        responses: [
          {
            criterionId: "crit-1",
            score: 5,
            evidence: "Corrected depth.",
          },
        ],
        supersedesEvaluationId: "eval-1",
      });
    });
  });
});
