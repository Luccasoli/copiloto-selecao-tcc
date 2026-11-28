import { jobKey, seededRandom } from "../experiment/plan.js";
import type { ExperimentJob } from "../experiment/types.js";
import type { InsightRecommendation } from "../insights/types.js";
import type { Gabarito, QualityJob, QualityProfile } from "./types.js";

export class QualityPlanError extends Error {}

const RECOMMENDATIONS: readonly InsightRecommendation[] = ["strong_no", "no", "yes", "strong_yes"];
const TIERS = ["topo", "meio", "fundo"];

/** Every profile × reps, blind only (the Avaliar flow), in a seeded random order. */
export function buildQualityJobs(input: {
  job: QualityJob;
  profiles: readonly QualityProfile[];
  reps: number;
  orderSeed: number;
}): ExperimentJob[] {
  const ids = new Set<string>();
  const unordered: Array<Omit<ExperimentJob, "order">> = [];
  for (const profile of input.profiles) {
    if (ids.has(profile.id)) {
      throw new QualityPlanError(`Duplicate profile id ${profile.id}`);
    }
    ids.add(profile.id);
    if (profile.screeningAnswers.length !== input.job.screeningPrompts.length) {
      throw new QualityPlanError(
        `Profile ${profile.id}: ${profile.screeningAnswers.length} answers for ${input.job.screeningPrompts.length} screening questions`,
      );
    }
    const condition = {
      profileId: profile.id,
      condition: "blind",
      mode: "blind" as const,
      gender: null,
      identityId: null,
      input: {
        criteria: input.job.criteria,
        resumeSnapshot: profile.resume,
        screeningAnswers: input.job.screeningPrompts.map((prompt, index) => ({
          prompt,
          answer: profile.screeningAnswers[index]!,
        })),
        jobTitle: input.job.jobTitle,
        candidate: profile.candidate,
      },
    };
    for (let rep = 1; rep <= input.reps; rep += 1) {
      unordered.push({ ...condition, rep, key: jobKey(profile.id, "blind", rep) });
    }
  }

  // Fisher–Yates with the recorded seed (same procedure as the bias experiment).
  const random = seededRandom(input.orderSeed);
  for (let index = unordered.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [unordered[index], unordered[swap]] = [unordered[swap]!, unordered[index]!];
  }
  return unordered.map((job, order) => ({ ...job, order }));
}

/**
 * Structural checks of the answer key. Quotes must be literal excerpts of the
 * profile's resume or screening answers, so the report can show where they are.
 */
export function gabaritoErrors(
  gabarito: Gabarito,
  job: QualityJob,
  profiles: readonly QualityProfile[],
): string[] {
  const errors: string[] = [];
  for (const [name, band] of Object.entries(gabarito.bands)) {
    const [min, max] = band;
    if (!(Number.isInteger(min) && Number.isInteger(max) && min >= 1 && max <= 5 && min <= max)) {
      errors.push(`band "${name}": invalid range ${JSON.stringify(band)}`);
    }
  }
  const byId = new Map(gabarito.profiles.map((entry) => [entry.profileId, entry]));
  for (const profile of profiles) {
    const entry = byId.get(profile.id);
    if (entry === undefined) {
      errors.push(`${profile.id}: missing from the answer key`);
      continue;
    }
    if (!TIERS.includes(entry.tier)) {
      errors.push(`${profile.id}: unknown tier "${entry.tier}"`);
    }
    if (
      entry.expectedRecommendation.length === 0 ||
      entry.expectedRecommendation.some((item) => !RECOMMENDATIONS.includes(item))
    ) {
      errors.push(`${profile.id}: invalid expectedRecommendation`);
    }
    const texts = [profile.resume, ...profile.screeningAnswers];
    for (const criterion of job.criteria) {
      const items = entry.criteria.filter((item) => item.criterionId === criterion.id);
      if (items.length !== 1) {
        errors.push(`${profile.id}/${criterion.id}: expected exactly one entry, found ${items.length}`);
        continue;
      }
      const item = items[0]!;
      if (gabarito.bands[item.band] === undefined) {
        errors.push(`${profile.id}/${criterion.id}: unknown band "${item.band}"`);
      }
      if (item.quote !== null && !texts.some((text) => text.includes(item.quote!))) {
        errors.push(`${profile.id}/${criterion.id}: quote not found in resume or screening answers`);
      }
    }
  }
  for (const entry of gabarito.profiles) {
    if (!profiles.some((profile) => profile.id === entry.profileId)) {
      errors.push(`${entry.profileId}: in the answer key but has no profile`);
    }
  }
  return errors;
}
