import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { AlertTriangle, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { JobApplicationsBoard } from "@/components/ats/JobApplicationsBoard";
import { SelectionChatPanel } from "@/components/ats/SelectionChatPanel";
import { useApplicationsQuery } from "@/lib/ats/application-hooks";
import { useJobQuery } from "@/lib/ats/job-hooks";
import { useAts } from "@/lib/ats/use-ats";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/jobs/$jobId/applications")({
  component: ApplicationsPage,
});

export function ApplicationsPage() {
  const { jobId } = useParams({ from: "/jobs/$jobId/applications" });
  const { actor } = useAts();
  const { data: job } = useJobQuery(jobId);
  const { applications: apps, isLoading, isError, listQuery } = useApplicationsQuery({ jobId });
  const [selectedApplicationId, setSelectedApplicationId] = useState<string | null>(null);
  // Abaixo de 1280 px quadro e chat viram abas; escolher alguém leva ao chat.
  const [tab, setTab] = useState<"board" | "chat">("board");

  useEffect(() => {
    if (selectedApplicationId !== null) setTab("chat");
  }, [selectedApplicationId]);

  if (!job) return null;

  const selectedApplication = apps.find((app) => app.id === selectedApplicationId) ?? null;
  // O copiloto avalia só a primeira etapa (Triagem), onde toda inscrição começa.
  // As etapas chegam na ordem do processo; a primeira é onde toda inscrição começa.
  const screeningStage = job.stages[0];
  const evaluationBlockedReason =
    selectedApplication !== null &&
    screeningStage !== undefined &&
    selectedApplication.currentStageId !== screeningStage.id
      ? `O copiloto avalia só inscrições na ${screeningStage.name}.`
      : null;
  const countKnown = !isLoading && !isError;
  const newApplicationClass =
    "inline-flex items-center justify-center rounded-md border border-input bg-card px-3 py-1.5 text-[13px] font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="job-applications-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">
          {countKnown && (
            <>
              {apps.length} {apps.length === 1 ? "inscrição" : "inscrições"} ·{" "}
            </>
          )}
          Quadro por etapa, somente leitura.
          {job.status !== "open" && " Vagas em rascunho ou fechadas não aceitam novas inscrições."}
        </p>
        <div className="flex items-center gap-2">
          <Link
            to="/jobs/$jobId"
            params={{ jobId: job.id }}
            className="inline-flex items-center justify-center rounded-md px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            Resumo e seções
          </Link>
          {job.status === "open" ? (
            <Link to="/applications/new" search={{ jobId: job.id }} className={newApplicationClass}>
              Nova inscrição
            </Link>
          ) : (
            <button
              type="button"
              disabled
              title="Vagas em rascunho ou fechadas não aceitam novas inscrições."
              className={cn(newApplicationClass, "cursor-not-allowed opacity-50 active:scale-100")}
            >
              Nova inscrição
            </button>
          )}
        </div>
      </div>

      <div className="-mx-5 flex border-b border-border px-5 xl:hidden" role="tablist">
        {(["board", "chat"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2.5 text-sm transition-colors",
              tab === t
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground",
            )}
          >
            {t === "board" ? (countKnown ? `Quadro (${apps.length})` : "Quadro") : "Copiloto"}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_28rem] xl:items-stretch">
        <div
          className={cn("min-w-0 xl:overflow-y-auto xl:pr-1", tab !== "board" && "hidden xl:block")}
        >
          {isError ? (
            <div
              className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-card p-4"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
              <div className="flex-1 text-sm">
                <p className="font-medium">Não foi possível carregar as inscrições.</p>
                <p className="text-muted-foreground">
                  O ATS não respondeu. Nada foi alterado na vaga.
                </p>
              </div>
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-input px-2.5 py-1.5 text-[13px] font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]"
                onClick={() => void listQuery.refetch()}
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden />
                Tentar de novo
              </button>
            </div>
          ) : isLoading ? (
            <div
              className="grid gap-4 lg:auto-cols-[minmax(12rem,1fr)] lg:grid-flow-col"
              aria-busy
              aria-label="Carregando inscrições…"
            >
              {job.stages.map((stage) => (
                <div key={stage.id}>
                  <div className="mb-2 px-1 text-[13px] font-semibold">{stage.name}</div>
                  <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
                    {[0, 1].map((i) => (
                      <div key={i}>
                        <div className="h-3.5 w-32 animate-pulse rounded bg-muted" />
                        <div className="mt-2 h-3 w-16 animate-pulse rounded bg-muted" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <JobApplicationsBoard
              stages={job.stages}
              applications={apps}
              emptyJobMessage="Ninguém se inscreveu nesta vaga ainda."
              selectedApplicationId={selectedApplicationId}
              onSelectForChat={setSelectedApplicationId}
            />
          )}
        </div>

        <div className={cn("min-w-0 xl:min-h-0", tab !== "chat" && "hidden xl:block")}>
          <SelectionChatPanel
            jobId={job.id}
            actorId={actor.id}
            applicationId={selectedApplicationId}
            applicationStatus={selectedApplication?.status ?? null}
            candidateLabel={selectedApplication?.candidateName ?? null}
            stageLabel={selectedApplication?.currentStageName ?? null}
            evaluationBlockedReason={evaluationBlockedReason}
            onClearSelection={() => setSelectedApplicationId(null)}
          />
        </div>
      </div>
    </div>
  );
}
