/** Seed recruiter UUIDs from be-ats (synthetic demo only). Keep in sync with be-ats/src/demo/seed-constants.ts */
export const RECRUITER_IDS: Record<string, string> = {
  ada: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  ben: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

export function delegatedRecruiterIdForActor(actorId: string): string {
  const id = RECRUITER_IDS[actorId];
  if (!id) {
    throw new Error(`Unknown Actor id for delegated recruiter: ${actorId}`);
  }
  return id;
}
