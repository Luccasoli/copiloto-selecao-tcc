import type { CandidateListItem } from "../contracts/queries.js";

export type CandidateCatalogRow = {
  id: string;
  createdAt: Date;
  name: string;
  email: string;
  applicationCount: number;
};

export type CandidateCatalogItem = CandidateListItem;

export function toCandidateCatalogItem(
  row: CandidateCatalogRow,
): CandidateCatalogItem {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    applicationCount: row.applicationCount,
  };
}
