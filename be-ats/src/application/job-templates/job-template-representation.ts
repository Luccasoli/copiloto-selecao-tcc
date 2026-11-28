import type { JobTemplate } from "../../domain/job-templates/job-template.js";
import { evaluateJobTemplateSectionCompleteness } from "../../domain/job-templates/job-template.js";
import type { JobTemplateRepresentation } from "../contracts/commands.js";
import { toScreeningQuestionRepresentation } from "../jobs/screening-question-representation.js";

export function toJobTemplateRepresentation(
  template: JobTemplate,
): JobTemplateRepresentation {
  const criteriaByStage = new Map<
    string,
    Array<{
      id: string;
      name: string;
      description: string;
      position: number;
    }>
  >();

  for (const criterion of template.criteria) {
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
    id: template.id,
    name: template.name,
    version: template.version,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
    title: template.title,
    description: template.description,
    department: template.department,
    employmentType: template.employmentType,
    seniority: template.seniority,
    headcount: template.headcount,
    responsibilities: template.responsibilities,
    requirements: template.requirements,
    niceToHaves: template.niceToHaves,
    workMode: template.workMode,
    location: template.location,
    timezone: template.timezone,
    currency: template.currency,
    salaryMin: template.salaryMin,
    salaryMax: template.salaryMax,
    payPeriod: template.payPeriod,
    benefitsSummary: template.benefitsSummary,
    businessJustification: template.businessJustification,
    targetHireDate: template.targetHireDate,
    costCenter: template.costCenter,
    hiringManagerName: template.hiringManagerName,
    backupRecruiterNote: template.backupRecruiterNote,
    screeningQuestions: [...template.screeningQuestions]
      .sort((left, right) => left.position - right.position)
      .map(toScreeningQuestionRepresentation),
    jobSections: evaluateJobTemplateSectionCompleteness(template),
    hiringProcess: {
      stages: [...template.stages]
        .sort((left, right) => left.position - right.position)
        .map((stage) => ({
          id: stage.id,
          name: stage.name,
          position: stage.position,
        })),
    },
    evaluationRubric: {
      stages: [...template.stages]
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
