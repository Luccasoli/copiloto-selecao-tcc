import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Columns3, FileText, LayoutTemplate, Plus, Search } from "lucide-react";
import { toast } from "sonner";

import { useJobsQuery } from "@/lib/ats/job-hooks";
import { useJobCommands } from "@/lib/ats/job-commands";
import { useTemplatesQuery } from "@/lib/ats/template-hooks";
import { useTemplateCommands } from "@/lib/ats/template-commands";
import { ApiError } from "@/lib/api/client";
import { formatProblem } from "@/lib/api/problem";
import type { JobStatus } from "@/lib/ats/types";
import { JOB_STATUS_LABELS } from "@/lib/ats/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusPill } from "@/components/ats/StatusPill";
import {
  ListEmpty,
  ListError,
  ListHeader,
  ListRows,
  ListSkeleton,
  Segmented,
} from "@/components/ats/ListKit";
import { rowClass, rowPrimaryLinkClass, rowSecondaryClass } from "@/components/ats/list-classes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/jobs/")({
  component: JobsIndex,
});

type StatusFilter = JobStatus | "all";

function JobsIndex() {
  const { createJob } = useJobCommands();
  const { createJobFromTemplate } = useTemplateCommands();
  const { jobs, isLoading: jobsLoading, isError: jobsError, listQuery: jobsQuery } = useJobsQuery();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [fromTplOpen, setFromTplOpen] = useState(false);
  const [tplId, setTplId] = useState("");
  const [fromTplTitle, setFromTplTitle] = useState("");
  const { templates, isLoading: templatesLoading } = useTemplatesQuery({
    enabled: fromTplOpen,
  });

  const filtered = useMemo(() => {
    return jobs.filter((j) => {
      if (filter !== "all" && j.status !== filter) return false;
      if (query.trim() && !j.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
  }, [jobs, filter, query]);

  const counts = useMemo(
    () => ({
      all: jobs.length,
      draft: jobs.filter((j) => j.status === "draft").length,
      open: jobs.filter((j) => j.status === "open").length,
      closed: jobs.filter((j) => j.status === "closed").length,
    }),
    [jobs],
  );

  useEffect(() => {
    if (!fromTplOpen || templatesLoading || templates.length === 0) return;
    if (tplId && templates.some((t) => t.id === tplId)) return;
    const first = templates[0];
    if (!first) return;
    setTplId(first.id);
    setFromTplTitle(first.title ?? first.name);
  }, [fromTplOpen, templates, templatesLoading, tplId]);

  async function submitCreate() {
    const t = title.trim();
    if (!t) {
      toast.error("Informe um título para a vaga.");
      return;
    }
    try {
      const job = await createJob(t);
      setOpen(false);
      setTitle("");
      toast.success(`Vaga criada como ${JOB_STATUS_LABELS.draft.toLowerCase()}.`);
      navigate({ to: "/jobs/$jobId", params: { jobId: job.id } });
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? formatProblem(err.problem)
          : err instanceof Error
            ? err.message
            : "Erro ao criar vaga.",
      );
    }
  }

  function openFromTemplate() {
    setTplId("");
    setFromTplTitle("");
    setFromTplOpen(true);
  }

  function onPickTemplate(id: string) {
    setTplId(id);
    const t = templates.find((x) => x.id === id);
    if (t) setFromTplTitle(t.title ?? t.name);
  }

  async function submitFromTemplate() {
    if (!tplId) {
      toast.error("Selecione um modelo.");
      return;
    }
    const t = fromTplTitle.trim();
    if (!t) {
      toast.error("Informe um título para a vaga.");
      return;
    }
    const r = await createJobFromTemplate({ templateId: tplId, title: t });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    setFromTplOpen(false);
    toast.success("Vaga criada a partir do modelo.");
    navigate({ to: "/jobs/$jobId", params: { jobId: r.job.id } });
  }

  const filters: { key: StatusFilter; label: string }[] = [
    { key: "all", label: "Todas" },
    { key: "draft", label: JOB_STATUS_LABELS.draft },
    { key: "open", label: JOB_STATUS_LABELS.open },
    { key: "closed", label: JOB_STATUS_LABELS.closed },
  ];

  return (
    <div className="space-y-6">
      <ListHeader
        title="Vagas"
        description="Crie uma vaga só com o título; o resto é preenchido nas seções da vaga."
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="gap-1.5">
                <Plus className="h-4 w-4" aria-hidden />
                Nova vaga
                <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuItem className="items-start gap-3 py-2" onSelect={() => setOpen(true)}>
                <FileText className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden />
                <span>
                  <span className="block font-medium">Em branco</span>
                  <span className="block text-xs text-muted-foreground">
                    Só o título; o resto nas seções.
                  </span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem className="items-start gap-3 py-2" onSelect={openFromTemplate}>
                <LayoutTemplate className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden />
                <span>
                  <span className="block font-medium">A partir de modelo</span>
                  <span className="block text-xs text-muted-foreground">
                    Copia as seções de um modelo.
                  </span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <Dialog open={fromTplOpen} onOpenChange={setFromTplOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar vaga a partir de modelo</DialogTitle>
            <DialogDescription>
              A vaga nasce como {JOB_STATUS_LABELS.draft.toLowerCase()}. Gestor de contratação e
              data-alvo de contratação não são copiados.
            </DialogDescription>
          </DialogHeader>
          {templatesLoading ? (
            <p className="text-sm text-muted-foreground">Carregando modelos…</p>
          ) : templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum modelo ainda. Crie um em Modelos primeiro.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Modelo</Label>
                <Select value={tplId || undefined} onValueChange={onPickTemplate}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um modelo" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="from-tpl-title">Título da vaga</Label>
                <Input
                  id="from-tpl-title"
                  autoFocus
                  value={fromTplTitle}
                  onChange={(e) => setFromTplTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitFromTemplate();
                  }}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFromTplOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => void submitFromTemplate()}
              disabled={templatesLoading || templates.length === 0 || !tplId}
            >
              Criar vaga
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar vaga</DialogTitle>
            <DialogDescription>
              Uma vaga começa como{" "}
              <span className="font-medium">{JOB_STATUS_LABELS.draft.toLowerCase()}</span>. Só o
              título é obrigatório agora.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="job-title">Título</Label>
            <Input
              id="job-title"
              autoFocus
              placeholder="Ex.: Professor Assistente de Física"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitCreate();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void submitCreate()}>Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          options={filters.map((f) => ({
            ...f,
            count: jobsLoading || jobsError ? undefined : counts[f.key],
          }))}
          value={filter}
          onChange={setFilter}
        />

        <div className="relative w-full sm:ml-auto sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título…"
            className="pl-8"
          />
        </div>
      </div>

      <ListRows
        header={
          <div className="grid grid-cols-[minmax(0,1fr)_8rem_7rem_8rem] gap-4">
            <span>Vaga</span>
            <span>Status</span>
            <span>Inscrições</span>
            <span />
          </div>
        }
      >
        {jobsError ? (
          <ListError what="as vagas" onRetry={() => void jobsQuery.refetch()} />
        ) : jobsLoading ? (
          <ListSkeleton label="Carregando vagas…" />
        ) : filtered.length === 0 ? (
          <ListEmpty>
            {jobs.length === 0
              ? "Nenhuma vaga criada ainda."
              : "Nenhuma vaga corresponde aos filtros."}
          </ListEmpty>
        ) : (
          filtered.map((j) => (
            <li key={j.id} className={rowClass}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_8rem_7rem_8rem]">
                <div className="min-w-0">
                  <Link
                    to="/jobs/$jobId"
                    params={{ jobId: j.id }}
                    className={rowPrimaryLinkClass + " line-clamp-2 break-words md:line-clamp-1"}
                    title={j.title}
                  >
                    {j.title}
                  </Link>
                  <div className="truncate text-[13px] text-muted-foreground">
                    {j.department ?? "Sem departamento"}
                    <span className="md:hidden">
                      {" · "}
                      {j.applicationCount.toLocaleString("pt-BR")}{" "}
                      {j.applicationCount === 1 ? "inscrição" : "inscrições"}
                    </span>
                  </div>
                  {(j.applicationCount > 0 || j.status === "open") && (
                    <div className="mt-2 md:hidden">
                      <BoardButton jobId={j.id} count={j.applicationCount} />
                    </div>
                  )}
                </div>
                <StatusPill status={j.status} />
                <span className="hidden text-sm tabular-nums text-muted-foreground md:block">
                  {j.applicationCount.toLocaleString("pt-BR")}
                </span>
                <span className="hidden justify-end md:flex">
                  {(j.applicationCount > 0 || j.status === "open") && (
                    <BoardButton jobId={j.id} count={j.applicationCount} />
                  )}
                </span>
              </div>
            </li>
          ))
        )}
      </ListRows>
    </div>
  );
}

/** Atalho para o quadro de inscrições da vaga (fica acima do link da linha). */
function BoardButton({ jobId, count }: { jobId: string; count: number }) {
  return (
    <Link
      to="/jobs/$jobId/applications"
      params={{ jobId }}
      className={
        rowSecondaryClass +
        " inline-flex items-center gap-1.5 rounded-md border border-input bg-card px-2.5 py-1 text-[13px] font-medium text-foreground shadow-xs transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]"
      }
      aria-label={`Abrir o quadro de inscrições (${count})`}
    >
      <Columns3 className="h-3.5 w-3.5 text-accent-foreground" aria-hidden />
      Quadro
      <span className="tabular-nums text-muted-foreground">{count.toLocaleString("pt-BR")}</span>
    </Link>
  );
}
