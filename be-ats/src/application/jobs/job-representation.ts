import {
  evaluateJobSectionCompleteness,
  type Job,
} from "../../domain/jobs/job.js";
import type { JobRepresentation } from "../contracts/commands.js";
import { toScreeningQuestionRepresentation } from "./screening-question-representation.js";

export function toJobRepresentation(job: Job): JobRepresentation {
  const criteriaByStage = new Map<
    string,
    Array<{
      id: string;
      name: string;
      description: string;
      position: number;
    }>
  >();

  for (const criterion of job.criteria) {
    const bucket = criteriaByStage.get(criterion.stageId) ?? [];
    bucket.push({
      id: criterion.id,
      name: criterion.name,
      description: criterion.description,
      position: criterion.position,
    });
    criteriaByStage.set(criterion.stageId, bucket);
  }

  for (const bucket of criteriaByStage.values()) {
    bucket.sort((left, right) => left.position - right.position);
  }

  return {
    id: job.id,
    title: job.title,
    description: job.description,
    status: job.status,
    version: job.version,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    sourcedFromTemplateId: job.sourcedFromTemplateId,
    sourcedFromJobId: job.sourcedFromJobId,
    department: job.department,
    employmentType: job.employmentType,
    seniority: job.seniority,
    headcount: job.headcount,
    responsibilities: job.responsibilities,
    requirements: job.requirements,
    niceToHaves: job.niceToHaves,
    workMode: job.workMode,
    location: job.location,
    timezone: job.timezone,
    currency: job.currency,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    payPeriod: job.payPeriod,
    benefitsSummary: job.benefitsSummary,
    businessJustification: job.businessJustification,
    targetHireDate: job.targetHireDate,
    costCenter: job.costCenter,
    hiringManagerName: job.hiringManagerName,
    backupRecruiterNote: job.backupRecruiterNote,
    screeningQuestions: [...job.screeningQuestions]
      .sort((left, right) => left.position - right.position)
      .map(toScreeningQuestionRepresentation),
    jobSections: evaluateJobSectionCompleteness(job),
    hiringProcess: {
      stages: [...job.stages]
        .sort((left, right) => left.position - right.position)
        .map((stage) => ({
          id: stage.id,
          name: stage.name,
          position: stage.position,
        })),
    },
    evaluationRubric: {
      stages: [...job.stages]
        .sort((left, right) => left.position - right.position)
        .flatMap((stage) => {
          const criteria = criteriaByStage.get(stage.id);
          if (criteria === undefined || criteria.length === 0) {
            return [];
          }
          return [{ stageId: stage.id, criteria }];
        }),
    },
  };
}
