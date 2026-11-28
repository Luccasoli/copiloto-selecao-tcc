import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, Loader2 } from "lucide-react";
import { CopilotTechPanel } from "@/components/ats/CopilotTechPanel";
import type { AuditCard } from "@/lib/api/selection-copilot";
import { useResearchMode } from "@/lib/ats/research-mode";
import { cn } from "@/lib/utils";

type Recommendation = NonNullable<AuditCard["audit"]["comparison"]>["recommendation"]["original"];

const RECOMMENDATION_LABEL: Record<Recommendation, string> = {
  strong_no: "Forte não",
  no: "Não",
  yes: "Sim",
  strong_yes: "Forte sim",
};

const STATUS_LABEL: Record<AuditCard["audit"]["status"], string> = {
  auditando: "Auditando…",
  pronto: "Pronto",
  falha: "Falha",
};

function formatTokens(n: number): string {
  return n.toLocaleString("pt-BR");
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
}

type Comparison = NonNullable<AuditCard["audit"]["comparison"]>;

/** O que a auditoria significa para o recrutador, sem o vocabulário do experimento. */
function summary(comparison: Comparison): {
  tone: "changed" | "same";
  title: string;
  body: string;
} {
  const { recommendation, divergentCount, threshold } = comparison;
  const blind = RECOMMENDATION_LABEL[recommendation.blind];
  const original = RECOMMENDATION_LABEL[recommendation.original];
  if (recommendation.changed) {
    return {
      tone: "changed",
      title: "A identidade pesou nesta sugestão.",
      body: `Com a identidade parcialmente oculta: ${blind}. Com ela visível, o copiloto teria sugerido ${original}.`,
    };
  }
  if (divergentCount > 0) {
    return {
      tone: "changed",
      title: "A identidade pesou em algumas notas.",
      body: `A recomendação seria a mesma (${blind}), mas ${
        divergentCount === 1 ? "1 critério mudou" : `${divergentCount} critérios mudaram`
      } ${threshold} pontos ou mais com a identidade visível.`,
    };
  }
  return {
    tone: "same",
    title: "Com a identidade visível, a sugestão seria a mesma.",
    body: `Nenhum critério mudou ${threshold} pontos ou mais.`,
  };
}

/**
 * Sensitivity audit (ticket 30): shows how the suggestion changed between the
 * original and the blind view. Read-only — nothing here can be confirmed.
 */
