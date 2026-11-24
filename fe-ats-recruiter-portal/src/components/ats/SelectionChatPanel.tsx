import { useEffect, useRef, useState, type RefObject } from "react";
import { AssistantText } from "./AssistantText";
import { openSuggestionDraft } from "./insight-draft";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleSlash,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AssistantComposer } from "@/components/ats/AssistantComposer";
import { AuditCardView } from "@/components/ats/AuditCardView";
import {
  EvaluationInsightCardView,
  type InsightConfirmDraft,
} from "@/components/ats/EvaluationInsightCardView";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { createInFlightGate } from "@/lib/ats/assistantInFlight";
import { applicationKeys } from "@/lib/ats/application-queries";
import { delegatedRecruiterIdForActor } from "@/lib/ats/recruiter-ids";
import { newClientUuid } from "@/lib/id";
import { personFirstName, personInitials } from "@/lib/ats/person-name";
import {
  AUDIT_CHIP_MESSAGE,
  confirmSelectionInsight,
  discardSelectionInsight,
  EVALUATE_CHIP_MESSAGE,
  fetchSelectionAudit,
  EXPLAIN_CHIP_MESSAGE,
  formatSelectionTurnError,
  JOB_QUEUE_CHIP_MESSAGE,
  selectionChatTurn,
  type AuditCard,
  type ConfirmQuestionCard,
  type EvaluationInsightCard,
  type SelectionChatCard,
  type SelectionChatTurnLlmMeta,
} from "@/lib/api/selection-copilot";
import { isEvaluateIntent, prefersJobScopedTurn } from "@/lib/api/selection-chat-intent";
import { EVALUATION_RECOMMENDATION_LABELS, type ApplicationStatus } from "@/lib/ats/types";
import { cn } from "@/lib/utils";

type SelectionChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "card"; card: SelectionChatCard; llm: SelectionChatTurnLlmMeta }
  | { id: string; role: "assistant"; text: string; tone?: "success" | "neutral" }
  // "Grava aí" pelo chat: mostra o que será gravado; só o clique em Gravar (ou um "sim") grava.
  | { id: string; role: "confirm_prompt"; prompt: ConfirmQuestionCard; open: boolean };

const LOCAL_ANALYZING_INSIGHT_ID = "local-analisando";

function newId() {
  return newClientUuid();
}

function initialAssistantMessage(applicationId: string | null, candidateLabel: string | null) {
  if (applicationId) {
    return `Conversa sobre ${candidateLabel ?? "a inscrição selecionada"}.`;
  }
  return "Pergunte sobre a fila desta vaga (quantos inscritos, etapas, status). Para avaliar uma pessoa, use “Conversar” no quadro.";
}

function cardNarrative(card: SelectionChatCard): string | null {
  const text = card.assistantMessage?.trim();
  return text ? text : null;
}

function cardAsArtifact(card: SelectionChatCard): SelectionChatCard {
  return { ...card, assistantMessage: null };
}

function buildAnalyzingPlaceholderCard(input: {
  jobId: string;
  applicationId: string;
  delegatedRecruiterId: string;
  candidateLabel: string | null;
}): EvaluationInsightCard {
  return {
    kind: "evaluation_insight",
    scope: {
      jobId: input.jobId,
      applicationId: input.applicationId,
      delegatedRecruiterId: input.delegatedRecruiterId,
    },
    candidate: {
      id: "pending",
      name: input.candidateLabel ?? "Candidato",
    },
    stage: { id: "pending", name: "—" },
    insight: {
      id: LOCAL_ANALYZING_INSIGHT_ID,
      status: "analisando",
      criteriaVersion: 0,
      suggestedEvaluation: null,
      cost: null,
      errorDetail: null,
    },
    assistantMessage: null,
  };
}

function withoutLocalAnalyzingCard(messages: SelectionChatMessage[]): SelectionChatMessage[] {
  return messages.filter(
    (item) =>
      !(
        item.role === "card" &&
        item.card.kind === "evaluation_insight" &&
        item.card.insight.id === LOCAL_ANALYZING_INSIGHT_ID
      ),
  );
}

function withoutInsightCard(
  messages: SelectionChatMessage[],
  insightId: string,
): SelectionChatMessage[] {
  return messages.filter(
    (item) =>
      !(
        item.role === "card" &&
        item.card.kind === "evaluation_insight" &&
        item.card.insight.id === insightId
      ),
  );
}

