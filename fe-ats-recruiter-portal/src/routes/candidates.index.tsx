import { Plus, Search } from "lucide-react";
import { ListEmpty, ListError, ListHeader, ListRows, ListSkeleton } from "@/components/ats/ListKit";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCandidateCommands } from "@/lib/ats/candidate-commands";
import { useCandidatesQuery } from "@/lib/ats/candidate-hooks";
import type { CandidateCatalogItem } from "@/lib/ats/types";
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

export const Route = createFileRoute("/candidates/")({
  component: CandidatesIndex,
});

function CandidatesIndex() {
  const { candidates, isLoading, isError, listQuery } = useCandidatesQuery();
  const { createCandidate, updateCandidate } = useCandidateCommands();

  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<CandidateCatalogItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q),
    );
  }, [candidates, query]);

  return (
    <div className="space-y-6">
      <ListHeader
        title="Pessoas"
        description="Cadastro de candidatos. Editar aqui não altera inscrições nem currículos já enviados."
        actions={
          <Button className="gap-1.5" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            Novo candidato
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou e-mail"
            className="pl-8"
          />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {filtered.length} de {candidates.length}
        </span>
      </div>

      <ListRows
        header={
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_8rem_4rem] gap-4">
            <span>Nome</span>
            <span>E-mail</span>
            <span>Inscrições</span>
            <span />
          </div>
        }
      >
        {isError ? (
          <ListError what="as pessoas" onRetry={() => void listQuery.refetch()} />
        ) : isLoading ? (
          <ListSkeleton label="Carregando candidatos…" />
        ) : filtered.length === 0 ? (
          <ListEmpty>
            {candidates.length === 0
              ? "Nenhum candidato cadastrado ainda. Use “Novo candidato” para começar."
              : "Nenhum candidato corresponde à busca."}
          </ListEmpty>
        ) : (
          filtered.map((c) => {
            const appsCount = c.applicationCount;
            return (
              <li key={c.id} className="px-4 py-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_8rem_4rem]">
                  <div className="min-w-0">
                    <div
                      className="line-clamp-2 break-words font-medium md:line-clamp-1"
                      title={c.name}
                    >
                      {c.name}
                    </div>
                    <div
                      className="truncate text-[13px] text-muted-foreground md:hidden"
                      title={c.email}
                    >
                      {c.email} · {appsCount.toLocaleString("pt-BR")}{" "}
                      {appsCount === 1 ? "inscrição" : "inscrições"}
                    </div>
                  </div>
                  <span
                    className="hidden truncate text-sm text-muted-foreground md:block"
                    title={c.email}
                  >
                    {c.email}
                  </span>
                  <span className="hidden text-sm tabular-nums text-muted-foreground md:block">
                    {appsCount.toLocaleString("pt-BR")}{" "}
                    {appsCount === 1 ? "inscrição" : "inscrições"}
                  </span>
                  <span className="flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditing(c)}
                      aria-label={`Editar ${c.name}`}
                    >
                      Editar
                    </Button>
                  </span>
                </div>
              </li>
            );
          })
        )}
      </ListRows>

      <CandidateFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        mode="create"
        onSubmit={async ({ name, email }) => {
          const res = await createCandidate({ name, email });
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success("Candidato criado.");
          return true;
        }}
      />

      <CandidateFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        mode="edit"
        initial={editing ?? undefined}
        onSubmit={async ({ name, email }) => {
          if (!editing) return false;
          const res = await updateCandidate(editing.id, { name, email });
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success("Candidato atualizado.");
          return true;
        }}
      />
    </div>
  );
}

function CandidateFormDialog({
  open,
  onOpenChange,
  mode,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  initial?: CandidateCatalogItem;
  onSubmit: (values: { name: string; email: string }) => boolean | Promise<boolean>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");

  // Reset when opening
  const key = `${open ? "o" : "c"}-${initial?.id ?? "new"}`;
  useMemoReset(key, () => {
    setName(initial?.name ?? "");
    setEmail(initial?.email ?? "");
  });

  const submit = async () => {
    if (!name.trim() || !email.trim()) {
      toast.error("Nome e e-mail são obrigatórios.");
      return;
    }
    const ok = await onSubmit({ name, email });
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Novo candidato" : "Editar candidato"}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Cadastre um novo candidato. O e-mail é normalizado e deve ser único."
              : "Atualize nome e/ou e-mail. Inscrições e snapshots de currículo existentes não são alterados."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cand-name">Nome</Label>
            <Input
              id="cand-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cand-email">E-mail</Label>
            <Input
              id="cand-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit}>{mode === "create" ? "Criar" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Small helper: run a reset callback once per key change (mimics keyed remount without unmounting).
import { useEffect, useRef } from "react";
function useMemoReset(key: string, fn: () => void) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current !== key) {
      last.current = key;
      fn();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
