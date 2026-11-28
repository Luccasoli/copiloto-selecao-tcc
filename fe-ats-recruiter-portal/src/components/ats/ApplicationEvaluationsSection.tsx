import {
  EVALUATION_RECOMMENDATION_LABELS,
  type Criterion,
  type Evaluation,
  type Stage,
} from "@/lib/ats/types";

export function ApplicationEvaluationsSection({
  evaluations,
  stages,
  criteria,
  actorName,
}: {
  evaluations: Evaluation[];
  stages: Stage[];
  criteria: Criterion[];
  actorName: (actorId: string) => string;
}) {
  const stagesById = new Map(stages.map((s) => [s.id, s]));
  const criteriaById = new Map(criteria.map((c) => [c.id, c]));
  const evaluationsById = new Map(evaluations.map((e) => [e.id, e]));
  const supersededById = new Map<string, Evaluation>();
  for (const evaluation of evaluations) {
    if (evaluation.supersedesEvaluationId) {
      supersededById.set(evaluation.supersedesEvaluationId, evaluation);
    }
  }
  const ordered = [...evaluations].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  return (
    <section
      className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs"
      data-testid="application-evaluations"
    >
      <div>
        <h2 className="text-base font-semibold">Avaliações</h2>
        <p className="text-xs text-muted-foreground">
          Avaliações oficiais gravadas no ATS (recomendação, notas e evidências).
        </p>
      </div>
      {ordered.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem avaliações registradas.</p>
      ) : (
        <ul className="space-y-4 text-sm">
          {ordered.map((evaluation) => {
            const stageName = stagesById.get(evaluation.stageId)?.name ?? "Etapa removida";
            const supersededBy = supersededById.get(evaluation.id);
            const previous = evaluation.supersedesEvaluationId
              ? evaluationsById.get(evaluation.supersedesEvaluationId)
              : undefined;
            return (
              <li
                key={evaluation.id}
                className="space-y-2 border-t border-border/50 pt-3 first:border-0 first:pt-0"
                data-testid={`evaluation-${evaluation.id}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <div className="font-medium">
                    {EVALUATION_RECOMMENDATION_LABELS[evaluation.recommendation]}
                    {supersededBy && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        (substituída)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(evaluation.recordedAt).toLocaleString()} ·{" "}
                    {actorName(evaluation.actorId)} · {stageName}
                  </div>
                </div>
                {previous && (
                  <p className="text-xs text-muted-foreground">
                    Substitui avaliação anterior (
                    {EVALUATION_RECOMMENDATION_LABELS[previous.recommendation]} ·{" "}
                    {new Date(previous.recordedAt).toLocaleString()}).
                  </p>
                )}
                {evaluation.supersedesEvaluationId && !previous && (
                  <p className="text-xs text-muted-foreground">
                    Substitui avaliação anterior ({evaluation.supersedesEvaluationId.slice(0, 8)}…).
                  </p>
                )}
                {evaluation.responses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem respostas por critério.</p>
                ) : (
                  <ul className="space-y-2">
                    {evaluation.responses.map((response) => {
                      const criterion = criteriaById.get(response.criterionId);
                      return (
                        <li
                          key={`${evaluation.id}-${response.criterionId}`}
                          className="space-y-0.5"
                        >
                          <div className="font-medium">
                            {criterion?.name ?? "Critério removido"}
                            <span className="ml-2 text-xs font-normal text-muted-foreground">
                              nota {response.score}/5
                            </span>
                          </div>
                          <div className="whitespace-pre-wrap text-sm text-muted-foreground">
                            {response.evidence}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
