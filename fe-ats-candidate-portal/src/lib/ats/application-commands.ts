import { useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { formatProblem } from "../api/problem";
import {
  createCandidateApplication,
  getMyApplication,
  listMyApplications,
} from "../api/candidate-applications";
import { toScreeningAnswerInputs } from "../api/application-mapper";
import type { CandidateApplication, ScreeningAnswerDraft } from "./application-types";
import {
  prependApplicationInList,
  readApplyProjectionFromCache,
  writeApplicationToCache,
} from "./application-queries";
import { useAts } from "../ats-store";

type OkCreate = {
  ok: true;
  application: CandidateApplication;
  knockedOut: boolean;
  existed: boolean;
};
type Err = { ok: false; error: string };
export type CreateApplicationResult = OkCreate | Err;

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return formatProblem(err.problem);
  if (err instanceof Error) return err.message;
  return "Falha inesperada ao falar com o servidor.";
}

export type ApplicationCommands = {
  createApplication: (input: {
    jobId: string;
    resumeSnapshot: string;
    answers: ScreeningAnswerDraft[];
  }) => Promise<CreateApplicationResult>;
};

export function createApplicationCommands(deps: {
  queryClient: QueryClient;
  sessionToken: string;
  candidateId: string;
}): ApplicationCommands {
  const { queryClient, sessionToken, candidateId } = deps;

  return {
    async createApplication(input) {
      const resume = input.resumeSnapshot.trim();
      if (!resume) {
        return { ok: false, error: "O Resume Snapshot não pode ficar vazio." };
      }

      const projection = readApplyProjectionFromCache(queryClient, candidateId, input.jobId);
      if (!projection) {
        return { ok: false, error: "Job não encontrado." };
      }

      const screeningAnswers = toScreeningAnswerInputs(
        input.answers,
        projection.screening.map((q) => ({ id: q.id, kind: q.kind })),
      );

      try {
        const dto = await createCandidateApplication(sessionToken, {
          jobId: input.jobId,
          resumeSnapshot: resume,
          screeningAnswers,
        });
        const application = writeApplicationToCache(queryClient, candidateId, dto);
        prependApplicationInList(queryClient, candidateId, application);
        return {
          ok: true,
          application,
          knockedOut: application.screeningKnockout,
          existed: false,
        };
      } catch (err) {
        if (err instanceof ApiError && err.problem.code === "application_conflict") {
          return resolveExistingApplication({
            queryClient,
            sessionToken,
            candidateId,
            jobId: input.jobId,
          });
        }
        return { ok: false, error: errorMessage(err) };
      }
    },
  };
}

export function useApplicationCommands(): ApplicationCommands | null {
  const queryClient = useQueryClient();
  const { session } = useAts();
  return useMemo(() => {
    if (!session) return null;
    return createApplicationCommands({
      queryClient,
      sessionToken: session.sessionToken,
      candidateId: session.candidateId,
    });
  }, [queryClient, session]);
}

async function resolveExistingApplication(input: {
  queryClient: QueryClient;
  sessionToken: string;
  candidateId: string;
  jobId: string;
}): Promise<CreateApplicationResult> {
  const { queryClient, sessionToken, candidateId, jobId } = input;
  try {
    const page = await listMyApplications(sessionToken);
    const match = page.data.find((item) => item.jobId === jobId);
    if (!match) {
      return {
        ok: false,
        error: "Você já se candidatou a este Job, mas a Application existente não foi encontrada.",
      };
    }
    const dto = await getMyApplication(sessionToken, match.id);
    const application = writeApplicationToCache(queryClient, candidateId, dto);
    prependApplicationInList(queryClient, candidateId, application);
    return {
      ok: true,
      application,
      knockedOut: application.screeningKnockout,
      existed: true,
    };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}
