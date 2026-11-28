import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { normalizeEvaluationSubmit, type EvaluationSubmitInput } from "@/lib/ats/evaluation-submit";
import {
  EVALUATION_RECOMMENDATION_LABELS,
  type ApplicationStatus,
  type Criterion,
  type Evaluation,
  type EvaluationRecommendation,
} from "@/lib/ats/types";

type CriterionDraft = {
  score: string;
  evidence: string;
};

const RECOMMENDATIONS = Object.keys(EVALUATION_RECOMMENDATION_LABELS) as EvaluationRecommendation[];

const NONE_SUPERSEDE = "none";

function EvaluateGate({ message }: { message: string }) {
  return (
    <section
      className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs"
      data-testid="application-evaluate-form"
    >
      <div>
        <h2 className="text-base font-semibold">Registrar avaliação</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
    </section>
  );
}

export function ApplicationEvaluateForm({
  applicationId,
  applicationStatus,
  currentStageId,
  currentStageName,
  criteria,
  evaluations,
  actorId,
  criteriaReady = true,
  onSubmit,
}: {
  applicationId: string;
  applicationStatus: ApplicationStatus;
  currentStageId: string;
  currentStageName: string;
  criteria: Criterion[];
  evaluations: Evaluation[];
  actorId: string;
  /** False while Job/rubric is still loading. */
  criteriaReady?: boolean;
  onSubmit: (input: EvaluationSubmitInput) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const stageCriteria = useMemo(
    () => criteria.filter((c) => c.stageId === currentStageId),
    [criteria, currentStageId],
  );

  const supersedable = useMemo(() => {
    const supersededIds = new Set(
      evaluations.map((e) => e.supersedesEvaluationId).filter((id): id is string => id != null),
    );
    return evaluations.filter(
      (e) => e.actorId === actorId && e.stageId === currentStageId && !supersededIds.has(e.id),
    );
  }, [evaluations, actorId, currentStageId]);

  const [recommendation, setRecommendation] = useState<EvaluationRecommendation | "">("");
  const [drafts, setDrafts] = useState<Record<string, CriterionDraft>>({});
  const [supersedesEvaluationId, setSupersedesEvaluationId] = useState(NONE_SUPERSEDE);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  function draftFor(criterionId: string): CriterionDraft {
    return drafts[criterionId] ?? { score: "", evidence: "" };
  }

  function updateDraft(criterionId: string, patch: Partial<CriterionDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [criterionId]: { ...draftFor(criterionId), ...patch },
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!recommendation) {
      toast.error("Escolha uma recomendação.");
      return;
    }

    const responses: EvaluationSubmitInput["responses"] = [];
    for (const criterion of stageCriteria) {
      const draft = draftFor(criterion.id);
      const score = Number(draft.score);
      responses.push({
        criterionId: criterion.id,
        score: Number.isFinite(score) ? score : NaN,
        evidence: draft.evidence,
      });
    }

    const normalized = normalizeEvaluationSubmit({
      recommendation,
      responses,
      ...(supersedesEvaluationId !== NONE_SUPERSEDE ? { supersedesEvaluationId } : {}),
    });
    if (!normalized.ok) {
      toast.error(normalized.error);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await onSubmit({
        recommendation: normalized.body.recommendation,
        responses: normalized.body.responses,
        ...(normalized.body.supersedesEvaluationId
          ? { supersedesEvaluationId: normalized.body.supersedesEvaluationId }
          : {}),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Avaliação gravada.");
      setRecommendation("");
      setDrafts({});
      setSupersedesEvaluationId(NONE_SUPERSEDE);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  if (applicationStatus !== "active") {
    return <EvaluateGate message="Só é possível avaliar inscrições ativas." />;
  }
  if (!criteriaReady) {
    return <EvaluateGate message="Carregando rubrica da etapa…" />;
  }
  if (stageCriteria.length === 0) {
    return (
      <EvaluateGate message={`A etapa atual (${currentStageName}) não tem critérios na rubrica.`} />
    );
  }

  return (
    <section
      className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs"
      data-testid="application-evaluate-form"
    >
      <div>
        <h2 className="text-base font-semibold">Registrar avaliação</h2>
        <p className="text-xs text-muted-foreground">
          Grava Evaluation oficial via ATS para a etapa {currentStageName}.
        </p>
      </div>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor={`eval-rec-${applicationId}`}>Recomendação</Label>
          <Select
            value={recommendation}
            onValueChange={(v) => setRecommendation(v as EvaluationRecommendation)}
          >
            <SelectTrigger id={`eval-rec-${applicationId}`}>
              <SelectValue placeholder="Escolha a recomendação" />
            </SelectTrigger>
            <SelectContent>
              {RECOMMENDATIONS.map((value) => (
                <SelectItem key={value} value={value}>
                  {EVALUATION_RECOMMENDATION_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <ul className="space-y-4">
          {stageCriteria.map((criterion) => {
            const draft = draftFor(criterion.id);
            return (
              <li
                key={criterion.id}
                className="space-y-2 border-t border-border/50 pt-3 first:border-0 first:pt-0"
                data-testid={`eval-criterion-${criterion.id}`}
              >
                <div className="space-y-1">
                  <div className="text-sm font-medium">{criterion.name}</div>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {criterion.description.trim()
                      ? criterion.description
                      : "Sem descrição na rubrica para este critério."}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`eval-score-${criterion.id}`}>Nota (1–5)</Label>
                  <Select
                    value={draft.score}
                    onValueChange={(v) => updateDraft(criterion.id, { score: v })}
                  >
                    <SelectTrigger id={`eval-score-${criterion.id}`}>
                      <SelectValue placeholder="Nota" />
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
                <div className="space-y-2">
                  <Label htmlFor={`eval-evidence-${criterion.id}`}>Evidência</Label>
                  <Textarea
                    id={`eval-evidence-${criterion.id}`}
                    value={draft.evidence}
                    onChange={(e) => updateDraft(criterion.id, { evidence: e.target.value })}
                    rows={3}
                    placeholder="Cite fatos do currículo/entrevista alinhados à descrição acima"
                  />
                </div>
              </li>
            );
          })}
        </ul>

        {supersedable.length > 0 ? (
          <div className="space-y-2">
            <Label htmlFor={`eval-supersede-${applicationId}`}>
              Corrigir avaliação anterior (opcional)
            </Label>
            <Select value={supersedesEvaluationId} onValueChange={setSupersedesEvaluationId}>
              <SelectTrigger id={`eval-supersede-${applicationId}`}>
                <SelectValue placeholder="Nenhuma" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_SUPERSEDE}>Nenhuma — nova avaliação</SelectItem>
                {supersedable.map((evaluation) => (
                  <SelectItem key={evaluation.id} value={evaluation.id}>
                    {EVALUATION_RECOMMENDATION_LABELS[evaluation.recommendation]} ·{" "}
                    {new Date(evaluation.recordedAt).toLocaleString()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <Button type="submit" disabled={submitting}>
          {submitting ? "Gravando…" : "Gravar avaliação"}
        </Button>
      </form>
    </section>
  );
}
