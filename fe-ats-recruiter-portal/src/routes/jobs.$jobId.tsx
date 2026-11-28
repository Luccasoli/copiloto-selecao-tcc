import {
  createFileRoute,
  Link,
  Outlet,
  useMatch,
  useParams,
  useNavigate,
} from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, CheckCircle2, Circle } from "lucide-react";

import { useApplicationsQuery } from "@/lib/ats/application-hooks";
import { useJobQuery } from "@/lib/ats/job-hooks";
import { useJobCommands } from "@/lib/ats/job-commands";
import { useTemplateCommands } from "@/lib/ats/template-commands";
import { getDemoActorId } from "@/lib/ats/demo-actor";
import { ensureJob } from "@/lib/ats/job-queries";
import { SECTION_LABELS, SECTION_ORDER } from "@/lib/ats/types";
import { completenessRatio, incompleteSections } from "@/lib/ats/completeness";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusPill } from "@/components/ats/StatusPill";

export const Route = createFileRoute("/jobs/$jobId")({
  loader: async ({ context: { queryClient }, params }) => {
    await ensureJob(queryClient, getDemoActorId(), params.jobId);
  },
  head: ({ params }) => ({
    meta: [
      { title: `Vaga · ATS Portal do recrutador` },
      { name: "description", content: `Detalhe da vaga ${params.jobId} no Portal do recrutador.` },
    ],
  }),
  component: JobDetailLayout,
});

