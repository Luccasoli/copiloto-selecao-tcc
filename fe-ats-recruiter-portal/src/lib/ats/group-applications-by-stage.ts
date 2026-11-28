import type { ApplicationCatalogItem, Stage } from "./types";

export const UNASSIGNED_STAGE_ID = "__unassigned__";

export interface StageColumn {
  stage: Stage;
  applications: ApplicationCatalogItem[];
}

export function groupApplicationsByStage(
  stages: Stage[],
  applications: ApplicationCatalogItem[],
): StageColumn[] {
  const byStageId = new Map<string, ApplicationCatalogItem[]>();
  for (const stage of stages) {
    byStageId.set(stage.id, []);
  }

  const unassigned: ApplicationCatalogItem[] = [];
  for (const application of applications) {
    const bucket = byStageId.get(application.currentStageId);
    if (bucket) {
      bucket.push(application);
    } else {
      unassigned.push(application);
    }
  }

  const columns: StageColumn[] = stages.map((stage) => ({
    stage,
    applications: byStageId.get(stage.id) ?? [],
  }));

  if (unassigned.length > 0) {
    columns.push({
      stage: { id: UNASSIGNED_STAGE_ID, name: "Sem etapa" },
      applications: unassigned,
    });
  }

  return columns;
}
