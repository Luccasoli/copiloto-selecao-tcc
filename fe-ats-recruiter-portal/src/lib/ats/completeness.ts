import type { SectionKey, SectionState } from "./types";
import { SECTION_ORDER } from "./types";

export function incompleteSections(sections: Record<SectionKey, SectionState>): SectionKey[] {
  return SECTION_ORDER.filter((k) => sections[k].status === "incomplete");
}

export function completenessRatio(sections: Record<SectionKey, SectionState>) {
  const total = SECTION_ORDER.length;
  const done = SECTION_ORDER.filter((k) => sections[k].status === "complete").length;
  return { done, total };
}