function withoutAuditCard(
  messages: SelectionChatMessage[],
  auditId: string,
): SelectionChatMessage[] {
  return messages.filter(
    (item) =>
      !(item.role === "card" && item.card.kind === "audit" && item.card.audit.id === auditId),
  );
}

/** Replace a polled audit in place (ticket 30). */
function withAuditUpdate(
  messages: SelectionChatMessage[],
  audit: AuditCard["audit"],
): SelectionChatMessage[] {
  return messages.map((item) =>
    item.role === "card" && item.card.kind === "audit" && item.card.audit.id === audit.id
      ? { ...item, card: { ...item.card, audit } }
      : item,
  );
}

const AUDIT_POLL_MS = 3000;

const NO_ANSWER_TEXT =
  "Não consegui responder agora: o modelo de IA não respondeu. Tente de novo em instantes.";

function appendCardTurn(
  prev: SelectionChatMessage[],
  card: SelectionChatCard,
  llm: SelectionChatTurnLlmMeta,
): SelectionChatMessage[] {
  let next = withoutLocalAnalyzingCard(prev);
  if (card.kind === "evaluation_insight") {
    next = withoutInsightCard(next, card.insight.id);
  }
  if (card.kind === "audit") {
    next = withoutAuditCard(next, card.audit.id);
  }
  const narrative = cardNarrative(card);
  // Perguntas livres (fila ou inscrição): só a resposta; sem resposta do modelo, avisa o erro.
  if (card.kind === "application_list" || card.kind === "application_context") {
    const answered = narrative !== null && llm.enabled && !llm.warning;
    next.push({ id: newId(), role: "assistant", text: answered ? narrative : NO_ANSWER_TEXT });
    return next;
  }
  if (narrative !== null) {
    next.push({ id: newId(), role: "assistant", text: narrative });
  }
  next.push({
    id: newId(),
    role: "card",
    card: cardAsArtifact(card),
    llm,
  });
  return next;
}

/** Perguntas prontas no chat vazio: clicar envia a pergunta. */
const JOB_EXAMPLES = [
  "Quem está inscrito nesta vaga?",
  "Quantos inscritos em cada etapa?",
  "Quem está em Entrevista?",
];
const PERSON_EXAMPLES = ["Qual a etapa atual desta pessoa?", "O que ela respondeu na triagem?"];

/** O clique num botão aparece no chat com o nome do botão, como mensagem do recrutador. */
function chipBubbleText(message: string, candidateLabel: string | null): string | null {
  switch (message) {
    case EVALUATE_CHIP_MESSAGE:
      return candidateLabel ? `Avaliar ${candidateLabel.split(" ")[0]}` : "Avaliar";
    case AUDIT_CHIP_MESSAGE:
      return "Auditar";
    case EXPLAIN_CHIP_MESSAGE:
      return "Por que esta sugestão?";
    case JOB_QUEUE_CHIP_MESSAGE:
      return "Inscritos desta vaga";
    default:
      return null;
  }
}

