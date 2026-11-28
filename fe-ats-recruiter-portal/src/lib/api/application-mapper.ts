import { rememberEtag } from "./client";
import { mapJobDto } from "./job-mapper";
import { mapCandidateDto } from "./candidate-mapper";
import type {
  ApplicationDecisionDto,
  ApplicationDetailDto,
  ApplicationDto,
  ApplicationCatalogDto,
  EvaluationHistoryItemDto,
  EvaluationSubmitDto,
  StageTransitionDto,
} from "./applications";
import type {
  Application,
  ApplicationCatalogItem,
  ApplicationDecision,
  ApplicationStatus,
  Evaluation,
  ScreeningAnswer,
  StageTransition,
} from "../ats/types";

export function mapApplicationCatalogDto(dto: ApplicationCatalogDto): ApplicationCatalogItem {
  return {
    id: dto.id,
    candidateId: dto.candidateId,
    jobId: dto.jobId,
    status: dto.status as ApplicationStatus,
    currentStageId: dto.currentStageId,
    currentStageName: dto.currentStageName,
    candidateName: dto.candidateName,
    candidateEmail: dto.candidateEmail,
    jobTitle: dto.jobTitle,
  };
}

function mapScreeningAnswers(raw: ApplicationDto["screeningAnswers"]): ScreeningAnswer[] {
  return raw.map((ans) =>
    "text" in ans
      ? { questionId: ans.questionId, text: ans.text }
      : { questionId: ans.questionId, optionId: ans.optionId },
  );
}

function mapDecision(dto: ApplicationDecisionDto): ApplicationDecision {
  return {
    id: dto.id,
    kind: dto.kind,
    justification: dto.justification,
    actorId: dto.actorId,
    at: dto.occurredAt,
  };
}

function mapEvaluation(dto: EvaluationHistoryItemDto): Evaluation {
  return {
    id: dto.id,
    stageId: dto.stageId,
    actorId: dto.actorId,
    recommendation: dto.recommendation,
    responses: dto.responses.map((r) => ({
      criterionId: r.criterionId,
      score: r.score,
      evidence: r.evidence,
    })),
    supersedesEvaluationId: dto.supersedesEvaluationId,
    recordedAt: dto.recordedAt,
  };
}

/** BE puts move justification on the Decision; FE StageTransition still shows a string. */
function mapTransitions(
  transitions: StageTransitionDto[],
  decisions: ApplicationDecisionDto[],
): StageTransition[] {
  const justificationByTransition = new Map<string, string>();
  for (const d of decisions) {
    if (d.stageTransitionId) {
      justificationByTransition.set(d.stageTransitionId, d.justification);
    }
  }
  return transitions.map((t) => ({
    id: t.id,
    fromStageId: t.fromStageId,
    toStageId: t.toStageId,
    justification: justificationByTransition.get(t.id) ?? "",
    actorId: t.actorId,
    at: t.occurredAt,
  }));
}

function mapApplicationFields(
  dto: ApplicationDto,
  history: {
    stageTransitions: StageTransition[];
    decisions: ApplicationDecision[];
    evaluations: Evaluation[];
  },
  etag?: string | null,
): Application {
  if (etag) rememberEtag(`/v1/applications/${dto.id}`, etag);
  else if (typeof dto.version === "number") {
    rememberEtag(`/v1/applications/${dto.id}`, `"application:${dto.id}:${String(dto.version)}"`);
  }

  return {
    id: dto.id,
    candidateId: dto.candidateId,
    jobId: dto.jobId,
    resumeSnapshot: dto.resumeSnapshot,
    screeningAnswers: mapScreeningAnswers(dto.screeningAnswers),
    status: dto.status,
    currentStageId: dto.currentStageId,
    stageTransitions: history.stageTransitions,
    decisions: history.decisions,
    evaluations: history.evaluations,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

/** Create/move/status payloads — no history unless caller merges it. */
export function mapApplicationDto(
  dto: ApplicationDto,
  etag?: string | null,
  history?: {
    stageTransitions?: StageTransition[];
    decisions?: ApplicationDecision[];
    evaluations?: Evaluation[];
  },
): Application {
  return mapApplicationFields(
    dto,
    {
      stageTransitions: history?.stageTransitions ?? [],
      decisions: history?.decisions ?? [],
      evaluations: history?.evaluations ?? [],
    },
    etag,
  );
}

export function mapApplicationDetailDto(
  dto: ApplicationDetailDto,
  etag?: string | null,
): {
  application: Application;
  candidate: ReturnType<typeof mapCandidateDto>;
  job: ReturnType<typeof mapJobDto>;
} {
  const application = mapApplicationFields(
    dto,
    {
      stageTransitions: mapTransitions(dto.stageTransitions, dto.decisions),
      decisions: dto.decisions.map(mapDecision),
      evaluations: (dto.evaluations ?? []).map(mapEvaluation),
    },
    etag,
  );
  return {
    application,
    candidate: mapCandidateDto(dto.candidate),
    job: mapJobDto(dto.job),
  };
}

export function mergeMoveIntoApplication(
  previous: Application | undefined,
  application: ApplicationDto,
  stageTransition: StageTransitionDto,
  decision: ApplicationDecisionDto,
  etag?: string | null,
): Application {
  const mappedTransition = mapTransitions([stageTransition], [decision])[0];
  const mappedDecision = mapDecision(decision);
  return mapApplicationFields(
    application,
    {
      stageTransitions: [...(previous?.stageTransitions ?? []), mappedTransition],
      decisions: [...(previous?.decisions ?? []), mappedDecision],
      evaluations: previous?.evaluations ?? [],
    },
    etag,
  );
}

export function mergeDecisionIntoApplication(
  previous: Application | undefined,
  application: ApplicationDto,
  decision: ApplicationDecisionDto,
  etag?: string | null,
): Application {
  return mapApplicationFields(
    application,
    {
      stageTransitions: previous?.stageTransitions ?? [],
      decisions: [...(previous?.decisions ?? []), mapDecision(decision)],
      evaluations: previous?.evaluations ?? [],
    },
    etag,
  );
}

export function mergeEvaluationIntoApplication(
  previous: Application | undefined,
  submitted: EvaluationSubmitDto,
  etag?: string | null,
): Application {
  const evaluation = mapEvaluation(submitted);
  const prior = previous?.evaluations ?? [];
  const withoutDup = prior.filter((e) => e.id !== evaluation.id);
  return mapApplicationFields(
    submitted.application,
    {
      stageTransitions: previous?.stageTransitions ?? [],
      decisions: previous?.decisions ?? [],
      evaluations: [...withoutDup, evaluation],
    },
    etag,
  );
}
