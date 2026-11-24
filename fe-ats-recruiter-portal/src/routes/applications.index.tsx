import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { ListEmpty, ListError, ListHeader, ListRows, ListSkeleton } from "@/components/ats/ListKit";
import { rowClass, rowPrimaryLinkClass } from "@/components/ats/list-classes";
import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { ApplicationStatusPill } from "@/components/ats/ApplicationStatusPill";
import { useApplicationsQuery } from "@/lib/ats/application-hooks";
import { useJobQuery, useJobsQuery } from "@/lib/ats/job-hooks";
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@/lib/ats/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/applications/")({
  component: ApplicationsIndex,
});

const STATUSES: ApplicationStatus[] = ["active", "hired", "rejected", "withdrawn"];

function ApplicationsIndex() {
  const { applications, isLoading, isError, listQuery } = useApplicationsQuery();
  const { jobs } = useJobsQuery();

  const [jobFilter, setJobFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<string>("all");

  const { data: filteredJobDetail } = useJobQuery(jobFilter === "all" ? "" : jobFilter);
  const stagesForJob = filteredJobDetail?.stages ?? [];

  const rows = useMemo(() => {
    return applications.filter((a) => {
      if (jobFilter !== "all" && a.jobId !== jobFilter) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (jobFilter !== "all" && stageFilter !== "all" && a.currentStageId !== stageFilter)
        return false;
      return true;
    });
  }, [applications, jobFilter, statusFilter, stageFilter]);

  return (
    <div className="space-y-6">
      <ListHeader
        title="Inscrições"
        description="Todas as inscrições recebidas, com status e etapa oficiais do ATS."
        actions={
          <Button asChild className="gap-1.5">
            <Link to="/applications/new">
              <Plus className="h-4 w-4" aria-hidden />
              Nova inscrição
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <FilterField label="Vaga" className="col-span-2 sm:w-[260px]">
          <Select
            value={jobFilter}
            onValueChange={(v) => {
              setJobFilter(v);
              setStageFilter("all");
            }}
          >
            <SelectTrigger className="h-9 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as vagas</SelectItem>
              {jobs.map((j) => (
                <SelectItem key={j.id} value={j.id}>
                  {j.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>

        <FilterField label="Status" className="sm:w-[160px]">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {APPLICATION_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>

        <FilterField label="Etapa" className="sm:w-[200px]">
          <Select value={stageFilter} onValueChange={setStageFilter} disabled={jobFilter === "all"}>
            <SelectTrigger className="h-9 w-full">
              <SelectValue placeholder={jobFilter === "all" ? "Escolha uma vaga" : undefined} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as etapas</SelectItem>
              {stagesForJob.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>

        <span className="col-span-2 text-xs tabular-nums text-muted-foreground sm:ml-auto">
          {rows.length} de {applications.length}
        </span>
      </div>

      <ListRows
        header={
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_7rem_8rem] gap-4">
            <span>Candidato</span>
            <span>Vaga</span>
            <span>Status</span>
            <span>Etapa atual</span>
          </div>
        }
      >
        {isError ? (
          <ListError what="as inscrições" onRetry={() => void listQuery.refetch()} />
        ) : isLoading ? (
          <ListSkeleton label="Carregando inscrições…" />
        ) : rows.length === 0 ? (
          <ListEmpty>
            {applications.length === 0
              ? "Nenhuma inscrição registrada ainda."
              : "Nenhuma inscrição corresponde aos filtros."}
          </ListEmpty>
        ) : (
          rows.map((a) => (
            <li key={a.id} className={rowClass}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_7rem_8rem]">
                <div className="min-w-0">
                  <Link
                    to="/applications/$applicationId"
                    params={{ applicationId: a.id }}
                    className={rowPrimaryLinkClass + " line-clamp-2 break-words md:line-clamp-1"}
                    title={a.candidateName || undefined}
                  >
                    {a.candidateName || "—"}
                  </Link>
                  <div
                    className="truncate text-[13px] text-muted-foreground"
                    title={a.candidateEmail}
                  >
                    <span className="md:hidden">
                      {a.currentStageName || "—"} · {a.jobTitle || "—"}
                    </span>
                    <span className="hidden md:inline">{a.candidateEmail}</span>
                  </div>
                </div>
                <span
                  className="hidden truncate text-sm text-muted-foreground md:block"
                  title={a.jobTitle}
                >
                  {a.jobTitle || "—"}
                </span>
                <ApplicationStatusPill status={a.status} />
                <span className="hidden truncate text-sm text-muted-foreground md:block">
                  {a.currentStageName || "—"}
                </span>
              </div>
            </li>
          ))
        )}
      </ListRows>
    </div>
  );
}

function FilterField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={"flex min-w-0 flex-col gap-1 " + (className ?? "")}>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
