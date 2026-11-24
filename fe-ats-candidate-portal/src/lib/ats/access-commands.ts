import { formatProblem } from "../api/problem";
import { ApiError } from "../api/client";
import {
  getLastAccessChallenge,
  requestCandidateAccess,
  revokeCandidateAccessSession,
  verifyCandidateAccess,
} from "../api/candidate-access";
import type { CandidateAccessSession } from "./session-types";

export type { CandidateAccessSession } from "./session-types";

export type AccessCommandResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return formatProblem(err.problem);
  if (err instanceof Error) return err.message;
  return "Falha inesperada ao falar com o servidor.";
}

export type AccessCommands = {
  requestAccess: (email: string) => Promise<AccessCommandResult<{ code: string; email: string }>>;
  peekDemoOtp: (email: string) => Promise<string | null>;
  verifyAccess: (input: {
    email: string;
    token: string;
    name?: string;
  }) => Promise<AccessCommandResult<CandidateAccessSession>>;
  revokeAccess: (sessionToken: string) => Promise<void>;
};

export function createAccessCommands(): AccessCommands {
  return {
    async requestAccess(email) {
      const normalized = email.trim().toLowerCase();
      try {
        await requestCandidateAccess(normalized);
        const challenge = await getLastAccessChallenge();
        if (!challenge || challenge.email !== normalized) {
          return {
            ok: false,
            error:
              "Código solicitado, mas o OTP de demonstração não está disponível. Confira last-challenge no backend.",
          };
        }
        return { ok: true, data: { code: challenge.token, email: normalized } };
      } catch (err) {
        return { ok: false, error: errorMessage(err) };
      }
    },

    async peekDemoOtp(email) {
      const normalized = email.trim().toLowerCase();
      try {
        const challenge = await getLastAccessChallenge();
        if (!challenge || challenge.email !== normalized) return null;
        return challenge.token;
      } catch {
        return null;
      }
    },

    async verifyAccess({ email, token, name }) {
      const normalized = email.trim().toLowerCase();
      try {
        const session = await verifyCandidateAccess({
          email: normalized,
          token: token.trim(),
          name,
        });
        const displayName = name?.trim() || "";
        const access: CandidateAccessSession = {
          email: normalized,
          name: displayName || normalized,
          candidateId: session.candidateId,
          sessionId: session.id,
          sessionToken: session.sessionToken,
          expiresAt: session.expiresAt,
          loggedInAt: Date.now(),
        };
        return { ok: true, data: access };
      } catch (err) {
        return { ok: false, error: errorMessage(err) };
      }
    },

    async revokeAccess(sessionToken) {
      try {
        await revokeCandidateAccessSession(sessionToken);
      } catch {
        /* local sign-out still proceeds */
      }
    },
  };
}
