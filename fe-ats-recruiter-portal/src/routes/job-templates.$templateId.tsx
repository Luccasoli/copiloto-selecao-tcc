import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronLeft, CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";

import { useTemplateQuery } from "@/lib/ats/template-hooks";
import { useTemplateCommands } from "@/lib/ats/template-commands";
import { getDemoActorId } from "@/lib/ats/demo-actor";
import { ensureTemplate } from "@/lib/ats/template-queries";
import { SECTION_LABELS, SECTION_ORDER } from "@/lib/ats/types";
import { completenessRatio } from "@/lib/ats/completeness";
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

export const Route = createFileRoute("/job-templates/$templateId")({
  loader: async ({ context: { queryClient }, params }) => {
    await ensureTemplate(queryClient, getDemoActorId(), params.templateId);
  },
  head: () => ({
    meta: [
      { title: "Modelo · ATS Portal do recrutador" },
      { name: "description", content: "Editor de modelo de vaga no Portal do recrutador." },
    ],
  }),
  component: TemplateWorkspace,
});

function TemplateWorkspace() {
  const { templateId } = useParams({ from: "/job-templates/$templateId" });
  const { data: template } = useTemplateQuery(templateId);
  const { createJobFromTemplate } = useTemplateCommands();
  const navigate = useNavigate();
  const [materializeOpen, setMaterializeOpen] = useState(false);
  const [jobTitle, setJobTitle] = useState("");

  if (!template) {
    return (
      <div className="paper-panel p-10 text-center">
        <h2 className="text-2xl">Modelo não encontrado</h2>
        <Link
          to="/job-templates"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Voltar
        </Link>
      </div>
    );
  }

  const ratio = completenessRatio(template.jobSections);

  function openMaterialize() {
    setJobTitle(template!.title ?? template!.name);
    setMaterializeOpen(true);
  }

  async function submitMaterialize() {
    const t = jobTitle.trim();
    if (!t) {
      toast.error("Informe um título para a vaga.");
      return;
    }
    const r = await createJobFromTemplate({ templateId: template!.id, title: t });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    setMaterializeOpen(false);
    toast.success("Vaga criada a partir do modelo.");
    navigate({ to: "/jobs/$jobId", params: { jobId: r.job.id } });
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/job-templates"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Modelos
        </Link>
        <div className="mt-1.5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-[22px] leading-tight">{template.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Modelo · {ratio.done}/{ratio.total} seções completas · editar não afeta vagas já
              criadas
            </p>
          </div>
          <Button size="sm" onClick={openMaterialize}>
            Criar vaga a partir deste modelo
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav
          className="-mx-5 overflow-x-auto px-5 lg:sticky lg:top-20 lg:mx-0 lg:h-max lg:overflow-visible lg:rounded-xl lg:border lg:border-border lg:bg-card lg:p-2 lg:shadow-xs"
          aria-label="Seções do modelo"
        >
          <ol className="flex gap-1.5 lg:flex-col lg:gap-0.5">
            <li className="shrink-0">
              <Link
                to="/job-templates/$templateId"
                params={{ templateId: template.id }}
                activeOptions={{ exact: true }}
                className="flex items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:border-0 lg:bg-transparent lg:px-2.5 lg:py-2"
                activeProps={{ className: "!bg-accent !text-accent-foreground font-medium" }}
              >
                Resumo
              </Link>
            </li>
            {SECTION_ORDER.map((key) => {
              const state = template.jobSections[key];
              const done = state.status === "complete";
              return (
                <li key={key} className="shrink-0">
                  <Link
                    to="/job-templates/$templateId/$section"
                    params={{ templateId: template.id, section: key }}
                    className="flex items-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:border-0 lg:bg-transparent lg:px-2.5 lg:py-2"
                    activeProps={{ className: "!bg-accent !text-accent-foreground font-medium" }}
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

      <Dialog open={materializeOpen} onOpenChange={setMaterializeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar vaga a partir do modelo</DialogTitle>
            <DialogDescription>
              A vaga nasce como rascunho. Gestor de contratação e data-alvo de contratação não são
              copiados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="job-title">Título da vaga</Label>
            <Input
              id="job-title"
              autoFocus
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitMaterialize();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMaterializeOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void submitMaterialize()}>Criar vaga</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
