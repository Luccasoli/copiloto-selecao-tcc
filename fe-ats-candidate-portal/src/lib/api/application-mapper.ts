import type {
  ApplyProjectionQuestionDto,
  CandidateApplicationDto,
  CandidateApplicationListItemDto,
  JobApplyProjectionDto,
  ScreeningAnswerDto,
  ScreeningAnswerInputDto,
} from "./candidate-applications";
import type {
  ApplyJob,
  CandidateApplication,
  CandidateApplicationListItem,
  ScreeningAnswerDraft,
  ScreeningAnswerValue,
  ScreeningQuestionKind,
} from "../ats/application-types";

export type {
  ApplyJob,
  CandidateApplication,
  CandidateApplicationListItem,
  ScreeningAnswerDraft,
  ScreeningAnswerValue,
};

type QuestionKindRef = { id: string; kind: ScreeningQuestionKind };

/** UI `{questionId,value}` + question kinds → API `{text|optionId}` body. */
export function toScreeningAnswerInputs(
  answers: ScreeningAnswerDraft[],
  questions: QuestionKindRef[],
): ScreeningAnswerInputDto[] {
  const kindById = new Map(questions.map((q) => [q.id, q.kind]));
  return answers.map((answer) => {
    const kind = kindById.get(answer.questionId);
    const value = answer.value.trim();
    if (kind === "single_choice") {
      return { questionId: answer.questionId, optionId: value };
    }
    return { questionId: answer.questionId, text: value };
  });
}

function mapAnswerDto(dto: ScreeningAnswerDto): ScreeningAnswerValue {
  return "text" in dto
    ? { questionId: dto.questionId, prompt: dto.prompt, value: dto.text }
    : {
        questionId: dto.questionId,
        prompt: dto.prompt,
        value: dto.optionLabel,
      };
}

function mapProjectionQuestion(q: ApplyProjectionQuestionDto): ApplyJob["screening"][number] {
  if (q.kind === "single_choice") {
    return {
      id: q.id,
      prompt: q.prompt,
      position: q.position,
      kind: "single_choice",
      options: q.options.map((o) => ({ id: o.id, label: o.label })),
    };
  }
  return {
    id: q.id,
    prompt: q.prompt,
    position: q.position,
    kind: "free_text",
  };
}

/** Sort by position; strip anything beyond title + redacted questions. */
export function mapApplyProjectionDto(dto: JobApplyProjectionDto): ApplyJob {
  return {
    jobId: dto.jobId,
    title: dto.title,
    screening: [...dto.screeningQuestions]
      .sort((a, b) => a.position - b.position)
      .map(mapProjectionQuestion),
  };
}

export function mapCandidateApplicationListItemDto(
  dto: CandidateApplicationListItemDto,
): CandidateApplicationListItem {
  return {
    id: dto.id,
    jobId: dto.jobId,
    jobTitle: dto.jobTitle,
    status: dto.status,
    statusLabel: dto.statusLabel,
    screeningKnockout: dto.screeningKnockout,
  };
}

export function mapCandidateApplicationDto(dto: CandidateApplicationDto): CandidateApplication {
  return {
    id: dto.id,
    candidateId: dto.candidateId,
    jobId: dto.jobId,
    jobTitle: dto.jobTitle,
    resumeSnapshot: dto.resumeSnapshot,
    status: dto.status,
    statusLabel: dto.statusLabel,
    answers: dto.screeningAnswers.map(mapAnswerDto),
    screeningKnockout: dto.screeningKnockout,
    version: dto.version,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}
