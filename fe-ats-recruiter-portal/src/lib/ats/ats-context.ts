import { createContext } from "react";
import type { Actor } from "./types";

export interface AtsContextValue {
  actor: Actor;
  setActor: (id: string) => void;
}

export const AtsContext = createContext<AtsContextValue | null>(null);
