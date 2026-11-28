import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EvaluationInsightCardView } from "./EvaluationInsightCardView";
import type { EvaluationInsightCard } from "@/lib/api/selection-copilot";
import { setResearchMode } from "@/lib/ats/research-mode";

const card: EvaluationInsightCard = {
  kind: "evaluation_insight",
  scope: {
    jobId: "10000000-0000-4000-8000-000000000006",
    applicationId: "20000000-0000-4000-8000-000000000001",
    delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  },
  candidate: { id: "c1", name: "Jane Doe" },
  stage: { id: "s1", name: "Screening" },
  insight: {
    id: "insight-1",
    status: "pronto",
    criteriaVersion: 2,
    suggestedEvaluation: {
      recommendation: "no",
      recommendationRationale:
        "Apesar da nota alta em TypeScript, o alerta de conflito triagem vs currículo pesa contra.",
      responses: [
        {
          criterionId: "crit-1",
          criterionName: "TypeScript",
          score: 4,
          evidence: "5 years TypeScript",
          supportedByText: true,
        },
      ],
      alerts: [
        {
          code: "screening_resume_conflict",
          message: 'Triagem diz "Junior"; currículo cita "5 years TypeScript" como senior.',
        },
      ],
    },
    cost: { promptTokens: 100, completionTokens: 40, totalTokens: 140 },
    errorDetail: null,
  },
  assistantMessage: "Avaliação sugerida pronta.",
};

