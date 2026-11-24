import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, EyeOff, Loader2 } from "lucide-react";
import { CopilotTechPanel } from "@/components/ats/CopilotTechPanel";
import type { EvaluationInsightCard } from "@/lib/api/selection-copilot";
import { useResearchMode } from "@/lib/ats/research-mode";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  displayEvidence,
  draftFromEvaluation,
  type InsightConfirmDraft,
  type SuggestedEvaluation,
} from "./insight-draft";

type InsightRecommendation = SuggestedEvaluation["recommendation"];

export type { InsightConfirmDraft } from "./insight-draft";

const RECOMMENDATION_LABEL: Record<InsightRecommendation, string> = {
  strong_no: "Forte não",
  no: "Não",
  yes: "Sim",
  strong_yes: "Forte sim",
};

const RECOMMENDATIONS = Object.keys(RECOMMENDATION_LABEL) as InsightRecommendation[];

type InsightAlert = SuggestedEvaluation["alerts"][number];

/** Título curto do alerta; o texto do modelo abre ao clicar. */
const ALERT_TITLE: Record<string, string> = {
  screening_resume_conflict: "Questionário e currículo não batem",
  unsupported_score: "Nota sem apoio no currículo",
  missing_evidence: "Falta evidência no currículo",
};

function alertTitle(code: string): string {
  return ALERT_TITLE[code] ?? "Ponto de atenção";
}

function alertKey(alert: InsightAlert): string {
  return `${alert.code}-${alert.criterionId ?? alert.message}`;
}

/** Título da evidência: um trecho citado ou, sem apoio no texto, o que falta. */
function evidenceTitle(supportedByText: boolean): string {
  return supportedByText
    ? "Trecho que sustenta a nota"
    : "O que falta no texto para sustentar a nota";
}

function AlertItem({ alert }: { alert: InsightAlert }) {
  const [open, setOpen] = useState(false);
  return (
    <li
      className="rounded-md border-l-2 border-warning bg-warning/10 px-2.5 py-1.5 text-[13px]"
      data-testid="evaluation-insight-alert"
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left font-medium text-foreground"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
        <span className="flex-1">{alertTitle(alert.code)}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {open && <p className="mt-1 leading-relaxed text-muted-foreground">{alert.message}</p>}
    </li>
  );
}

