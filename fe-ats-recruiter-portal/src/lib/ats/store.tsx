import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { Actor } from "./types";
import { ACTORS } from "./actors";
import { AtsContext } from "./ats-context";
import { setDemoActorId } from "./demo-actor";

export function AtsProvider({ children }: { children: ReactNode }) {
  const [actor, setActorState] = useState<Actor>(ACTORS[0]);

  const setActor = useCallback((id: string) => {
    const found = ACTORS.find((a) => a.id === id);
    if (found) {
      setDemoActorId(found.id);
      setActorState(found);
    }
  }, []);

  const value = useMemo(() => ({ actor, setActor }), [actor, setActor]);

  return <AtsContext.Provider value={value}>{children}</AtsContext.Provider>;
}
