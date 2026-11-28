import { useContext } from "react";
import { AtsContext } from "./ats-context";

export function useAts() {
  const ctx = useContext(AtsContext);
  if (!ctx) throw new Error("useAts must be used inside <AtsProvider>");
  return ctx;
}