export function JobDetailLayout() {
  const { jobId } = useParams({ from: "/jobs/$jobId" });
  const applicationsPageMatch = useMatch({
    from: "/jobs/$jobId/applications",
    shouldThrow: false,
  });
  const isApplicationsPage = Boolean(applicationsPageMatch);
  const { createJobTemplateFromJob, duplicateJob } = useTemplateCommands();
  const { openJob, closeJob, reopenJob } = useJobCommands();
  const { data: job } = useJobQuery(jobId);
  const { applications: jobApplications } = useApplicationsQuery({ jobId });
  const navigate = useNavigate();
  const appsCount = jobApplications.length;
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [dupOpen, setDupOpen] = useState(false);
  const [dupTitle, setDupTitle] = useState("");

  if (!job) {
    return (
      <div className="paper-panel p-10 text-center">
        <h2 className="text-2xl">Vaga não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Ela pode ter sido removida ou o link está incorreto.
        </p>
        <Link
          to="/jobs"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Voltar para vagas
        </Link>
      </div>
    );
  }

  const ratio = completenessRatio(job.jobSections);
  const missing = incompleteSections(job.jobSections);
  const canOpen = missing.length === 0;

  async function handleOpen() {
    const result = await openJob(job!.id);
    if (result.ok) toast.success("Vaga aberta.");
    else toast.error(result.error ?? "Não foi possível abrir a vaga.");
  }
  async function handleClose() {
    const result = await closeJob(job!.id);
    if (result.ok) toast.success("Vaga fechada.");
    else toast.error(result.error ?? "Não foi possível fechar a vaga.");
  }
  async function handleReopen() {
    const result = await reopenJob(job!.id);
    if (result.ok) toast.success("Vaga reaberta.");
    else toast.error(result.error ?? "Não foi possível reabrir a vaga.");
  }
  function openSaveAsTpl() {
    setTplName(job!.title);
    setTplOpen(true);
  }
  async function submitSaveAsTpl() {
    const n = tplName.trim();
    if (!n) {
      toast.error("Informe um nome de catálogo.");
      return;
    }
    const r = await createJobTemplateFromJob({ jobId: job!.id, name: n });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    setTplOpen(false);
    toast.success("Modelo criado a partir da vaga.");
    navigate({ to: "/job-templates/$templateId", params: { templateId: r.template.id } });
  }

  function openDuplicate() {
    setDupTitle(`${job!.title} (cópia)`);
    setDupOpen(true);
  }

  async function submitDuplicate() {
    const t = dupTitle.trim();
    if (!t) {
      toast.error("Informe um título para a vaga.");
      return;
    }
    const r = await duplicateJob({ jobId: job!.id, title: t });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    setDupOpen(false);
    toast.success("Vaga duplicada.");
    navigate({ to: "/jobs/$jobId", params: { jobId: r.job.id } });
  }

  return (
    <div className={isApplicationsPage ? "flex min-h-0 flex-1 flex-col gap-4" : "space-y-6"}>
      {isApplicationsPage ? (
        <>
          <div data-testid="job-applications-chrome">
            <Link
              to="/jobs"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Vagas
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-[22px] leading-tight">{job.title}</h1>
              <StatusPill status={job.status} />
            </div>
          </div>
          <Outlet />
        </>
      ) : (
        <>
          <div>
            <Link
              to="/jobs"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Vagas
            </Link>
            <div className="mt-1.5 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h1 className="break-words text-[22px] leading-tight">{job.title}</h1>
                  <StatusPill status={job.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {ratio.done}/{ratio.total} seções completas
                  {missing.length > 0 && (
                    <>
                      {" · "}
                      <span className="text-warning">
                        {missing.length} pendente{missing.length > 1 ? "s" : ""}
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" onClick={openDuplicate}>
                  Duplicar vaga
                </Button>
                <Button variant="ghost" size="sm" onClick={openSaveAsTpl}>
                  Salvar como modelo
                </Button>
                {job.status === "open" && (
                  <Button variant="outline" size="sm" onClick={handleClose}>
                    Fechar vaga
                  </Button>
                )}
                {job.status === "draft" && (
                  <Button
                    size="sm"
                    onClick={handleOpen}
                    disabled={!canOpen}
                    title={!canOpen ? "Complete as seções obrigatórias" : undefined}
                  >
                    Abrir vaga
                  </Button>
                )}
                {job.status === "open" && (
                  <Link
                    to="/jobs/$jobId/applications"
                    params={{ jobId: job.id }}
                    className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97]"
                  >
                    Inscrições{appsCount > 0 ? ` (${appsCount})` : ""}
                  </Link>
                )}
                {job.status === "closed" && (
                  <Button size="sm" onClick={handleReopen}>
                    Reabrir vaga
                  </Button>
                )}
              </div>
            </div>

            {job.status === "draft" && !canOpen && (
              <div className="mt-4 rounded-lg border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm">
                Para abrir a vaga, complete{" "}
                {missing.length === 1
                  ? "a seção pendente"
                  : `as ${missing.length} seções pendentes`}
                {missing.length <= 2
                  ? `: ${missing.map((k) => SECTION_LABELS[k]).join(" e ")}.`
                  : " (veja o Resumo)."}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <nav
              className="-mx-5 overflow-x-auto px-5 lg:sticky lg:top-20 lg:mx-0 lg:h-max lg:overflow-visible lg:rounded-xl lg:border lg:border-border lg:bg-card lg:p-2 lg:px-2 lg:shadow-xs"
              data-testid="job-section-nav"
              aria-label="Seções da vaga"
            >
              <ol className="flex gap-1.5 lg:flex-col lg:gap-0.5">
                <li className="shrink-0">
                  <Link
                    to="/jobs/$jobId"
                    params={{ jobId: job.id }}
                    activeOptions={{ exact: true }}
                    className="flex items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:border-0 lg:bg-transparent lg:px-2.5 lg:py-2"
                    activeProps={{ className: "!bg-accent !text-accent-foreground font-medium" }}
                  >
                    Resumo
                  </Link>
                </li>
                {SECTION_ORDER.map((key) => {
                  const state = job.jobSections[key];
                  const done = state.status === "complete";
                  return (
                    <li key={key} className="shrink-0">
                      <Link
                        to="/jobs/$jobId/$section"
                        params={{ jobId: job.id, section: key }}
                        className="flex items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:border-0 lg:bg-transparent lg:px-2.5 lg:py-2"
                        activeProps={{
                          className: "!bg-accent !text-accent-foreground font-medium",
                        }}
                      >
                        {done ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-success"
                            aria-label="Completa"
                          />
                        ) : (
                          <Circle
                            className="h-4 w-4 shrink-0 text-muted-foreground/60"
                            aria-label="Pendente"
                          />
                        )}
                        <span className="lg:truncate">{SECTION_LABELS[key]}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="min-w-0">
              <Outlet />
            </div>
          </div>
        </>
      )}

      <Dialog open={tplOpen} onOpenChange={setTplOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Salvar como modelo</DialogTitle>
            <DialogDescription>
              Cria um modelo a partir desta vaga. Ids de perguntas de triagem, etapas e critérios
              são recriados. Título, gestor de contratação e data-alvo de contratação não são
              copiados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="tpl-name">Nome de catálogo</Label>
            <Input
              id="tpl-name"
              autoFocus
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitSaveAsTpl();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTplOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void submitSaveAsTpl()}>Criar modelo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dupOpen} onOpenChange={setDupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Duplicar vaga</DialogTitle>
            <DialogDescription>
              Cria um novo rascunho copiando as seções. Inscrições e histórico não são copiados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="dup-title">Título da nova vaga</Label>
            <Input
              id="dup-title"
              autoFocus
              value={dupTitle}
              onChange={(e) => setDupTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitDuplicate();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDupOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void submitDuplicate()}>Duplicar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