describe("EvaluationInsightCardView", () => {
  afterEach(() => setResearchMode(false));

  it("highlights recommendation, shows the reason in full and alerts by title", () => {
    render(<EvaluationInsightCardView card={card} />);

    expect(screen.getByTestId("evaluation-insight-card")).toBeInTheDocument();
    expect(screen.getByText("Não")).toBeInTheDocument();
    expect(screen.queryByText("Consolidador")).not.toBeInTheDocument();
    expect(screen.queryByText("Critério")).not.toBeInTheDocument();
    expect(screen.queryByText("Consistência")).not.toBeInTheDocument();
    expect(screen.getByText("Notas por critério")).toBeInTheDocument();
    expect(screen.getByTestId("evaluation-insight-provisional")).toHaveTextContent("Sugestão");
    expect(screen.getByTestId("evaluation-insight-rationale")).toHaveTextContent(
      /Apesar da nota alta/,
    );
    expect(screen.getByText("TypeScript")).toBeInTheDocument();
    expect(screen.getByText("4/5")).toBeInTheDocument();
    expect(screen.getByText("Questionário e currículo não batem")).toBeInTheDocument();
    expect(screen.queryByText(/Triagem diz "Junior"/)).not.toBeInTheDocument();
    // Custo só no modo pesquisa (TCC).
    expect(screen.queryByText(/140 tokens/)).not.toBeInTheDocument();
  });

  it("shows the cost only in research mode", () => {
    setResearchMode(true);
    render(<EvaluationInsightCardView card={card} />);
    expect(screen.getByText(/140 tokens \(100 prompt \+ 40 completion\)/)).toBeInTheDocument();
  });

  it("opens the alert text on demand", async () => {
    const user = userEvent.setup();
    render(<EvaluationInsightCardView card={card} />);

    await user.click(screen.getByRole("button", { name: "Questionário e currículo não batem" }));
    expect(screen.getByText(/Triagem diz "Junior"/)).toBeInTheDocument();
  });

  it("shows a criterion alert right under that criterion's score", () => {
    const withCriterionAlert: EvaluationInsightCard = {
      ...card,
      insight: {
        ...card.insight,
        suggestedEvaluation: {
          ...card.insight.suggestedEvaluation!,
          responses: [
            { ...card.insight.suggestedEvaluation!.responses[0]!, supportedByText: false },
          ],
          alerts: [
            { code: "unsupported_score", message: "Nota 4 sem trecho.", criterionId: "crit-1" },
            { code: "outro_codigo", message: "Alerta geral." },
          ],
        },
      },
    };
    render(<EvaluationInsightCardView card={withCriterionAlert} />);

    const criterion = screen.getByTestId("evaluation-insight-criterion-crit-1");
    expect(criterion).toHaveTextContent("Nota sem apoio no currículo");
    expect(criterion).toHaveTextContent("sem apoio no texto");
    expect(criterion).not.toHaveTextContent("Ponto de atenção");
    expect(screen.getByText("Ponto de atenção")).toBeInTheDocument();
  });

  it("shows falha with safe copy and retry — not internal errorDetail", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const failed: EvaluationInsightCard = {
      ...card,
      insight: {
        ...card.insight,
        status: "falha",
        suggestedEvaluation: null,
        cost: null,
        errorDetail: "Duplicate criterionId in Critério response: abc",
      },
      assistantMessage: "Não foi possível concluir a avaliação.",
    };

    render(<EvaluationInsightCardView card={failed} onRetry={onRetry} />);

    expect(screen.getByText(/A análise falhou para esta inscrição/)).toBeInTheDocument();
    expect(screen.queryByText(/Duplicate criterionId/)).not.toBeInTheDocument();
    await user.click(screen.getByTestId("evaluation-insight-retry"));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("allows editing and Confirm/Descartar on pronto insight", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onDiscard = vi.fn();

    render(<EvaluationInsightCardView card={card} onConfirm={onConfirm} onDiscard={onDiscard} />);

    expect(screen.getByTestId("evaluation-insight-confirm")).toBeInTheDocument();
    expect(screen.getByTestId("evaluation-insight-discard")).toBeInTheDocument();

    // Notas e evidência ficam em "Ver detalhes e ajustar".
    await user.click(screen.getByTestId("evaluation-insight-details-toggle"));
    expect(screen.getByText("Sua nota (1 a 5)")).toBeInTheDocument();
    expect(screen.getByText("Trecho que sustenta a nota")).toBeInTheDocument();
    expect(
      screen.getByText("Sua recomendação (vale para a avaliação inteira)"),
    ).toBeInTheDocument();
    const evidence = screen.getByTestId("evaluation-insight-evidence-crit-1");
    await user.clear(evidence);
    await user.type(evidence, "Evidência editada");

    await user.click(screen.getByTestId("evaluation-insight-confirm"));
    expect(onConfirm).toHaveBeenCalledWith({
      recommendation: "no",
      responses: [
        {
          criterionId: "crit-1",
          score: 4,
          evidence: "Evidência editada",
        },
      ],
    });

    await user.click(screen.getByTestId("evaluation-insight-discard"));
    expect(onDiscard).toHaveBeenCalledOnce();
  });

  it("hides Confirm/Descartar when callbacks are omitted", () => {
    render(<EvaluationInsightCardView card={card} />);
    expect(screen.queryByTestId("evaluation-insight-confirm")).not.toBeInTheDocument();
    expect(screen.queryByTestId("evaluation-insight-discard")).not.toBeInTheDocument();
    expect(screen.getByText("Não")).toBeInTheDocument();
  });

  it("hides Confirmar but keeps Descartar when confirm is blocked", () => {
    const onDiscard = vi.fn();
    render(
      <EvaluationInsightCardView
        card={card}
        onDiscard={onDiscard}
        confirmBlockedReason="Só é possível confirmar em inscrições ativas."
      />,
    );

    expect(screen.queryByTestId("evaluation-insight-confirm")).not.toBeInTheDocument();
    expect(screen.getByTestId("evaluation-insight-discard")).toBeInTheDocument();
    expect(screen.getByTestId("evaluation-insight-confirm-blocked")).toHaveTextContent(
      /inscrições ativas/,
    );
    expect(screen.getByText("Não")).toBeInTheDocument();
  });

  describe("avaliação às cegas (ticket 29)", () => {
    const blindCard: EvaluationInsightCard = {
      ...card,
      insight: {
        ...card.insight,
        redactionVersion: "redact-ptbr-v1",
        suggestedEvaluation: {
          ...card.insight.suggestedEvaluation!,
          responses: [
            {
              criterionId: "crit-1",
              criterionName: "TypeScript",
              score: 4,
              evidence: "eleito(a) coordenador(a) do núcleo de TypeScript",
              supportedByText: true,
              originalEvidence: "eleita coordenadora do núcleo de TypeScript",
            },
          ],
        },
      },
    };

    it("shows the blind badge only when the insight was redacted", () => {
      const { rerender } = render(<EvaluationInsightCardView card={blindCard} />);
      expect(screen.getByTestId("evaluation-insight-blind-badge")).toHaveTextContent(
        "Avaliado com identidade parcialmente oculta",
      );

      rerender(<EvaluationInsightCardView card={card} />);
      expect(screen.queryByTestId("evaluation-insight-blind-badge")).not.toBeInTheDocument();
    });

    it("shows and confirms the excerpt from the original text", async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();
      const { unmount } = render(<EvaluationInsightCardView card={blindCard} />);
      await user.click(screen.getByTestId("evaluation-insight-details-toggle"));
      expect(screen.getByText("eleita coordenadora do núcleo de TypeScript")).toBeInTheDocument();
      unmount();

      render(<EvaluationInsightCardView card={blindCard} onConfirm={onConfirm} />);
      await user.click(screen.getByTestId("evaluation-insight-confirm"));
      expect(onConfirm).toHaveBeenCalledWith({
        recommendation: "no",
        responses: [
          {
            criterionId: "crit-1",
            score: 4,
            evidence: "eleita coordenadora do núcleo de TypeScript",
          },
        ],
      });
    });

    it("falls back to the redacted quote when the excerpt was not located", async () => {
      const user = userEvent.setup();
      const responses = blindCard.insight.suggestedEvaluation!.responses.map((item) => ({
        ...item,
        originalEvidence: null,
      }));
      render(
        <EvaluationInsightCardView
          card={{
            ...blindCard,
            insight: {
              ...blindCard.insight,
              suggestedEvaluation: { ...blindCard.insight.suggestedEvaluation!, responses },
            },
          }}
        />,
      );
      await user.click(screen.getByTestId("evaluation-insight-details-toggle"));
      expect(
        screen.getByText("eleito(a) coordenador(a) do núcleo de TypeScript"),
      ).toBeInTheDocument();
    });
  });
});
