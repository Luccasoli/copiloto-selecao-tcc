import { useQuery } from "@tanstack/react-query";
import { useAts } from "./use-ats";
import { templatesListQueryOptions, templateQueryOptions } from "./template-queries";

export function useTemplatesQuery(options?: { enabled?: boolean }) {
  const { actor } = useAts();
  const listQuery = useQuery({
    ...templatesListQueryOptions(actor.id),
    enabled: options?.enabled ?? true,
  });

  return {
    templates: listQuery.data ?? [],
    isLoading: listQuery.isLoading,
    isError: listQuery.isError,
    listQuery,
  };
}

export function useTemplateQuery(templateId: string) {
  const { actor } = useAts();
  return useQuery({
    ...templateQueryOptions(actor.id, templateId),
    enabled: Boolean(templateId),
  });
}
