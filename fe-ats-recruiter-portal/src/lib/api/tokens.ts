/** Seed Bearer tokens from be-ats (synthetic only). */
export const ACTOR_TOKENS: Record<string, string> = {
  ada: "seed-token-ada-recruiter",
  ben: "seed-token-ben-recruiter",
};

export function tokenForActor(actorId: string): string {
  const token = ACTOR_TOKENS[actorId];
  if (!token) {
    throw new Error(`Unknown Actor id for seed token: ${actorId}`);
  }
  return token;
}