export function EvaluationInsightCardView({
  card,
  className,
  onRetry,
  retryDisabled = false,
  onConfirm,
  onDiscard,
  actionDisabled = false,
  confirmBlockedReason = null,
  onDraftChange,
}: {
  card: EvaluationInsightCard;
  className?: string;
  onRetry?: () => void;
  retryDisabled?: boolean;
  onConfirm?: (draft: InsightConfirmDraft) => void | Promise<void>;
  onDiscard?: () => void | Promise<void>;
  actionDisabled?: boolean;
  /** When set, Confirmar is unavailable (e.g. application not active). */
  confirmBlockedReason?: string | null;
  /** Latest edited draft, so "aceito, pode salvar" in the chat confirms what is on screen. */
  onDraftChange?: (draft: InsightConfirmDraft) => void;
}) {
  const evaluation = card.insight.suggestedEvaluation;
  const cost = card.insight.cost;
  const showRetry = card.insight.status === "falha" && typeof onRetry === "function";
  const canAct =
    card.insight.status === "pronto" &&
    evaluation !== null &&
    (typeof onConfirm === "function" || typeof onDiscard === "function");
  const rationale = evaluation?.recommendationRationale?.trim() ?? "";
  const alerts = evaluation?.alerts ?? [];
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [researchMode] = useResearchMode();
  const editable = canAct && typeof onConfirm === "function";
  const [draft, setDraft] = useState<InsightConfirmDraft | null>(() =>
    evaluation !== null ? draftFromEvaluation(evaluation) : null,
  );
  const [busyAction, setBusyAction] = useState<"confirm" | "discard" | null>(null);

  useEffect(() => {
    if (draft !== null) onDraftChange?.(draft);
  }, [draft, onDraftChange]);

  async function handleConfirm() {
    if (!draft || typeof onConfirm !== "function" || busyAction !== null) return;
    setBusyAction("confirm");
    try {
      await onConfirm(draft);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDiscard() {
    if (typeof onDiscard !== "function" || busyAction !== null) return;
    setBusyAction("discard");
    try {
      await onDiscard();
    } finally {
      setBusyAction(null);
    }
  }

  function updateResponse(
    criterionId: string,
    patch: Partial<{ score: number; evidence: string }>,
  ) {
    setDraft((prev) => {
      if (prev === null) return prev;
      return {
        ...prev,
        responses: prev.responses.map((row) =>
          row.criterionId === criterionId ? { ...row, ...patch } : row,
        ),
      };
    });
  }

  const disabled = actionDisabled || busyAction !== null;
  const provisional = card.insight.status !== "confirmado";
  const shownRecommendation = draft?.recommendation ?? evaluation?.recommendation ?? null;
  const criterionIds = new Set(evaluation?.responses.map((response) => response.criterionId));
  // Alerta sem critério (ou de um critério fora da lista) vale para a avaliação inteira.
  const generalAlerts = alerts.filter(
    (alert) => alert.criterionId == null || !criterionIds.has(alert.criterionId),
  );

  return (
    <article
      className={cn(
        "@container rounded-xl border bg-card text-sm",
        provisional ? "border-dashed border-muted-foreground/40" : "border-border",
        className,
      )}
      data-testid="evaluation-insight-card"
    >
      {card.insight.status === "analisando" && (
        <p className="flex items-center gap-2 px-4 py-4 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />O copiloto está lendo
          currículo e respostas. Isso pode levar até um minuto.
        </p>
      )}

      {card.insight.status === "falha" && (
        <div className="space-y-2 px-4 py-4 text-[13px]">
          <p className="text-warning">
            A análise falhou para esta inscrição. Você pode tentar de novo.
          </p>
          {showRetry && (
            <button
              type="button"
              className="rounded-md border border-input px-3 py-1.5 text-[13px] font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] disabled:opacity-50"
              disabled={retryDisabled}
              data-testid="evaluation-insight-retry"
              onClick={onRetry}
            >
              Tentar de novo
            </button>
          )}
        </div>
      )}

      {evaluation !== null && draft !== null && shownRecommendation !== null && (
        <div className="px-4 pb-4 pt-3.5">
          <section aria-label="Recomendação">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground">Recomendação sugerida</div>
              <span
                className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
                title="Ainda não é avaliação oficial: só vai para o ATS se você confirmar."
                data-testid="evaluation-insight-provisional"
              >
                {provisional ? "Sugestão" : "Gravada no ATS"}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[22px] font-semibold leading-tight tracking-[-0.01em]">
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  shownRecommendation === "strong_no" || shownRecommendation === "no"
                    ? "bg-destructive"
                    : "bg-success",
                )}
                aria-hidden
              />
              {RECOMMENDATION_LABEL[shownRecommendation]}
            </div>
            {card.insight.redactionVersion != null && (
              <span
                className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground"
                title="O modelo leu currículo e respostas sem nome, contato e marcadores de gênero."
                data-testid="evaluation-insight-blind-badge"
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden />
                Avaliado com identidade parcialmente oculta
              </span>
            )}
          </section>

          {generalAlerts.length > 0 && (
            <ul className="mt-3 space-y-1.5" aria-label="Pontos de atenção">
              {generalAlerts.map((alert) => (
                <AlertItem key={alertKey(alert)} alert={alert} />
              ))}
            </ul>
          )}

          {rationale.length > 0 && (
            <section aria-label="Por quê" className="mt-3">
              <h4 className="text-xs text-muted-foreground">Por quê</h4>
              <p
                className="mt-0.5 text-[13px] leading-relaxed text-foreground"
                data-testid="evaluation-insight-rationale"
              >
                {rationale}
              </p>
            </section>
          )}

          {evaluation.responses.length > 0 && (
            <section aria-label="Notas" className="mt-3">
              <h4 className="mb-1.5 text-xs text-muted-foreground">Notas por critério</h4>
              <ul className="space-y-1.5">
                {evaluation.responses.map((response) => {
                  const row = draft.responses.find(
                    (item) => item.criterionId === response.criterionId,
                  ) ?? {
                    criterionId: response.criterionId,
                    score: response.score,
                    evidence: displayEvidence(response),
                  };
                  return (
                    <li
                      key={response.criterionId}
                      data-testid={`evaluation-insight-criterion-${response.criterionId}`}
                    >
                      <div className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="font-medium text-foreground">
                          {response.criterionName}
                          {!response.supportedByText && (
                            <span className="ml-2 whitespace-nowrap rounded bg-warning/15 px-1.5 py-0.5 text-[11px] font-normal text-warning">
                              sem apoio no texto
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1" aria-hidden>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <span
                              key={n}
                              className={cn(
                                "h-1.5 w-3 rounded-full",
                                n <= row.score ? "bg-primary" : "bg-muted",
                              )}
                            />
                          ))}
                        </span>
                        {!editable && (
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {response.score}/5
                          </span>
                        )}
                        {editable && (
                          <span className="shrink-0 tabular-nums font-medium">{row.score}/5</span>
                        )}
                      </div>
                      {alerts.some((alert) => alert.criterionId === response.criterionId) && (
                        <ul className="mt-1.5 space-y-1.5" aria-label="Pontos de atenção">
                          {alerts
                            .filter((alert) => alert.criterionId === response.criterionId)
                            .map((alert) => (
                              <AlertItem key={alertKey(alert)} alert={alert} />
                            ))}
                        </ul>
                      )}
                      {detailsOpen && (
                        <div className="mt-2 space-y-2">
                          {editable ? (
                            <>
                              <div className="flex items-center justify-between gap-3">
                                <Label className="text-xs text-muted-foreground">
                                  Sua nota (1 a 5)
                                </Label>
                                <Select
                                  value={String(row.score)}
                                  onValueChange={(value) =>
                                    updateResponse(response.criterionId, {
                                      score: Number(value),
                                    })
                                  }
                                  disabled={disabled}
                                >
                                  <SelectTrigger
                                    className="h-8 w-[4.5rem]"
                                    aria-label={`Nota de ${response.criterionName}`}
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <SelectItem key={n} value={String(n)}>
                                        {n}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <Label
                                htmlFor={`insight-evidence-${response.criterionId}`}
                                className="text-xs text-muted-foreground"
                              >
                                {evidenceTitle(response.supportedByText)}
                              </Label>
                              <Textarea
                                id={`insight-evidence-${response.criterionId}`}
                                value={row.evidence}
                                onChange={(event) =>
                                  updateResponse(response.criterionId, {
                                    evidence: event.target.value,
                                  })
                                }
                                rows={4}
                                disabled={disabled}
                                className="text-[13px] leading-relaxed"
                                aria-label={`Evidência de ${response.criterionName}`}
                                data-testid={`evaluation-insight-evidence-${response.criterionId}`}
                              />
                            </>
                          ) : (
                            <>
                              <div className="text-xs text-muted-foreground">
                                {evidenceTitle(response.supportedByText)}
                              </div>
                              <blockquote className="whitespace-pre-line border-l-2 border-border pl-3 text-[13px] leading-relaxed text-muted-foreground">
                                {displayEvidence(response)}
                              </blockquote>
                            </>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {detailsOpen && editable && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <Label
                htmlFor={`insight-rec-${card.insight.id}`}
                className="text-xs text-muted-foreground"
              >
                Sua recomendação (vale para a avaliação inteira)
              </Label>
              <Select
                value={draft.recommendation}
                onValueChange={(value) =>
                  setDraft((prev) =>
                    prev === null
                      ? prev
                      : {
                          ...prev,
                          recommendation: value as InsightRecommendation,
                        },
                  )
                }
                disabled={disabled}
              >
                <SelectTrigger
                  id={`insight-rec-${card.insight.id}`}
                  className="h-8 w-40"
                  data-testid="evaluation-insight-recommendation"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RECOMMENDATIONS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {RECOMMENDATION_LABEL[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="mt-3 flex items-center text-[13px]">
            <button
              type="button"
              className="ml-auto inline-flex items-center gap-1 font-medium text-foreground"
              aria-expanded={detailsOpen}
              data-testid="evaluation-insight-details-toggle"
              onClick={() => setDetailsOpen((open) => !open)}
            >
              {detailsOpen
                ? "Menos detalhes"
                : editable
                  ? "Ver detalhes e ajustar"
                  : "Ver detalhes"}
              <ChevronDown
                className={cn(
                  "h-4 w-4 transition-transform duration-200 ease-out",
                  detailsOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>
          </div>
        </div>
      )}

      {canAct && (
        <div
          className="flex items-center gap-2 rounded-b-xl border-t border-border px-4 py-3"
          data-testid="evaluation-insight-actions"
        >
          {confirmBlockedReason !== null && confirmBlockedReason.length > 0 ? (
            <span
              className="min-w-0 flex-1 text-xs text-muted-foreground"
              data-testid="evaluation-insight-confirm-blocked"
            >
              {confirmBlockedReason}
            </span>
          ) : (
            <span className="min-w-0 flex-1 text-xs text-muted-foreground">
              <span className="hidden @[24rem]:inline">
                Nada é gravado no ATS até você confirmar.
              </span>
            </span>
          )}
          {typeof onDiscard === "function" && (
            <button
              type="button"
              className="rounded-md px-3 py-1.5 text-[13px] text-muted-foreground transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] disabled:opacity-50"
              disabled={disabled}
              data-testid="evaluation-insight-discard"
              onClick={() => {
                void handleDiscard();
              }}
            >
              {busyAction === "discard" ? "Descartando…" : "Descartar"}
            </button>
          )}
          {typeof onConfirm === "function" && (
            <button
              type="button"
              className="rounded-md bg-primary px-4 py-1.5 text-[13px] font-medium text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
              disabled={disabled}
              data-testid="evaluation-insight-confirm"
              onClick={() => {
                void handleConfirm();
              }}
            >
              {busyAction === "confirm" ? "Gravando…" : "Confirmar"}
            </button>
          )}
        </div>
      )}

      {researchMode && cost !== null && (
        <div className="overflow-hidden rounded-b-xl">
          <CopilotTechPanel
            testId="evaluation-insight-cost"
            rows={[
              ["insight", `${card.insight.id.slice(0, 8)} · ${card.insight.status}`],
              [
                "critérios / redação",
                `v${card.insight.criteriaVersion} · ${card.insight.redactionVersion ?? "sem redação"}`,
              ],
              [
                "custo",
                `${cost.totalTokens.toLocaleString("pt-BR")} tokens (${cost.promptTokens.toLocaleString("pt-BR")} prompt + ${cost.completionTokens.toLocaleString("pt-BR")} completion)`,
              ],
            ]}
          />
        </div>
      )}
    </article>
  );
}
