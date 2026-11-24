import type { JobTemplate } from "../../domain/job-templates/job-template.js";
import type { MemoryState } from "./transaction-manager.js";

export function createMemoryJobTemplateQueries(state: MemoryState): {
  listJobTemplates(input: {
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: JobTemplate[];
    hasMore: boolean;
  }>;
  getJobTemplate(templateId: string): Promise<JobTemplate | null>;
} {
  return {
    listJobTemplates(input) {
      let templates = [...state.jobTemplates.values()];

      templates.sort((left, right) => {
        const byTime = right.createdAt.getTime() - left.createdAt.getTime();
        if (byTime !== 0) {
          return byTime;
        }
        return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
      });

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt.getTime();
        const cursorId = input.cursor.id;
        templates = templates.filter((template) => {
          const createdAt = template.createdAt.getTime();
          if (createdAt < cursorTime) {
            return true;
          }
          if (createdAt > cursorTime) {
            return false;
          }
          return template.id < cursorId;
        });
      }

      const pageItems = templates.slice(0, input.limit);
      const hasMore = templates.length > input.limit;

      return Promise.resolve({
        data: pageItems.map(cloneJobTemplate),
        hasMore,
      });
    },
    getJobTemplate(templateId) {
      const template = state.jobTemplates.get(templateId);
      if (template === undefined) {
        return Promise.resolve(null);
      }

      return Promise.resolve(cloneJobTemplate(template));
    },
  };
}

function cloneJobTemplate(template: JobTemplate): JobTemplate {
  return {
    ...template,
    stages: template.stages.map((stage) => ({ ...stage })),
    criteria: template.criteria.map((criterion) => ({ ...criterion })),
    screeningQuestions: template.screeningQuestions.map((question) => ({
      ...question,
    })),
  };
}
