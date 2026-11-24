/**
 * Step anchors logged by `scripts/demo.ts` and checked by
 * `scripts/gate-simular-uso-anchors.ts` for the história operacional.
 * See ADR 0003.
 */
export const SIMULAR_USO_PART1_STEP_ANCHORS = [
  "1.1",
  "1.2",
  "1.3",
  "1.4",
  "1.5",
  "1.6",
  "1.7",
  "1.8",
  "1.9",
  "1.10",
  "1.11",
  "1.12",
  "1.13",
  "1.14",
  "1.15",
  "1.16",
] as const;

export type SimularUsoPart1StepAnchor =
  (typeof SIMULAR_USO_PART1_STEP_ANCHORS)[number];
