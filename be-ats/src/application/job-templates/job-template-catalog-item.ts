import {
  evaluateJobTemplateSectionCompleteness,
  type JobTemplate,
} from "../../domain/job-templates/job-template.js";
import type { JobTemplateListPage } from "../contracts/queries.js";

export type JobTemplateCatalogItem = JobTemplateListPage["data"][number];

export function toJobTemplateCatalogItem(
  template: JobTemplate,
): JobTemplateCatalogItem {
  return {
    id: template.id,
    name: template.name,
    title: template.title,
    department: template.department,
    jobSections: evaluateJobTemplateSectionCompleteness(template),
  };
}
