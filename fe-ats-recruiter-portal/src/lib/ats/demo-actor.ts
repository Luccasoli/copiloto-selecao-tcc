/** Demo Actor id for route loaders (outside React). Synced by AtsProvider. */
let demoActorId = "ada";

export function getDemoActorId(): string {
  return demoActorId;
}

export function setDemoActorId(id: string): void {
  demoActorId = id;
}
