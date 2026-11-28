import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ACTORS } from "@/lib/ats/actors";
import { RECRUITER_IDS } from "@/lib/ats/recruiter-ids";
import { useApplicationCommands } from "@/lib/ats/application-commands";
import { useApplicationQuery } from "@/lib/ats/application-hooks";
import { useCandidateQuery } from "@/lib/ats/candidate-hooks";
import { useJobQuery } from "@/lib/ats/job-hooks";
import type { ApplicationDecision, StageTransition } from "@/lib/ats/types";
import { ApplicationStatusDot } from "@/components/ats/ApplicationStatusPill";
import { ApplicationEvaluateForm } from "@/components/ats/ApplicationEvaluateForm";
import { ApplicationEvaluationsSection } from "@/components/ats/ApplicationEvaluationsSection";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAts } from "@/lib/ats/use-ats";

type DecisionAction = "hire" | "reject" | "withdraw" | "reopen";

const ACTION_META: Record<
  DecisionAction,
  {
    title: string;
    description: string;
    confirm: string;
    required: boolean;
    variant?: "destructive";
  }
> = {
  hire: {
    title: "Contratar inscrição",
    description: "Registre a justificativa para marcar como contratada.",
    confirm: "Contratar",
    required: true,
  },
  reject: {
    title: "Reprovar inscrição",
    description: "Registre a justificativa para reprovar.",
    confirm: "Reprovar",
    required: true,
    variant: "destructive",
  },
  withdraw: {
    title: "Marcar desistência",
    description: "Justificativa opcional para desistência.",
    confirm: "Marcar desistência",
    required: false,
  },
  reopen: {
    title: "Reabrir inscrição",
    description: "Reabre a inscrição mantendo a etapa atual.",
    confirm: "Reabrir",
    required: true,
  },
};

export const Route = createFileRoute("/applications/$applicationId")({
  head: () => ({
    meta: [
      { title: "Inscrição · ATS Portal do recrutador" },
      { name: "description", content: "Detalhe de uma inscrição no portal do recrutador." },
      { property: "og:title", content: "Inscrição · ATS Portal do recrutador" },
      {
        property: "og:description",
        content: "Detalhe da inscrição com respostas de triagem e histórico.",
      },
    ],
  }),
  component: ApplicationDetail,
});

const DECISION_LABELS: Record<ApplicationDecision["kind"], string> = {
  stage_move: "Mudança de etapa",
  hire: "Contratar",
  reject: "Reprovar",
  withdraw: "Desistência",
  reopen: "Reabrir",
  screening_knockout: "Eliminação na triagem",
};

