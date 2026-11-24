import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { listJobTemplates, getJobTemplate } from "../api/job-templates";
import { mapJobTemplateCatalogDto, mapJobTemplateDto } from "../api/template-mapper";
import type { JobTemplate, JobTemplateCatalogItem } from "./types";

export const templateKeys = {
  list: (actorId: string) => ["job-templates", actorId] as const,
  detail: (actorId: string, templateId: string) => ["job-templates", actorId, templateId] as const,
};

export function templatesListQueryOptions(actorId: string) {
  return queryOptions({
    queryKey: templateKeys.list(actorId),
    queryFn: async (): Promise<JobTemplateCatalogItem[]> => {
      const result = await listJobTemplates(actorId);
      return result.data.map(mapJobTemplateCatalogDto);
    },
  });
}

export function templateQueryOptions(actorId: string, templateId: string) {
  return queryOptions({
    queryKey: templateKeys.detail(actorId, templateId),
    queryFn: async (): Promise<JobTemplate> => {
      const result = await getJobTemplate(actorId, templateId);
      return mapJobTemplateDto(result.data, result.etag);
    },
  });
}

export async function ensureTemplatesList(
  queryClient: QueryClient,
  actorId: string,
): Promise<JobTemplateCatalogItem[]> {
  return queryClient.ensureQueryData(templatesListQueryOptions(actorId));
}

export async function ensureTemplate(
  queryClient: QueryClient,
  actorId: string,
  templateId: string,
): Promise<JobTemplate> {
  return queryClient.ensureQueryData(templateQueryOptions(actorId, templateId));
}

export function readTemplateFromCache(
  queryClient: QueryClient,
  actorId: string,
  templateId: string,
): JobTemplate | undefined {
  return queryClient.getQueryData<JobTemplate>(templateKeys.detail(actorId, templateId));
}

export function writeTemplateToCache(
  queryClient: QueryClient,
  actorId: string,
  template: JobTemplate,
): void {
  queryClient.setQueryData(templateKeys.detail(actorId, template.id), template);
}

export function prependTemplateInList(
  queryClient: QueryClient,
  actorId: string,
  item: JobTemplateCatalogItem,
): void {
  queryClient.setQueryData<JobTemplateCatalogItem[]>(templateKeys.list(actorId), (prev) => {
    const list = prev ?? [];
    if (list.some((existing) => existing.id === item.id)) return list;
    return [item, ...list];
  });
}
