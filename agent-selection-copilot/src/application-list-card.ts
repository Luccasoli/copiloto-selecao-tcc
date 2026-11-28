import type { ApplicationListItem, JobDetail } from "./ats-types.js";

export type ApplicationListRow = {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  status: string;
  stageName: string;
  insight: string | null;
  /** Set when insight is pronto; used for NL only (not shown in table). */
  insightRationale: string | null;
};

export type ApplicationListCard = {
  kind: "application_list";
  scope: {
    jobId: string;
    delegatedRecruiterId: string;
  };
  job: {
    id: string;
    title: string;
  };
  list: {
    caption: string;
    shown: number;
    limit: number;
    hasMore: boolean;
    rows: ApplicationListRow[];
  };
  assistantMessage: string | null;
};

export type RowInsightEnrichment = {
  label: string;
  rationale: string | null;
};

export type BuildApplicationListCardInput = {
  job: JobDetail;
  applications: ApplicationListItem[];
  delegatedRecruiterId: string;
  limit: number;
  hasMore: boolean;
  assistantMessage?: string | null;
  /** Optional per-application insight label (+ rationale when pronto). */
  insightByApplicationId?: ReadonlyMap<string, RowInsightEnrichment | string | null>;
};

function resolveRowInsight(
  raw: RowInsightEnrichment | string | null | undefined,
): { insight: string | null; insightRationale: string | null } {
  if (raw === undefined || raw === null) {
    return { insight: null, insightRationale: null };
  }
  if (typeof raw === "string") {
    return { insight: raw, insightRationale: null };
  }
  return { insight: raw.label, insightRationale: raw.rationale };
}

export function buildListCaption(shown: number, hasMore: boolean): string {
  const noun = shown === 1 ? "inscrito" : "inscritos";
  if (hasMore) {
    return `Mostrando ${shown} ${noun} (há mais na fila)`;
  }
  if (shown === 1) {
    return "1 inscrito nesta vaga";
  }
  return `${shown} inscritos nesta vaga`;
}

export function buildApplicationListCard(
  input: BuildApplicationListCardInput,
): ApplicationListCard {
  const { job, applications, delegatedRecruiterId, limit, hasMore } = input;
  const shown = applications.length;

  return {
    kind: "application_list",
    scope: {
      jobId: job.id,
      delegatedRecruiterId,
    },
    job: {
      id: job.id,
      title: job.title,
    },
    list: {
      caption: buildListCaption(shown, hasMore),
      shown,
      limit,
      hasMore,
      rows: applications.map((application) => {
        const resolved = resolveRowInsight(
          input.insightByApplicationId?.get(application.id),
        );
        return {
          applicationId: application.id,
          candidateName: application.candidateName,
          candidateEmail: application.candidateEmail,
          status: application.status,
          stageName: application.currentStageName,
          insight: resolved.insight,
          insightRationale: resolved.insightRationale,
        };
      }),
    },
    assistantMessage: input.assistantMessage ?? null,
  };
}

/** Status in pt-BR for the model, so the answer does not echo the ATS codes in English. */
const STATUS_PT: Record<string, string> = {
  active: "ativa",
  hired: "contratada",
  rejected: "reprovada",
  withdrawn: "desistiu",
};

export function statusForLlm(status: string): string {
  return STATUS_PT[status] ?? status;
}

export function serializeJobQueueContextForLlm(card: ApplicationListCard): string {
  const { assistantMessage: _assistantMessage, scope: _scope, list, job } = card;
  return JSON.stringify(
    {
      job,
      queueSummary: {
        caption: list.caption,
        shown: list.shown,
        hasMore: list.hasMore,
      },
      applications: list.rows.map((row, index) => ({
        candidate: queueLabel(index),
        status: statusForLlm(row.status),
        stageName: row.stageName,
        insight: row.insight,
        ...(row.insightRationale !== null
          ? { recommendationRationale: row.insightRationale }
          : {}),
      })),
    },
    null,
    2,
  );
}

/** Label the model sees instead of the candidate's name (1-based, by row order). */
export function queueLabel(index: number): string {
  return `Pessoa ${index + 1}`;
}

/** Maps the labels in the model's answer back to the names shown to the recruiter. */
export function restoreQueueLabels(text: string, card: ApplicationListCard): string {
  return text.replace(/\bPessoa (\d+)\b/g, (label, position: string) => {
    const row = card.list.rows[Number(position) - 1];
    return row === undefined ? label : row.candidateName;
  });
}