function SelectionChatShell({
  applicationId,
  applicationStatus,
  candidateLabel,
  stageLabel,
  evaluationBlockedReason,
  onClearSelection,
  messages,
  draft,
  busy,
  expanded,
  messagesRef,
  onToggleExpanded,
  onDraftChange,
  onSubmit,
  onRunTurn,
  onConfirmInsight,
  onDiscardInsight,
  onInsightDraftChange,
  onConfirmPrompt,
  onCancelPrompt,
}: {
  applicationId: string | null;
  applicationStatus: ApplicationStatus | null;
  candidateLabel: string | null;
  stageLabel: string | null;
  /** Fora da Triagem, Avaliar e Auditar ficam desabilitados com este motivo. */
  evaluationBlockedReason: string | null;
  onClearSelection?: () => void;
  messages: SelectionChatMessage[];
  draft: string;
  busy: boolean;
  expanded: boolean;
  messagesRef: RefObject<HTMLDivElement | null>;
  onToggleExpanded: () => void;
  onDraftChange: (value: string) => void;
  onSubmit: (raw: string) => void;
  onRunTurn: (message: string, options?: { forceJobScope?: boolean }) => void;
  onConfirmInsight: (card: EvaluationInsightCard, draft: InsightConfirmDraft) => Promise<void>;
  onDiscardInsight: (card: EvaluationInsightCard) => Promise<void>;
  onInsightDraftChange: (insightId: string, draft: InsightConfirmDraft) => void;
  onConfirmPrompt: (messageId: string, prompt: ConfirmQuestionCard) => void;
  onCancelPrompt: (messageId: string) => void;
}) {
  const hasUserTurn = messages.some((message) => message.role === "user");
  const showEmptyHint = !hasUserTurn && !busy;
  const name = candidateLabel ?? "esta pessoa";
  const firstName = candidateLabel ? personFirstName(candidateLabel) : "esta pessoa";
  const hasReadyInsight = messages.some(
    (m) =>
      m.role === "card" &&
      m.card.kind === "evaluation_insight" &&
      m.card.insight.status === "pronto",
  );
  const secondaryButton =
    "inline-flex items-center gap-1.5 rounded-md border border-input px-3 py-2 text-[13px] text-foreground transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] disabled:opacity-50";

  // Com um cartão em andamento no fim do chat, ele já mostra a espera; o "Aguarde…" repetiria.
  const lastMessage = messages[messages.length - 1];
  const lastCardShowsProgress =
    lastMessage?.role === "card" &&
    ((lastMessage.card.kind === "evaluation_insight" &&
      lastMessage.card.insight.status === "analisando") ||
      (lastMessage.card.kind === "audit" && lastMessage.card.audit.status === "auditando"));

  return (
    <div
      className={cn(
        "@container flex h-full min-h-0 flex-col overflow-hidden",
        expanded ? "rounded-lg" : undefined,
      )}
      data-testid="selection-chat-shell"
      data-mode={expanded ? "expanded" : "docked"}
    >
      <header className="flex items-center gap-3 border-b border-border bg-gradient-to-b from-accent/70 to-accent/20 px-4 py-3 @[32rem]:px-5">
        {applicationId ? (
          <>
            <span className="relative shrink-0" aria-hidden>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-card text-xs font-semibold text-accent-foreground ring-1 ring-border">
                {personInitials(name)}
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                <Sparkles className="h-2.5 w-2.5" />
              </span>
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <h3 className="truncate text-sm font-semibold" title={name}>
                {name}
              </h3>
              <p
                className="truncate text-xs text-muted-foreground"
                title={stageLabel ? `${stageLabel} · Copiloto de seleção` : undefined}
              >
                {stageLabel ? `${stageLabel} · ` : ""}Copiloto de seleção
              </p>
            </div>
            {onClearSelection && (
              <button
                type="button"
                className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                aria-label="Voltar ao panorama da vaga"
                title="Voltar ao panorama da vaga"
                onClick={onClearSelection}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </>
        ) : (
          <>
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm"
              aria-hidden
            >
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                Copiloto de seleção
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent-foreground">
                  IA
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Panorama da vaga · sugere, você decide
              </p>
            </div>
          </>
        )}
        <button
          type="button"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
          data-testid="selection-chat-expand-toggle"
          aria-label={expanded ? "Recolher chat" : "Expandir chat"}
          title={expanded ? "Recolher chat" : "Expandir chat"}
          onClick={onToggleExpanded}
        >
          {expanded ? (
            <Minimize2 className="h-4 w-4" aria-hidden />
          ) : (
            <Maximize2 className="h-4 w-4" aria-hidden />
          )}
        </button>
      </header>

      {applicationId !== null && (
        <div className="flex flex-wrap items-center gap-2 px-4 pt-3 @[32rem]:px-5">
          <>
            <button
              type="button"
              className="rounded-md bg-primary px-3.5 py-2 text-[13px] font-medium text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
              disabled={busy || evaluationBlockedReason !== null}
              title={evaluationBlockedReason ?? undefined}
              data-testid="evaluate-chip"
              aria-label={EVALUATE_CHIP_MESSAGE}
              onClick={() => void onRunTurn(EVALUATE_CHIP_MESSAGE)}
            >
              Avaliar {firstName}
            </button>
            {hasReadyInsight && (
              <button
                type="button"
                className={secondaryButton}
                disabled={busy || evaluationBlockedReason !== null}
                data-testid="audit-chip"
                aria-label={AUDIT_CHIP_MESSAGE}
                title="Compara a sugestão com e sem a identidade da pessoa"
                onClick={() => void onRunTurn(AUDIT_CHIP_MESSAGE)}
              >
                Auditar
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                className={secondaryButton}
                disabled={busy}
                data-testid="selection-chat-more"
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden />
                Mais
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                {!hasReadyInsight && (
                  <DropdownMenuItem
                    data-testid="audit-chip"
                    disabled={evaluationBlockedReason !== null}
                    onSelect={() => void onRunTurn(AUDIT_CHIP_MESSAGE)}
                  >
                    {AUDIT_CHIP_MESSAGE}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  data-testid="explain-chip"
                  // Só explica uma sugestão que está na tela (fora da Triagem nunca há uma).
                  disabled={!hasReadyInsight}
                  onSelect={() => void onRunTurn(EXPLAIN_CHIP_MESSAGE)}
                >
                  {EXPLAIN_CHIP_MESSAGE}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void onRunTurn(JOB_QUEUE_CHIP_MESSAGE, { forceJobScope: true })}
                >
                  {JOB_QUEUE_CHIP_MESSAGE}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {evaluationBlockedReason !== null && (
              <p
                className="basis-full text-xs text-muted-foreground"
                data-testid="evaluation-blocked-reason"
              >
                {evaluationBlockedReason}
              </p>
            )}
          </>
        </div>
      )}

      <div
        ref={messagesRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 @[32rem]:px-5"
      >
        {messages.map((message, index) => {
          if (message.role === "user") {
            return (
              <div
                key={message.id}
                className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-sm"
              >
                {chipBubbleText(message.text, candidateLabel) ?? message.text}
              </div>
            );
          }

          if (message.role === "confirm_prompt") {
            const { prompt } = message;
            return (
              <div
                key={message.id}
                className="rounded-lg border border-border bg-card px-3 py-3 text-sm"
                data-testid="confirm-prompt"
              >
                <p className="text-foreground">{prompt.assistantMessage}</p>
                <dl className="mt-2 space-y-1 text-[13px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Recomendação</dt>
                    <dd className="font-medium">
                      {EVALUATION_RECOMMENDATION_LABELS[prompt.summary.recommendation]}
                    </dd>
                  </div>
                  {prompt.summary.responses.map((response) => (
                    <div key={response.criterionName} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{response.criterionName}</dt>
                      <dd className="tabular-nums">{response.score}/5</dd>
                    </div>
                  ))}
                </dl>
                {message.open && (
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      className="rounded-md px-3 py-1.5 text-[13px] text-muted-foreground transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] disabled:opacity-50"
                      disabled={busy}
                      data-testid="confirm-prompt-cancel"
                      onClick={() => onCancelPrompt(message.id)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="rounded-md bg-primary px-4 py-1.5 text-[13px] font-medium text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
                      disabled={busy}
                      data-testid="confirm-prompt-save"
                      onClick={() => onConfirmPrompt(message.id, prompt)}
                    >
                      Gravar
                    </button>
                  </div>
                )}
              </div>
            );
          }

          if (message.role === "assistant" && message.tone !== undefined) {
            return (
              <p
                key={message.id}
                role="status"
                className={cn(
                  "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px]",
                  message.tone === "success"
                    ? "border-success/30 bg-success/10 text-foreground"
                    : "border-border bg-muted text-muted-foreground",
                )}
              >
                {message.tone === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                ) : (
                  <CircleSlash className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                )}
                {message.text}
              </p>
            );
          }

          if (message.role === "assistant") {
            const next = messages[index + 1];
            // Legenda pequena só para a frase que apresenta o cartão de avaliação ou de
            // auditoria; antes da fila ou do contexto da inscrição, o texto é a resposta.
            const leadsCard =
              next !== undefined &&
              ((next.role === "card" &&
                (next.card.kind === "evaluation_insight" || next.card.kind === "audit")) ||
                next.role === "confirm_prompt" ||
                (next.role === "assistant" && next.tone !== undefined));
            // Abertura da conversa: só no panorama da vaga e antes da primeira pergunta
            // (com uma pessoa selecionada, o topo do chat já diz sobre quem é).
            if (index === 0 && (hasUserTurn || applicationId !== null)) return null;
            // Os cartões de sugestão e de auditoria já dizem o que são e em que pé estão;
            // a frase que os apresenta só repetiria.
            if (
              next?.role === "card" &&
              (next.card.kind === "evaluation_insight" || next.card.kind === "audit")
            )
              return null;
            return (
              <div
                key={message.id}
                className={cn(
                  "whitespace-pre-wrap",
                  leadsCard ? "text-xs text-muted-foreground" : "text-sm text-foreground",
                  index === 0 && "text-[13px] text-muted-foreground",
                )}
              >
                <AssistantText text={message.text} />
              </div>
            );
          }

          if (message.card.kind === "audit") {
            const auditCard = message.card;
            return (
              <div
                key={message.id}
                className="w-full max-w-full space-y-2 duration-200 ease-out animate-in fade-in slide-in-from-bottom-2 @[40rem]:max-w-[48rem]"
              >
                <AuditCardView
                  card={auditCard}
                  onRetry={
                    auditCard.audit.status === "falha" && applicationId !== null
                      ? () => {
                          void onRunTurn(AUDIT_CHIP_MESSAGE);
                        }
                      : undefined
                  }
                  retryDisabled={busy}
                />
              </div>
            );
          }

          // Fila e contexto da inscrição não viram card: a resposta vem só em texto.
          if (message.card.kind !== "evaluation_insight") return null;
          const insightCard = message.card;
          return (
            <div
              key={message.id}
              className="w-full max-w-full space-y-2 duration-200 ease-out animate-in fade-in slide-in-from-bottom-2 @[40rem]:max-w-[48rem]"
            >
              <EvaluationInsightCardView
                key={insightCard.insight.id}
                card={insightCard}
                onRetry={
                  insightCard.insight.status === "falha" && applicationId !== null
                    ? () => {
                        void onRunTurn(EVALUATE_CHIP_MESSAGE);
                      }
                    : undefined
                }
                retryDisabled={busy}
                onConfirm={
                  insightCard.insight.status === "pronto" && applicationStatus === "active"
                    ? (draftValue) => onConfirmInsight(insightCard, draftValue)
                    : undefined
                }
                onDiscard={
                  insightCard.insight.status === "pronto"
                    ? () => onDiscardInsight(insightCard)
                    : undefined
                }
                onDraftChange={(draftValue) =>
                  onInsightDraftChange(insightCard.insight.id, draftValue)
                }
                confirmBlockedReason={
                  insightCard.insight.status === "pronto" &&
                  applicationStatus !== null &&
                  applicationStatus !== "active"
                    ? "Só é possível confirmar em inscrições ativas."
                    : null
                }
                actionDisabled={busy}
              />
              {message.llm.warning && (
                <p className="text-xs text-warning">
                  Modelo indisponível — exibindo apenas contexto MCP.
                </p>
              )}
            </div>
          );
        })}

        {showEmptyHint && (
          <div className="pt-2 text-center" data-testid="selection-chat-empty">
            <p className="text-[13px] text-muted-foreground">
              {applicationId
                ? `Peça uma avaliação de ${firstName} ou pergunte algo abaixo.`
                : "Escolha uma pergunta abaixo ou escreva a sua."}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {(applicationId ? PERSON_EXAMPLES : JOB_EXAMPLES).map((example) => (
                <button
                  key={example}
                  type="button"
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-[13px] text-foreground transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]"
                  disabled={busy}
                  title="Envia esta pergunta ao copiloto"
                  onClick={() => void onRunTurn(example)}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}

        {busy && !lastCardShowsProgress && (
          <p
            className="flex items-center gap-2 text-[13px] text-muted-foreground"
            data-testid="selection-chat-busy"
            aria-live="polite"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Aguarde…
          </p>
        )}
      </div>

      <div className="border-t border-border px-4 py-3 @[32rem]:px-5">
        <AssistantComposer
          compact
          draft={draft}
          busy={busy}
          placeholder={
            applicationId
              ? "Ex.: Qual a etapa atual desta pessoa?"
              : "Ex.: Quantos inscritos? Quem está em Entrevista?"
          }
          onDraftChange={onDraftChange}
          onSubmit={onSubmit}
        />
      </div>
    </div>
  );
}

export function SelectionChatPanel({
  jobId,
  actorId,
  applicationId,
  applicationStatus = null,
  candidateLabel,
  stageLabel = null,
  evaluationBlockedReason = null,
  onClearSelection,
}: {
  jobId: string;
  actorId: string;
  applicationId: string | null;
  applicationStatus?: ApplicationStatus | null;
  candidateLabel: string | null;
  stageLabel?: string | null;
  evaluationBlockedReason?: string | null;
  onClearSelection?: () => void;
}) {
  const queryClient = useQueryClient();
  /** Edits the recruiter made on each suggestion card, for "aceito, pode salvar". */
  const editedDraftsRef = useRef(new Map<string, InsightConfirmDraft>());
  /** Application whose "sim" the copilot is waiting for (classifier read a confirmation). */
  const pendingConfirmRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<SelectionChatMessage[]>(() => [
    {
      id: newId(),
      role: "assistant",
      text: initialAssistantMessage(applicationId, candidateLabel),
    },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const gateRef = useRef(createInFlightGate());

  useEffect(() => {
    const el = messagesRef.current;
    if (!el) return;
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, busy, expanded]);

  useEffect(() => {
    setMessages([
      {
        id: newId(),
        role: "assistant",
        text: initialAssistantMessage(applicationId, candidateLabel),
      },
    ]);
    setDraft("");
  }, [applicationId, candidateLabel, actorId]);

  const runningAuditIds = messages
    .flatMap((item) =>
      item.role === "card" && item.card.kind === "audit" && item.card.audit.status === "auditando"
        ? [item.card.audit.id]
        : [],
    )
    .join(",");

  useEffect(() => {
    if (runningAuditIds.length === 0) return;
    let cancelled = false;
    const timer = setInterval(() => {
      for (const auditId of runningAuditIds.split(",")) {
        void fetchSelectionAudit(auditId)
          .then((audit) => {
            if (!cancelled && audit !== null && audit.status !== "auditando") {
              setMessages((prev) => withAuditUpdate(prev, audit));
            }
          })
          .catch(() => undefined);
      }
    }, AUDIT_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [runningAuditIds]);

  async function runTurn(message: string, options?: { forceJobScope?: boolean }) {
    if (!message || busy || !gateRef.current.tryBegin()) return;

    let delegatedRecruiterId: string;
    try {
      delegatedRecruiterId = delegatedRecruiterIdForActor(actorId);
    } catch {
      gateRef.current.end();
      const text = "Recrutador da sessão não reconhecido.";
      toast.error(text);
      return;
    }

    const useJobScope =
      options?.forceJobScope === true || applicationId === null || prefersJobScopedTurn(message);

    const scopedApplicationId = useJobScope ? undefined : applicationId;
    const showOptimisticEvaluate = scopedApplicationId !== undefined && isEvaluateIntent(message);

    setDraft("");
    setBusy(true);
    setMessages((prev) => {
      // A new turn closes any open "Gravar?" card: its summary may no longer match the draft.
      const next: SelectionChatMessage[] = [
        ...prev.map((item) => (item.role === "confirm_prompt" ? { ...item, open: false } : item)),
        { id: newId(), role: "user", text: message },
      ];
      if (showOptimisticEvaluate && scopedApplicationId !== undefined) {
        next.push({
          id: newId(),
          role: "card",
          card: buildAnalyzingPlaceholderCard({
            jobId,
            applicationId: scopedApplicationId,
            delegatedRecruiterId,
            candidateLabel,
          }),
          llm: { enabled: true },
        });
      }
      return next;
    });

    // A "sim" only counts right after the copilot asked for it, on the same application.
    const awaitingConfirmation =
      scopedApplicationId !== undefined && pendingConfirmRef.current === scopedApplicationId;
    pendingConfirmRef.current = null;

    try {
      const openDraft =
        scopedApplicationId !== undefined
          ? openSuggestionDraft(messages, scopedApplicationId, editedDraftsRef.current)
          : null;
      const result = await selectionChatTurn({
        jobId,
        ...(scopedApplicationId !== undefined ? { applicationId: scopedApplicationId } : {}),
        delegatedRecruiterId,
        message,
        ...(openDraft !== null ? { draft: openDraft } : {}),
        ...(awaitingConfirmation ? { awaitingConfirmation: true } : {}),
      });

      if (!result.ok) {
        const text = formatSelectionTurnError(result.error);
        setMessages((prev) => [
          ...withoutLocalAnalyzingCard(prev),
          { id: newId(), role: "assistant", text },
        ]);
        toast.error(text);
        return;
      }

      const turnCard = result.data.card;
      if (turnCard.kind === "help") {
        setMessages((prev) => [
          ...withoutLocalAnalyzingCard(prev),
          { id: newId(), role: "assistant", text: turnCard.assistantMessage },
        ]);
        return;
      }
      if (turnCard.kind === "confirm_question") {
        pendingConfirmRef.current = turnCard.applicationId;
        setMessages((prev) => [
          ...prev,
          { id: newId(), role: "confirm_prompt", prompt: turnCard, open: true },
        ]);
        return;
      }
      if (turnCard.kind === "confirmation") {
        editedDraftsRef.current.delete(turnCard.insightId);
        replaceInsightCardWithMessage(
          turnCard.insightId,
          "Sugestão confirmada pelo chat.",
          "success",
        );
        setMessages((prev) => [
          ...prev,
          {
            id: newId(),
            role: "assistant",
            text: "Avaliação oficial gravada no ATS. Veja no detalhe da inscrição.",
            tone: "success",
          },
        ]);
        toast.success("Avaliação gravada.");
        await queryClient.invalidateQueries({
          queryKey: applicationKeys.detail(actorId, turnCard.applicationId),
        });
        return;
      }

      setMessages((prev) => appendCardTurn(prev, turnCard, result.data.llm));

      if (result.data.llm.warning) {
        toast.warning("Resposta do modelo indisponível; contexto MCP exibido.");
      }
    } catch {
      const text = "Falha de rede ao contactar o copiloto de seleção.";
      setMessages((prev) => [
        ...withoutLocalAnalyzingCard(prev),
        { id: newId(), role: "assistant", text },
      ]);
      toast.error(text);
    } finally {
      gateRef.current.end();
      setBusy(false);
    }
  }

  async function handleSubmit(raw: string) {
    await runTurn(raw.trim());
  }

  function resolveDelegatedRecruiterId(): string | null {
    try {
      return delegatedRecruiterIdForActor(actorId);
    } catch {
      toast.error("Recrutador da sessão não reconhecido.");
      return null;
    }
  }

  /**
   * Troca o cartão pelo resultado (gravado ou descartado), no mesmo lugar da conversa.
   * A frase que apresentava o cartão ("Avaliação sugerida pronta…") sai junto: deixou de valer.
   */
  function replaceInsightCardWithMessage(
    insightId: string,
    text: string,
    tone: "success" | "neutral",
  ) {
    setMessages((prev) => {
      const next: SelectionChatMessage[] = [];
      for (const item of prev) {
        const isTarget =
          item.role === "card" &&
          item.card.kind === "evaluation_insight" &&
          item.card.insight.id === insightId;
        if (!isTarget) {
          next.push(item);
          continue;
        }
        const previous = next[next.length - 1];
        if (previous?.role === "assistant" && previous.tone === undefined) next.pop();
        next.push({ id: newId(), role: "assistant", text, tone });
      }
      return next;
    });
  }

  /** O caminho do botão Confirmar; o "Gravar" do chat usa o mesmo. Devolve se gravou. */
  async function confirmDraft(
    insightId: string,
    draftValue: Pick<InsightConfirmDraft, "recommendation" | "responses">,
  ): Promise<boolean> {
    if (applicationStatus !== "active") {
      toast.error("Só é possível confirmar em inscrições ativas.");
      return false;
    }
    if (busy || !gateRef.current.tryBegin()) return false;
    const delegatedRecruiterId = resolveDelegatedRecruiterId();
    if (delegatedRecruiterId === null) {
      gateRef.current.end();
      return false;
    }

    setBusy(true);
    try {
      const result = await confirmSelectionInsight({
        insightId,
        delegatedRecruiterId,
        recommendation: draftValue.recommendation,
        responses: draftValue.responses,
      });
      if (!result.ok) {
        const text = formatSelectionTurnError(result.error);
        toast.error(text);
        return false;
      }
      editedDraftsRef.current.delete(insightId);
      toast.success("Avaliação gravada.");
      await queryClient.invalidateQueries({
        queryKey: applicationKeys.detail(actorId, result.data.applicationId),
      });
      return true;
    } catch {
      toast.error("Falha de rede ao confirmar a avaliação.");
      return false;
    } finally {
      gateRef.current.end();
      setBusy(false);
    }
  }

  async function handleConfirmInsight(
    card: EvaluationInsightCard,
    draftValue: InsightConfirmDraft,
  ) {
    if (await confirmDraft(card.insight.id, draftValue)) {
      replaceInsightCardWithMessage(
        card.insight.id,
        "Avaliação oficial gravada no ATS. Veja no detalhe da inscrição.",
        "success",
      );
    }
  }

  /** Troca o cartão "Gravar?" por uma linha de resultado. */
  function replacePromptWithMessage(messageId: string, text: string, tone: "success" | "neutral") {
    setMessages((prev) =>
      prev.map((item) =>
        item.id === messageId ? { id: newId(), role: "assistant", text, tone } : item,
      ),
    );
  }

  async function handleConfirmPrompt(messageId: string, prompt: ConfirmQuestionCard) {
    const openDraft = openSuggestionDraft(messages, prompt.applicationId, editedDraftsRef.current);
    if (openDraft === null || openDraft.insightId !== prompt.insightId) {
      toast.error("A sugestão mudou ou não está mais aberta. Peça para gravar de novo.");
      return;
    }
    pendingConfirmRef.current = null;
    if (await confirmDraft(prompt.insightId, openDraft)) {
      replaceInsightCardWithMessage(prompt.insightId, "Sugestão confirmada pelo chat.", "success");
      replacePromptWithMessage(
        messageId,
        "Avaliação oficial gravada no ATS. Veja no detalhe da inscrição.",
        "success",
      );
    }
  }

  function handleCancelPrompt(messageId: string) {
    pendingConfirmRef.current = null;
    replacePromptWithMessage(messageId, "Nada foi gravado.", "neutral");
  }

  async function handleDiscardInsight(card: EvaluationInsightCard) {
    if (busy || !gateRef.current.tryBegin()) return;
    const delegatedRecruiterId = resolveDelegatedRecruiterId();
    if (delegatedRecruiterId === null) {
      gateRef.current.end();
      return;
    }

    setBusy(true);
    try {
      const result = await discardSelectionInsight({
        insightId: card.insight.id,
        delegatedRecruiterId,
      });
      if (!result.ok) {
        const text = formatSelectionTurnError(result.error);
        toast.error(text);
        return;
      }
      replaceInsightCardWithMessage(
        card.insight.id,
        "Insight descartado. Nada foi gravado no ATS.",
        "neutral",
      );
      toast.message("Insight descartado.");
    } catch {
      toast.error("Falha de rede ao descartar o insight.");
    } finally {
      gateRef.current.end();
      setBusy(false);
    }
  }

  const shell = (
    <SelectionChatShell
      applicationId={applicationId}
      applicationStatus={applicationStatus}
      candidateLabel={candidateLabel}
      stageLabel={stageLabel}
      evaluationBlockedReason={evaluationBlockedReason}
      onClearSelection={onClearSelection}
      messages={messages}
      draft={draft}
      busy={busy}
      expanded={expanded}
      messagesRef={messagesRef}
      onToggleExpanded={() => setExpanded((value) => !value)}
      onDraftChange={setDraft}
      onSubmit={handleSubmit}
      onRunTurn={(message, options) => {
        void runTurn(message, options);
      }}
      onConfirmInsight={handleConfirmInsight}
      onDiscardInsight={handleDiscardInsight}
      onInsightDraftChange={(insightId, draftValue) => {
        editedDraftsRef.current.set(insightId, draftValue);
      }}
      onConfirmPrompt={(messageId, prompt) => {
        void handleConfirmPrompt(messageId, prompt);
      }}
      onCancelPrompt={handleCancelPrompt}
    />
  );

  return (
    <>
      <section
        className="flex h-[70vh] max-h-[70vh] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs xl:h-full xl:max-h-none"
        aria-label="Chat do copiloto de seleção"
        aria-hidden={expanded}
        data-testid="selection-chat-panel"
      >
        {expanded ? <DockedExpandedPlaceholder /> : shell}
      </section>

      <Dialog
        open={expanded}
        onOpenChange={(open) => {
          setExpanded(open);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex h-[min(90vh,52rem)] w-[min(96vw,64rem)] max-w-none flex-col gap-0 overflow-hidden p-0"
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            event.preventDefault();
          }}
        >
          <DialogTitle className="sr-only">Copiloto de seleção expandido</DialogTitle>
          <DialogDescription className="sr-only">
            Chat em modo de leitura ampliado. Escape ou Recolher para voltar ao painel lateral.
          </DialogDescription>
          {expanded ? shell : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DockedExpandedPlaceholder() {
  return (
    <div
      className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground"
      data-testid="selection-chat-docked-placeholder"
    >
      <p>Chat expandido em tela de foco.</p>
      <p>Use Escape ou Recolher no dialog para voltar.</p>
    </div>
  );
}
