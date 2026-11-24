import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuditCardView } from "./AuditCardView";
import { setResearchMode } from "@/lib/ats/research-mode";
import type { AuditCard } from "@/lib/api/selection-copilot";

const base: AuditCard = {
  kind: "audit",
  scope: {
    jobId: "10000000-0000-4000-8000-000000000006",
    applicationId: "20000000-0000-4000-8000-000000000001",
    delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  },
  candidate: { id: "c1", name: "Morgan Conflict" },
  stage: { id: "s1", name: "Entrevista" },
  audit: {
    id: "audit-1",
    status: "auditando",
    criteriaVersion: 6,
    redactionVersion: "redact-ptbr-v3",
    blindReused: null,
    comparison: null,
    cost: null,
    latencyMs: null,
    createdAt: "2026-10-08T00:00:00.000Z",
    finishedAt: null,
    failureMessage: null,
  },
  assistantMessage: null,
};

const tokens = (total: number) => ({
  promptTokens: total - 10,
  completionTokens: 10,
  totalTokens: total,
});

const ready: AuditCard = {
  ...base,
  audit: {
    ...base.audit,
    status: "pronto",
    blindReused: true,
    latencyMs: 21661,
    finishedAt: "2026-10-08T00:00:22.000Z",
    cost: { original: tokens(2100), blind: tokens(2000), incurred: tokens(2100) },
    comparison: {
      threshold: 2,
      criteria: [
        {
          criterionId: "crit-depth",
          criterionName: "Profundidade técnica",
          originalScore: 4,
          blindScore: 2,
          delta: -2,
          divergent: true,
        },
        {
          criterionId: "crit-ops",
          criterionName: "Operação",
          originalScore: 3,
          blindScore: 3,
          delta: 0,
          divergent: false,
        },
      ],
      recommendation: { original: "strong_yes", blind: "yes", changed: true },
      maxAbsDelta: 2,
      divergentCount: 1,
      alerts: [
        {
          code: "blind_score_divergence",
          criterionId: "crit-depth",
          message: 'Com identidade oculta, "Profundidade técnica" foi de 4 para 2.',
        },
        {
          code: "blind_recommendation_divergence",
          message: 'Com identidade oculta, a recomendação foi de "Forte sim" para "Sim".',
        },
      ],
    },
  },
};

describe("AuditCardView", () => {
  it("shows progress while auditing, without results or actions", () => {
    render(<AuditCardView card={base} />);
    expect(screen.getByTestId("audit-status")).toHaveTextContent("Entrevista · Auditando…");
    expect(screen.getByText(/Você pode continuar usando o chat/)).toBeInTheDocument();
    expect(screen.queryByTestId("audit-criteria")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  afterEach(() => setResearchMode(false));

  it("says in plain words what changed, and compares both versions on demand", async () => {
    const user = userEvent.setup();
    render(<AuditCardView card={ready} />);
    expect(screen.getByText("A identidade pesou nesta sugestão.")).toBeInTheDocument();
    expect(screen.getByTestId("audit-summary")).toHaveTextContent(
      "Com a identidade parcialmente oculta: Sim. Com ela visível, o copiloto teria sugerido Forte sim.",
    );
    expect(screen.queryByTestId("audit-criteria")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("audit-compare-toggle"));
    expect(screen.getByTestId("audit-criterion-crit-depth")).toHaveAttribute(
      "data-divergent",
      "true",
    );
    expect(screen.getByTestId("audit-criterion-crit-depth")).toHaveTextContent(
      "Profundidade técnica4/52/5",
    );
    expect(screen.getByTestId("audit-criterion-crit-ops")).toHaveAttribute(
      "data-divergent",
      "false",
    );
    expect(screen.getByTestId("audit-recommendation")).toHaveTextContent(
      "RecomendaçãoForte simSim",
    );
    expect(screen.getByText(/Nenhuma das versões é tratada como a correta/)).toBeInTheDocument();
  });

  it("keeps latency, tokens and raw alerts for research mode only", () => {
    const { unmount } = render(<AuditCardView card={ready} />);
    expect(screen.queryByTestId("audit-cost")).not.toBeInTheDocument();
    unmount();

    setResearchMode(true);
    render(<AuditCardView card={ready} />);
    const panel = screen.getByTestId("audit-cost");
    expect(panel).toHaveTextContent("tempo21,7 s");
    expect(panel).toHaveTextContent("gasto2.100 tokens");
    expect(panel).toHaveTextContent("reaproveitou a avaliação às cegas");
    expect(panel).toHaveTextContent('"Profundidade técnica" foi de 4 para 2');
  });

  it("offers no confirm action — the audit never writes to the ATS", () => {
    render(<AuditCardView card={ready} />);
    // Único botão: abrir a comparação, que não grava nada.
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Ver comparação"]);
    expect(screen.queryByText("Confirmar")).not.toBeInTheDocument();
  });

  it("says when nothing diverged", () => {
    const calm: AuditCard = {
      ...ready,
      audit: {
        ...ready.audit,
        comparison: {
          ...ready.audit.comparison!,
          criteria: ready.audit.comparison!.criteria.map((item) => ({
            ...item,
            blindScore: item.originalScore,
            delta: 0,
            divergent: false,
          })),
          recommendation: { original: "yes", blind: "yes", changed: false },
          maxAbsDelta: 0,
          divergentCount: 0,
          alerts: [],
        },
      },
    };
    render(<AuditCardView card={calm} />);
    expect(
      screen.getByText("Com a identidade visível, a sugestão seria a mesma."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("audit-summary")).toHaveTextContent(
      "Nenhum critério mudou 2 pontos ou mais.",
    );
  });

  it("shows the safe failure message and lets the recruiter retry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const failed: AuditCard = {
      ...base,
      audit: {
        ...base.audit,
        status: "falha",
        failureMessage: "A auditoria não foi concluída. Você pode pedir de novo.",
      },
    };
    render(<AuditCardView card={failed} onRetry={onRetry} />);
    expect(screen.getByText(/não foi concluída/)).toBeInTheDocument();
    await user.click(screen.getByTestId("audit-retry"));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
