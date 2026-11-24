import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAts } from "@/lib/ats-store";
import { useApplicationCommands } from "@/lib/ats/application-commands";
import { useApplyProjectionQuery, useMyApplicationsListQuery } from "@/lib/ats/application-hooks";
import { ApiError } from "@/lib/api/client";
import { formatProblem } from "@/lib/api/problem";

export const Route = createFileRoute("/apply/$jobId")({
  head: () => ({
    meta: [
      { title: "Candidatar-se — Candidate Portal" },
      {
        name: "description",
        content: "Envie seu Resume Snapshot e responda as Screening Questions.",
      },
      { property: "og:title", content: "Candidatar-se — Candidate Portal" },
      { property: "og:description", content: "Fluxo de candidatura a um Job aberto." },
    ],
  }),
  component: ApplyPage,
});

function ApplyPage() {
  const { jobId } = Route.useParams();
  const { session } = useAts();
  const navigate = useNavigate();
  const commands = useApplicationCommands();
  const projectionQuery = useApplyProjectionQuery(jobId);
  const listQuery = useMyApplicationsListQuery(Boolean(session));

  useEffect(() => {
    if (!session) {
      navigate({
        to: "/entrar",
        search: { redirectTo: `/apply/${jobId}` },
        replace: true,
      });
    }
  }, [session, navigate, jobId]);

  const [resume, setResume] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!session) return null;

  const existing = listQuery.data?.find((item) => item.jobId === jobId);

  if (listQuery.isLoading || projectionQuery.isLoading) {
    return (
      <AppShell>
        <EmptyState title="Carregando…" description="Buscando o Job e suas Applications." />
      </AppShell>
    );
  }

  if (existing) {
    return (
      <AppShell>
        <EmptyState
          title="Você já se candidatou"
          description="Sua Application para este Job já foi registrada."
          action={
            <Link
              to="/applications/$applicationId"
              params={{ applicationId: existing.id }}
              className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Ver Application
            </Link>
          }
        />
      </AppShell>
    );
  }

  if (projectionQuery.isError) {
    const err = projectionQuery.error;
    const problem = err instanceof ApiError ? err.problem : null;
    const code = problem?.code;
    if (code === "job_not_open") {
      return (
        <AppShell>
          <EmptyState
            title="Job indisponível"
            description="Este Job não está aberto para candidaturas."
            badge="Indisponível"
          />
        </AppShell>
      );
    }
    if (code === "job_not_found") {
      return (
        <AppShell>
          <EmptyState
            title="Job não encontrado"
            description="O link pode estar incorreto ou o Job foi removido."
          />
        </AppShell>
      );
    }
    return (
      <AppShell>
        <EmptyState
          title="Não foi possível carregar o Job"
          description={
            problem
              ? formatProblem(problem)
              : err instanceof Error
                ? err.message
                : "Erro inesperado."
          }
        />
      </AppShell>
    );
  }

  const job = projectionQuery.data;
  if (!job) {
    return (
      <AppShell>
        <EmptyState
          title="Job não encontrado"
          description="O link pode estar incorreto ou o Job foi removido."
        />
      </AppShell>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!commands || !job) return;
    setError(null);
    setSubmitting(true);
    const payload = job.screening.map((q) => ({
      questionId: q.id,
      value: answers[q.id] ?? "",
    }));
    const res = await commands.createApplication({
      jobId,
      resumeSnapshot: resume,
      answers: payload,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    navigate({
      to: "/applications/$applicationId",
      params: { applicationId: res.application.id },
    });
  }

  return (
    <AppShell>
      <div>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Voltar
        </Link>
        <div className="mt-3">
          <span className="inline-flex items-center rounded-full border border-success/30 bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
            Vaga aberta
          </span>
        </div>
        <h1 className="mt-3 font-display text-3xl sm:text-4xl">{job.title}</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-foreground/90 max-w-xl">
          Envie seu Resume Snapshot e responda as Screening Questions abaixo.
        </p>
      </div>

      <form onSubmit={submit} className="mt-10 space-y-8">
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="font-display text-xl">Resume Snapshot</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Um resumo curto da sua trajetória. Cole texto ou escreva aqui.
          </p>
          <textarea
            value={resume}
            onChange={(e) => setResume(e.target.value)}
            rows={7}
            placeholder="Ex.: 6 anos como engenheira backend, foco em sistemas distribuídos..."
            className="mt-3 block w-full rounded-md border border-input bg-background px-3 py-2.5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
          />
        </section>

        <section className="space-y-5">
          <h2 className="font-display text-xl">Screening Questions</h2>
          {job.screening.map((q) => (
            <div key={q.id} className="rounded-xl border border-border bg-card p-5">
              <p className="text-[15px] font-medium">
                <span className="text-muted-foreground mr-2">{q.position}.</span>
                {q.prompt}
              </p>
              {q.kind === "free_text" ? (
                <textarea
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  rows={4}
                  className="mt-3 block w-full rounded-md border border-input bg-background px-3 py-2.5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
                />
              ) : (
                <div className="mt-3 space-y-2">
                  {q.options.map((opt) => {
                    const checked = answers[q.id] === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 transition ${
                          checked
                            ? "border-accent bg-accent/10"
                            : "border-border bg-background hover:bg-muted"
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          value={opt.id}
                          checked={checked}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: opt.id }))}
                          className="h-4 w-4 accent-[color:var(--accent)]"
                        />
                        <span className="text-sm">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </section>

        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
          <Link
            to="/"
            className="text-center rounded-md border border-border bg-card px-4 py-2.5 text-sm hover:bg-muted"
          >
            Cancelar
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? "Enviando..." : "Enviar Application"}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

function EmptyState({
  title,
  description,
  action,
  badge,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  badge?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-8 text-center">
      {badge && (
        <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {badge}
        </span>
      )}
      <h1 className="mt-3 font-display text-2xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
      <div className="mt-6">
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          Voltar para minhas Applications
        </Link>
      </div>
    </div>
  );
}
