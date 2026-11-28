import { useCallback, useSyncExternalStore } from "react";

/**
 * Modo pesquisa (TCC): quando ligado, os cartões do copiloto mostram dados técnicos
 * (tokens, tempos, versões). Só muda o que fica visível; nenhuma chamada de API muda.
 * A escolha fica no navegador (localStorage) e sobrevive ao recarregar.
 */
const KEY = "ats.researchMode";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setResearchMode(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
  } catch {
    // Sem storage (aba privada, preview): o modo vale só até recarregar.
  }
  for (const l of listeners) l();
}

export function useResearchMode(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((value: boolean) => setResearchMode(value), []);
  return [on, set];
}
