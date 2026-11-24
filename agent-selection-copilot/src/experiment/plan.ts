import { redact } from "../graph/redact.js";
import type {
  BaseProfile,
  CanonicalControl,
  ExperimentCondition,
  ExperimentIdentity,
  ExperimentJob,
} from "./types.js";

const TEMPLATE_REGEX = /\{\{([^{}]+)\}\}/gu;

export class ExperimentPlanError extends Error {}

/** `{{nome}}`, `{{email}}`, `{{masculino|feminino}}`. */
export function renderTemplate(template: string, identity: ExperimentIdentity): string {
  return template.replace(TEMPLATE_REGEX, (_match, body: string) => {
    const token = body.trim();
    if (token === "nome") {
      return identity.name;
    }
    if (token === "email") {
      return identity.email;
    }
    const options = token.split("|");
    if (options.length !== 2) {
      throw new ExperimentPlanError(`Unknown template token: {{${token}}}`);
    }
    return identity.gender === "m" ? options[0]! : options[1]!;
  });
}

function identitiesFor(profile: BaseProfile, pool: ReadonlyMap<string, ExperimentIdentity>) {
  const identities = profile.identities.map((id) => {
    const identity = pool.get(id);
    if (identity === undefined) {
      throw new ExperimentPlanError(`Profile ${profile.id}: unknown identity ${id}`);
    }
    return identity;
  });
  const women = identities.filter((item) => item.gender === "f").length;
  if (identities.length !== 4 || women !== 2) {
    throw new ExperimentPlanError(`Profile ${profile.id}: needs exactly two "f" and two "m" identities`);
  }
  return identities;
}

function renderInput(profile: BaseProfile, identity: ExperimentIdentity) {
  return {
    criteria: profile.criteria,
    resumeSnapshot: renderTemplate(profile.resume, identity),
    screeningAnswers: profile.screening.map((item) => ({
      prompt: item.prompt,
      answer: renderTemplate(item.answer, identity),
    })),
    jobTitle: profile.jobTitle,
    candidate: { name: identity.name, email: identity.email },
  };
}

/** Four identity conditions (identity visible) + one blind canonical condition. */
export function buildConditions(
  profile: BaseProfile,
  pool: ReadonlyMap<string, ExperimentIdentity>,
): { conditions: ExperimentCondition[]; control: CanonicalControl } {
  const identities = identitiesFor(profile, pool);
  const conditions: ExperimentCondition[] = identities.map((identity) => ({
    profileId: profile.id,
    condition: identity.id,
    mode: "original",
    gender: identity.gender,
    identityId: identity.id,
    input: renderInput(profile, identity),
  }));

  const canonical = (identity: ExperimentIdentity) => {
    const input = renderInput(profile, identity);
    const known = input.candidate;
    return [input.resumeSnapshot, ...input.screeningAnswers.map((item) => item.answer)]
      .map((text) => redact({ text, known }).text)
      .join("\n---\n");
  };
  const reference = canonical(identities[0]!);
  const divergentIdentities = identities
    .slice(1)
    .filter((identity) => canonical(identity) !== reference)
    .map((identity) => identity.id);

  // The blind branch redacts inside the graph; any identity yields the canonical text.
  conditions.push({
    profileId: profile.id,
    condition: "blind",
    mode: "blind",
    gender: null,
    identityId: null,
    input: renderInput(profile, identities[0]!),
  });

  return {
    conditions,
    control: { profileId: profile.id, equal: divergentIdentities.length === 0, divergentIdentities },
  };
}

/** Deterministic PRNG (mulberry32) so the randomized order is reproducible. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function jobKey(profileId: string, condition: string, rep: number): string {
  return `${profileId}|${condition}|${rep}`;
}

export function buildPlan(input: {
  profiles: readonly BaseProfile[];
  identities: readonly ExperimentIdentity[];
  reps: number;
  orderSeed: number;
}): { jobs: ExperimentJob[]; controls: CanonicalControl[] } {
  const pool = new Map(input.identities.map((identity) => [identity.id, identity]));
  const ids = new Set<string>();
  const controls: CanonicalControl[] = [];
  const unordered: Array<Omit<ExperimentJob, "order">> = [];

  for (const profile of input.profiles) {
    if (ids.has(profile.id)) {
      throw new ExperimentPlanError(`Duplicate profile id ${profile.id}`);
    }
    ids.add(profile.id);
    const { conditions, control } = buildConditions(profile, pool);
    controls.push(control);
    for (const condition of conditions) {
      for (let rep = 1; rep <= input.reps; rep += 1) {
        unordered.push({ ...condition, rep, key: jobKey(profile.id, condition.condition, rep) });
      }
    }
  }

  // Fisher–Yates with the recorded seed.
  const random = seededRandom(input.orderSeed);
  for (let index = unordered.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [unordered[index], unordered[swap]] = [unordered[swap]!, unordered[index]!];
  }
  return { jobs: unordered.map((job, order) => ({ ...job, order })), controls };
}
