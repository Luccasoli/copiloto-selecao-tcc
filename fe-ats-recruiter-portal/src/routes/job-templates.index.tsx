import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";

import { useTemplatesQuery } from "@/lib/ats/template-hooks";
import { useTemplateCommands } from "@/lib/ats/template-commands";
import { ApiError } from "@/lib/api/client";
import { formatProblem } from "@/lib/api/problem";
import { completenessRatio } from "@/lib/ats/completeness";
import { ListEmpty, ListError, ListHeader, ListRows, ListSkeleton } from "@/components/ats/ListKit";
import { rowClass, rowPrimaryLinkClass } from "@/components/ats/list-classes";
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

export const Route = createFileRoute("/job-templates/")({
  component: TemplatesIndex,
});

function TemplatesIndex() {
  const { createJobTemplate } = useTemplateCommands();
  const { templates, isLoading, isError, listQuery } = useTemplatesQuery();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => t.name.toLowerCase().includes(q));
  }, [templates, query]);

  async function submitCreate() {
    const n = name.trim();
    if (!n) {
      toast.error("Informe um nome de catálogo.");
      return;
    }
    try {
      const t = await createJobTemplate({ name: n });
      setOpen(false);
      setName("");
      toast.success("Modelo criado.");
      navigate({ to: "/job-templates/$templateId", params: { templateId: t.id } });
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? formatProblem(err.problem)
          : err instanceof Error
            ? err.message
            : "Erro ao criar modelo.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <ListHeader
        title="Modelos"
        description="Bases reutilizáveis para criar vagas. Editar um modelo não altera vagas já criadas a partir dele."
        actions={
          <Button className="gap-1.5" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Novo modelo
          </Button>
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar modelo</DialogTitle>
            <DialogDescription>
              Só o nome de catálogo é obrigatório. Você poderá pular livremente entre as 9 seções
              depois.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="tpl-name">Nome de catálogo</Label>
            <Input
              id="tpl-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Professor Efetivo (Humanidades)"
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

      <div className="flex items-center gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome…"
            className="pl-8"
          />
        </div>
      </div>

      <ListRows
        header={
          <div className="grid grid-cols-[minmax(0,1fr)_12rem_9rem] gap-4">
            <span>Modelo</span>
            <span>Departamento</span>
            <span>Seções</span>
          </div>
        }
      >
        {isError ? (
          <ListError what="os modelos" onRetry={() => void listQuery.refetch()} />
        ) : isLoading && templates.length === 0 ? (
          <ListSkeleton label="Carregando modelos…" />
        ) : filtered.length === 0 ? (
          <ListEmpty>
            {templates.length === 0
              ? "Nenhum modelo ainda. Crie o primeiro."
              : "Nenhum modelo corresponde à busca."}
          </ListEmpty>
        ) : (
          filtered.map((t) => {
            const ratio = completenessRatio(t.jobSections);
            return (
              <li key={t.id} className={rowClass}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_12rem_9rem]">
                  <div className="min-w-0">
                    <Link
                      to="/job-templates/$templateId"
                      params={{ templateId: t.id }}
                      className={rowPrimaryLinkClass + " line-clamp-2 break-words md:line-clamp-1"}
                      title={t.name}
                    >
                      {t.name}
                    </Link>
                    <div className="truncate text-[13px] text-muted-foreground md:hidden">
                      {t.department ?? "Sem departamento"}
                    </div>
                  </div>
                  <span className="hidden truncate text-sm text-muted-foreground md:block">
                    {t.department ?? "—"}
                  </span>
                  <span className="text-[13px] tabular-nums text-muted-foreground">
                    {ratio.done}/{ratio.total} seções
                  </span>
                </div>
              </li>
            );
          })
        )}
      </ListRows>
    </div>
  );
}