/** Nome do recrutador a partir do id do Actor ("ada") ou do UUID gravado no ATS. */
function actorName(actorId: string) {
  const byActor = ACTORS.find((a) => a.id === actorId);
  if (byActor) return byActor.name;
  const actorKey = Object.entries(RECRUITER_IDS).find(([, uuid]) => uuid === actorId)?.[0];
  const byUuid = ACTORS.find((a) => a.id === actorKey);
  if (byUuid) return byUuid.name;
  return actorId ? `Recrutador ${actorId.slice(0, 8)}` : "—";
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

const sectionCard = "space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs";

const RESUME_PREVIEW_LINES = 18;
const RESUME_PREVIEW_CHARS = 1400;

/** Currículo longo começa recolhido para não empurrar o resto da página. */
function ResumeSnapshot({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const lines = text.split("\n");
  const long = lines.length > RESUME_PREVIEW_LINES || text.length > RESUME_PREVIEW_CHARS;
  const preview = lines.slice(0, RESUME_PREVIEW_LINES).join("\n").slice(0, RESUME_PREVIEW_CHARS);
  const shown = long && !open ? preview : text;
  return (
    <div>
      <pre
        className={
          "whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-muted-foreground" +
          (long && !open ? " [mask-image:linear-gradient(to_bottom,black_75%,transparent)]" : "")
        }
      >
        {shown}
      </pre>
      {long && (
        <button
          type="button"
          className="mt-2 text-sm font-medium hover:underline"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Recolher currículo" : "Mostrar currículo inteiro"}
        </button>
      )}
    </div>
  );
}

type TimelineEntry =
  | { kind: "transition"; at: string; data: StageTransition }
  | { kind: "decision"; at: string; data: ApplicationDecision };

function ApplicationDetail() {
  const { applicationId } = useParams({ from: "/applications/$applicationId" });
  const { actor } = useAts();
  const {
    moveApplicationStage,
    hireApplication,
    rejectApplication,
    withdrawApplication,
    reopenApplication,
    submitEvaluation,
  } = useApplicationCommands();
  const {
    data: app,
    isLoading: appLoading,
    isError: appError,
  } = useApplicationQuery(applicationId);
  const { data: job } = useJobQuery(app?.jobId ?? "");
  const { data: cand } = useCandidateQuery(app?.candidateId ?? "");

  const [toStageId, setToStageId] = useState("");
  const [justification, setJustification] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [action, setAction] = useState<DecisionAction | null>(null);
  const [actionJust, setActionJust] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const stagesById = useMemo(() => {
    const map = new Map((job?.stages ?? []).map((s) => [s.id, s]));
    return map;
  }, [job?.stages]);

  const questionsById = useMemo(() => {
    const map = new Map((job?.screeningQuestions ?? []).map((q) => [q.id, q]));
    return map;
  }, [job?.screeningQuestions]);

  const stage = app ? stagesById.get(app.currentStageId) : undefined;

  const timeline = useMemo((): TimelineEntry[] => {
    if (!app) return [];
    const entries: TimelineEntry[] = [
      ...app.stageTransitions.map((t) => ({
        kind: "transition" as const,
        at: t.at,
        data: t,
      })),
      // A decisão "stage_move" repete a transição de etapa (mesmo momento, autor e
      // justificativa); mostramos o evento uma vez só, como transição.
      ...app.decisions
        .filter(
          (d) =>
            !(
              d.kind === "stage_move" &&
              app.stageTransitions.some(
                (t) =>
                  t.at === d.at && t.actorId === d.actorId && t.justification === d.justification,
              )
            ),
        )
        .map((d) => ({
          kind: "decision" as const,
          at: d.at,
          data: d,
        })),
    ];
    entries.sort((a, b) => a.at.localeCompare(b.at));
    return entries;
  }, [app]);

  if (appLoading) {
    return (
      <div className="space-y-4" aria-busy aria-label="Carregando inscrição…">
        <div className="h-3 w-24 animate-pulse rounded bg-muted" />
        <div className="h-6 w-64 animate-pulse rounded bg-muted" />
        <div className="h-4 w-80 animate-pulse rounded bg-muted" />
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (!app || appError) {
    return (
      <div className="mx-auto max-w-md space-y-3 py-16 text-center">
        <h1 className="text-[22px]">Inscrição não encontrada</h1>
        <p className="text-sm text-muted-foreground">
          Ela pode ter sido removida, ou o ATS não respondeu agora.
        </p>
        <Link to="/applications" className="inline-block text-sm font-medium hover:underline">
          ← Voltar para inscrições
        </Link>
      </div>
    );
  }

  const otherStages = (job?.stages ?? []).filter((s) => s.id !== app.currentStageId);
  const canMove = app.status === "active";
  const canSubmitMove =
    canMove && !!toStageId && toStageId !== app.currentStageId && justification.trim().length > 0;

  async function handleMove(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmitMove || submitting) return;
    setSubmitting(true);
    const res = await moveApplicationStage(app!.id, {
      toStageId,
      justification: justification.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const nextName = stagesById.get(toStageId)?.name ?? "nova etapa";
    toast.success(`Inscrição movida para ${nextName}.`);
    setToStageId("");
    setJustification("");
  }

  const isTerminal =
    app.status === "hired" || app.status === "rejected" || app.status === "withdrawn";

  function openAction(next: DecisionAction) {
    setAction(next);
    setActionJust("");
  }

  async function handleActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!action || actionSubmitting) return;
    const meta = ACTION_META[action];
    const trimmed = actionJust.trim();
    if (meta.required && trimmed.length === 0) {
      toast.error("Justificativa é obrigatória.");
      return;
    }
    setActionSubmitting(true);
    const res =
      action === "hire"
        ? await hireApplication(app!.id, { justification: trimmed })
        : action === "reject"
          ? await rejectApplication(app!.id, { justification: trimmed })
          : action === "withdraw"
            ? await withdrawApplication(app!.id, { justification: trimmed })
            : await reopenApplication(app!.id, { justification: trimmed });
    setActionSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const successMsg =
      action === "hire"
        ? "Inscrição marcada como contratada."
        : action === "reject"
          ? "Inscrição reprovada."
          : action === "withdraw"
            ? "Inscrição marcada como desistência."
            : "Inscrição reaberta.";
    toast.success(successMsg);
    setAction(null);
    setActionJust("");
  }

  const lastDecision = app.decisions.at(-1);

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <Link
          to="/applications"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          Inscrições
        </Link>
        <h1 className="text-[22px] leading-tight">{cand?.name ?? "Candidato removido"}</h1>
        <p className="break-words text-sm text-muted-foreground">
          {cand?.email}
          {job && (
            <>
              {cand?.email ? " · " : ""}Inscrição em{" "}
              <Link
                to="/jobs/$jobId/applications"
                params={{ jobId: job.id }}
                className="font-medium text-foreground hover:underline"
              >
                {job.title}
              </Link>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[13px] text-muted-foreground">
          <ApplicationStatusDot status={app.status} />
          {stage && (
            <span>
              Etapa <span className="font-medium text-foreground">{stage.name}</span>
            </span>
          )}
          {lastDecision && <span>Última decisão por {actorName(lastDecision.actorId)}</span>}
          {(canMove || isTerminal) && (
            <a
              href="#acoes"
              className="font-medium text-foreground underline underline-offset-2 lg:hidden"
            >
              Ir para as ações
            </a>
          )}
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <section className={sectionCard}>
            <h2 className="text-base font-semibold">Currículo</h2>
            <ResumeSnapshot text={app.resumeSnapshot} />
          </section>

          <section className={sectionCard}>
            <h2 className="text-base font-semibold">Respostas de triagem</h2>
            {app.screeningAnswers.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem respostas registradas.</p>
            ) : (
              <ol className="space-y-3">
                {app.screeningAnswers.map((ans, i) => {
                  const q = questionsById.get(ans.questionId);
                  const answerLabel =
                    q?.kind === "single_choice" && "optionId" in ans
                      ? (q.options.find((o) => o.id === ans.optionId)?.label ?? "—")
                      : "text" in ans
                        ? ans.text
                        : "—";
                  return (
                    <li
                      key={ans.questionId}
                      className="space-y-1 border-t border-border/70 pt-3 first:border-0 first:pt-0"
                    >
                      <div className="text-sm font-medium">
                        <span className="text-muted-foreground tabular-nums">{i + 1}.</span>{" "}
                        {q?.prompt ?? "Pergunta removida"}
                      </div>
                      <div className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                        {answerLabel}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <ApplicationEvaluationsSection
            evaluations={app.evaluations}
            stages={job?.stages ?? []}
            criteria={job?.criteria ?? []}
            actorName={actorName}
          />

          <ApplicationEvaluateForm
            applicationId={app.id}
            applicationStatus={app.status}
            currentStageId={app.currentStageId}
            currentStageName={stage?.name ?? "etapa atual"}
            criteria={job?.criteria ?? []}
            evaluations={app.evaluations}
            actorId={actor.id}
            criteriaReady={job != null}
            onSubmit={(input) => submitEvaluation(app.id, input)}
          />

          <section className={sectionCard}>
            <h2 className="text-base font-semibold">Histórico</h2>
            {timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem eventos registrados.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-border pl-5 text-sm">
                {timeline.map((entry) => {
                  const isTransition = entry.kind === "transition";
                  const title = isTransition
                    ? `${stagesById.get(entry.data.fromStageId)?.name ?? "—"} → ${
                        stagesById.get(entry.data.toStageId)?.name ?? "—"
                      }`
                    : DECISION_LABELS[entry.data.kind];
                  return (
                    <li key={`${entry.kind}-${entry.data.id}`} className="relative">
                      <span
                        className={
                          "absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card " +
                          (isTransition ? "bg-muted-foreground/50" : "bg-primary")
                        }
                        aria-hidden
                      />
                      <div className="font-medium">
                        {isTransition ? (
                          <span className="text-muted-foreground">Etapa · </span>
                        ) : null}
                        {title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatWhen(entry.at)} · {actorName(entry.data.actorId)}
                      </div>
                      {entry.data.justification && (
                        <div className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                          {entry.data.justification}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        <aside id="acoes" className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-20">
          {canMove && (
            <section className={sectionCard}>
              <h2 className="text-base font-semibold">Mover etapa</h2>
              <form onSubmit={handleMove} className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Nova etapa</Label>
                  <Select value={toStageId} onValueChange={setToStageId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione…" />
                    </SelectTrigger>
                    <SelectContent>
                      {otherStages.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="just">Justificativa</Label>
                  <Textarea
                    id="just"
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    rows={2}
                    placeholder="Motivo da movimentação"
                    required
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full"
                  disabled={!canSubmitMove || submitting}
                >
                  {submitting ? "Movendo…" : "Mover"}
                </Button>
              </form>
            </section>
          )}

          {(canMove || isTerminal) && (
            <section className={sectionCard}>
              <div>
                <h2 className="text-base font-semibold">Decisão</h2>
                <p className="text-xs text-muted-foreground">
                  Cada decisão pede justificativa e fica no histórico.
                </p>
              </div>
              {canMove && (
                <div className="grid gap-2">
                  <Button onClick={() => openAction("hire")}>Contratar</Button>
                  <Button variant="outline" onClick={() => openAction("withdraw")}>
                    Marcar desistência
                  </Button>
                  <Button
                    variant="outline"
                    className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => openAction("reject")}
                  >
                    Reprovar
                  </Button>
                </div>
              )}
              {isTerminal && (
                <Button className="w-full" variant="outline" onClick={() => openAction("reopen")}>
                  Reabrir
                </Button>
              )}
            </section>
          )}

          {job && (
            <Link
              to="/jobs/$jobId/applications"
              params={{ jobId: job.id }}
              className="block text-center text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              Ver todas as inscrições da vaga →
            </Link>
          )}
        </aside>
      </div>

      <Dialog open={action !== null} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent>
          {action && (
            <form onSubmit={handleActionSubmit} className="space-y-4">
              <DialogHeader>
                <DialogTitle>{ACTION_META[action].title}</DialogTitle>
                <DialogDescription>{ACTION_META[action].description}</DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="action-just">
                  Justificativa
                  {!ACTION_META[action].required && (
                    <span className="text-muted-foreground"> (opcional)</span>
                  )}
                </Label>
                <Textarea
                  id="action-just"
                  value={actionJust}
                  onChange={(e) => setActionJust(e.target.value)}
                  rows={3}
                  required={ACTION_META[action].required}
                  autoFocus
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setAction(null)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant={ACTION_META[action].variant}
                  disabled={
                    actionSubmitting ||
                    (ACTION_META[action].required && actionJust.trim().length === 0)
                  }
                >
                  {actionSubmitting ? "Enviando…" : ACTION_META[action].confirm}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
