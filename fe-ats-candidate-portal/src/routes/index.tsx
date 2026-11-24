import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { useAts } from "@/lib/ats-store";
import { useMyApplicationsListQuery } from "@/lib/ats/application-hooks";
import type { CandidateApplicationListItem } from "@/lib/ats/application-types";
import { ApiError } from "@/lib/api/client";
import { formatProblem } from "@/lib/api/problem";
import { SEED_OPEN_JOB_ID } from "@/lib/demo-seed";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Minhas Applications — Candidate Portal" },
      {
        name: "description",
        content: "Veja suas Applications ativas e o status de triagem em cada Job.",
      },
      { property: "og:title", content: "Minhas Applications — Candidate Portal" },
      {
        property: "og:description",
        content: "Veja suas Applications ativas e o status de triagem em cada Job.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { session } = useAts();
  const navigate = useNavigate();
  const listQuery = useMyApplicationsListQuery(Boolean(session));

  useEffect(() => {
    if (!session) navigate({ to: "/entrar" });
  }, [session, navigate]);

  if (!session) return null;

  return (
    <AppShell>
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">Olá, {session.name.split(" ")[0]}.</p>
        <h1 className="font-display text-3xl sm:text-4xl text-foreground">Suas Applications</h1>
        <p className="text-sm text-muted-foreground max-w-lg">
          Aqui você vê apenas as candidaturas vinculadas ao seu e-mail. Para se candidatar a um novo
          Job, use o link enviado pela empresa.
        </p>
      </div>

      <div className="mt-8">
        {listQuery.isLoading ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 p-8 text-center">
            <p className="font-display text-lg">Carregando…</p>
            <p className="mt-1 text-sm text-muted-foreground">Buscando suas Applications.</p>
          </div>
        ) : listQuery.isError ? (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-8 text-center">
            <p className="font-display text-lg text-destructive">Não foi possível listar</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {listQuery.error instanceof ApiError
                ? formatProblem(listQuery.error.problem)
                : listQuery.error instanceof Error
                  ? listQuery.error.message
                  : "Erro inesperado."}
            </p>
          </div>
        ) : (listQuery.data?.length ?? 0) === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 p-8 text-center">
            <p className="font-display text-lg">Nenhuma Application ainda</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Assim que você se candidatar a um Job, ele aparece aqui.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {listQuery.data!.map((item) => (
              <li key={item.id}>
                <Link
                  to="/applications/$applicationId"
                  params={{ applicationId: item.id }}
                  className="block rounded-xl border border-border bg-card p-5 hover:border-accent/60 transition"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-display text-lg text-foreground truncate">
                        {item.jobTitle}
                      </p>
                    </div>
                    <StatusPill item={item} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-10 space-y-3">
        <h2 className="font-display text-xl">Candidatar-se a um Job</h2>
        <p className="text-sm text-muted-foreground max-w-lg">
          Em demo local (backend seedado), use o Job open sintético estável, ou qualquer deep link{" "}
          <code className="text-xs">/apply/&lt;job-uuid&gt;</code> de um Job open.
        </p>
        <Link
          to="/apply/$jobId"
          params={{ jobId: SEED_OPEN_JOB_ID }}
          className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Senior Backend Engineer (Platform) — candidatar-se
        </Link>
        <p className="text-xs text-muted-foreground font-mono">{SEED_OPEN_JOB_ID}</p>
      </div>
    </AppShell>
  );
}

function StatusPill({ item }: { item: CandidateApplicationListItem }) {
  const tone =
    item.status === "active" && !item.screeningKnockout
      ? "bg-success/15 text-success border-success/30"
      : "bg-muted text-muted-foreground border-border";
  return (
    <span
      className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${tone}`}
    >
      {item.statusLabel}
    </span>
  );
}