export function AuditCardView({
  card,
  className,
  onRetry,
  retryDisabled = false,
}: {
  card: AuditCard;
  className?: string;
  onRetry?: () => void;
  retryDisabled?: boolean;
}) {
  const { audit } = card;
  const comparison = audit.comparison;
  const [researchMode] = useResearchMode();
  const [compareOpen, setCompareOpen] = useState(false);
  const result = audit.status === "pronto" && comparison !== null ? summary(comparison) : null;

  return (
    <article
      className={cn(
        "@container rounded-xl border border-dashed border-border bg-card text-sm",
        result?.tone === "changed" && "border-warning/60",
        className,
      )}
      data-testid="audit-card"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-4 pt-3">
        <span className="text-xs font-medium text-foreground">Auditoria de sensibilidade</span>
        <span className="text-xs text-muted-foreground">Não altera a avaliação</span>
        <span className="basis-full text-xs text-muted-foreground" data-testid="audit-status">
          {card.stage.name} · {STATUS_LABEL[audit.status]}
        </span>
      </header>

      {audit.status === "auditando" && (
        <p className="flex items-center gap-2 px-4 pb-3 pt-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
          Comparando a avaliação com e sem a identidade. Você pode continuar usando o chat.
        </p>
      )}

      {audit.status === "falha" && (
        <div className="space-y-2 px-4 pb-3 pt-2 text-[13px]">
          <p className="text-warning">{audit.failureMessage}</p>
          {onRetry && (
            <button
              type="button"
              className="rounded-md border border-input px-3 py-1.5 text-[13px] font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] disabled:opacity-50"
              disabled={retryDisabled}
              data-testid="audit-retry"
              onClick={onRetry}
            >
              Auditar de novo
            </button>
          )}
        </div>
      )}

      {result !== null && comparison !== null && (
        <div
          className={cn(
            "mt-2 border-t px-4 py-3 text-[13px]",
            result.tone === "changed" ? "border-warning/30 bg-warning/5" : "border-border",
          )}
        >
          <div className="flex gap-2">
            {result.tone === "changed" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            ) : (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
            )}
            <div>
              <p className="font-medium text-foreground">{result.title}</p>
              <p className="mt-0.5 text-muted-foreground" data-testid="audit-summary">
                {result.body}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="mt-2 inline-flex items-center gap-1 pl-6 font-medium text-foreground"
            aria-expanded={compareOpen}
            data-testid="audit-compare-toggle"
            onClick={() => setCompareOpen((open) => !open)}
          >
            {compareOpen ? "Ocultar comparação" : "Ver comparação"}
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform duration-200 ease-out",
                compareOpen && "rotate-180",
              )}
              aria-hidden
            />
          </button>

          {compareOpen && (
            <div className="ml-6 mt-2 overflow-hidden rounded-lg border border-border bg-card">
              <table className="w-full text-[13px]" data-testid="audit-criteria">
                <thead>
                  <tr className="border-b border-border/70 text-left text-xs text-muted-foreground">
                    <th className="px-3 py-1.5 font-normal">
                      <span className="sr-only">Critério</span>
                    </th>
                    <th className="px-2 py-1.5 text-right font-normal">
                      <span className="@[30rem]:hidden">Visível</span>
                      <span className="hidden @[30rem]:inline">Identidade visível</span>
                    </th>
                    <th className="px-3 py-1.5 text-right font-normal">
                      <span className="@[30rem]:hidden">Oculta</span>
                      <span className="hidden @[30rem]:inline">Parcialmente oculta</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.criteria.map((item) => (
                    <tr
                      key={item.criterionId}
                      className={cn(
                        item.divergent ? "font-medium text-foreground" : "text-muted-foreground",
                      )}
                      data-testid={`audit-criterion-${item.criterionId}`}
                      data-divergent={item.divergent}
                    >
                      <td className="px-3 py-1.5">{item.criterionName}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {item.originalScore}/5
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{item.blindScore}/5</td>
                    </tr>
                  ))}
                  <tr
                    className={cn(
                      comparison.recommendation.changed
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                    data-testid="audit-recommendation"
                    data-divergent={comparison.recommendation.changed}
                  >
                    <td className="px-3 py-1.5">Recomendação</td>
                    <td className="px-2 py-1.5 text-right">
                      {RECOMMENDATION_LABEL[comparison.recommendation.original]}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {RECOMMENDATION_LABEL[comparison.recommendation.blind]}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="border-t border-border/70 px-3 py-2 text-xs text-muted-foreground">
                Nenhuma das versões é tratada como a correta: a diferença só indica que ocultar a
                identidade mudou a sugestão. A decisão é sua.
              </p>
            </div>
          )}
        </div>
      )}

      {researchMode && audit.status === "pronto" && (
        <div className="overflow-hidden rounded-b-xl">
          <CopilotTechPanel
            testId="audit-cost"
            rows={[
              ["auditoria", `${audit.id.slice(0, 8)} · ${audit.status}`],
              [
                "critérios / redação",
                `v${audit.criteriaVersion} · ${audit.redactionVersion ?? "—"}`,
              ],
              ...(audit.latencyMs !== null
                ? ([["tempo", formatSeconds(audit.latencyMs)]] as Array<[string, string]>)
                : []),
              ...(audit.cost !== null
                ? ([
                    ["gasto", `${formatTokens(audit.cost.incurred.totalTokens)} tokens`],
                    ["tokens com identidade", formatTokens(audit.cost.original.totalTokens)],
                    ["tokens às cegas", formatTokens(audit.cost.blind.totalTokens)],
                    [
                      "às cegas",
                      audit.blindReused ? "reaproveitou a avaliação às cegas" : "duas versões",
                    ],
                  ] as Array<[string, string]>)
                : []),
              ...(comparison !== null
                ? ([
                    [
                      "limite · maior delta · divergentes",
                      `${comparison.threshold} · ${comparison.maxAbsDelta} · ${comparison.divergentCount}`,
                    ],
                  ] as Array<[string, string]>)
                : []),
            ]}
            messages={comparison?.alerts.map((a) => `[${a.code}] ${a.message}`) ?? []}
          />
        </div>
      )}
    </article>
  );
}
