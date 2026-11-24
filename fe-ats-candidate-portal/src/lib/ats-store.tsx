import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createAccessCommands } from "./ats/access-commands";
import {
  parsePersistedPortalState,
  serializePersistedPortalState,
  type PendingOtp,
} from "./ats/session-persist";
import type { CandidateAccessSession } from "./ats/session-types";

interface StoreState {
  session: CandidateAccessSession | null;
  pendingOtp: PendingOtp | null;
}

interface StoreApi {
  session: CandidateAccessSession | null;
  requestOtp: (email: string) => Promise<{ ok: true; code: string } | { ok: false; error: string }>;
  peekPendingOtp: (email: string) => string | null;
  refreshDemoOtp: (email: string) => Promise<string | null>;
  verifyOtp: (
    email: string,
    code: string,
    name?: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreApi | null>(null);

const STORAGE_KEY = "ats-portal:v1";

function loadInitial(): StoreState {
  if (typeof window === "undefined") return { session: null, pendingOtp: null };
  return parsePersistedPortalState(window.localStorage.getItem(STORAGE_KEY));
}

export function AtsStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(() => loadInitial());
  const hydratedRef = useRef(false);
  const accessCommands = useMemo(() => createAccessCommands(), []);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    setState(loadInitial());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        serializePersistedPortalState({
          session: state.session,
          pendingOtp: state.pendingOtp,
        }),
      );
    } catch {
      /* ignore quota errors */
    }
  }, [state.session, state.pendingOtp]);

  useEffect(() => {
    if (typeof window !== "undefined" && state.pendingOtp) {
      (window as unknown as { __lastOtp?: string }).__lastOtp = state.pendingOtp.code;
    }
  }, [state.pendingOtp]);

  const api = useMemo<StoreApi>(() => {
    return {
      session: state.session,
      async requestOtp(email) {
        const result = await accessCommands.requestAccess(email);
        if (!result.ok) return result;
        setState((s) => ({
          ...s,
          pendingOtp: {
            email: result.data.email,
            code: result.data.code,
            createdAt: Date.now(),
          },
        }));
        return { ok: true, code: result.data.code };
      },
      peekPendingOtp(email) {
        const normalized = email.trim().toLowerCase();
        if (state.pendingOtp && state.pendingOtp.email === normalized) {
          return state.pendingOtp.code;
        }
        return null;
      },
      async refreshDemoOtp(email) {
        const code = await accessCommands.peekDemoOtp(email);
        if (!code) return null;
        const normalized = email.trim().toLowerCase();
        setState((s) => ({
          ...s,
          pendingOtp: { email: normalized, code, createdAt: Date.now() },
        }));
        return code;
      },
      async verifyOtp(email, code, name) {
        const result = await accessCommands.verifyAccess({ email, token: code, name });
        if (!result.ok) return result;
        const session = result.data;
        setState({ pendingOtp: null, session });
        return { ok: true };
      },
      async signOut() {
        const token = state.session?.sessionToken;
        if (token) await accessCommands.revokeAccess(token);
        setState((s) => ({ ...s, session: null }));
      },
    };
  }, [state, accessCommands]);

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useAts(): StoreApi {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useAts must be used within AtsStoreProvider");
  return ctx;
}
