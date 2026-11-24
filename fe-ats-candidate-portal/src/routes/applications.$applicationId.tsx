import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { useAts } from "@/lib/ats-store";
import { useMyApplicationQuery } from "@/lib/ats/application-hooks";
import type { CandidateApplication } from "@/lib/ats/application-types";
import { ApiError } from "@/lib/api/client";
import { formatProblem } from "@/lib/api/problem";

export const Route = createFileRoute("/applications/$applicationId")({
  head: () => ({
    meta: [
      { title: "Detalhe da Application — Candidate Portal" },
      {
        name: "description",
        content:
          "Detalhe da sua Application: Resume Snapshot, respostas de Screening Questions e status.",
      },
      { property: "og:title", content: "Detalhe da Application — Candidate Portal" },
      {
        property: "og:description",
        content: "Detalhe da sua Application com respostas e status.",
      },
    ],
  }),
  component: DetailPage,
});

function DetailPage() {
  const { applicationId } = Route.useParams();
  const { session } = useAts();
  const navigate = useNavigate();
  const query = useMyApplicationQuery(applicationId);

  useEffect(() => {
    if (!session) {
      navigate({
        to: "/entrar",
        search: { redirectTo: `/applications/${applicationId}` },
        replace: true,
      });
    }
  }, [session, navigate, applicationId]);

  if (!session) return null;

  if (query.isLoading) {
    return (
      <AppShell>
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <h1 className="font-display text-2xl">Carregando…</h1>
          <p className="mt-2 text-sm text-muted-foreground">Buscando sua Application.</p>
        </div>
      </AppShell>
    );
  }

  if (query.isError || !query.data) {
    const err = query.error;
    const problem = err instanceof ApiError ? err.problem : null;
    return (
      <AppShell>
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <h1 className="font-display text-2xl">Application não encontrada</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {problem
              ? formatProblem(problem)
              : "Essa candidatura não existe ou não pertence à sua sessão."}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Voltar
          </Link>
        </div>
      </AppShell>
    );
  }

  const application = query.data;

  return (
    <AppShell>
      <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
        ← Minhas Applications
      </Link>

      <div className="mt-4">
        <h1 className="font-display text-3xl sm:text-4xl">{application.jobTitle}</h1>
        <div className="mt-4">
          <StatusChip application={application} />
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="font-display text-xl">Resume Snapshot</h2>
        <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/90">
          {application.resumeSnapshot}
        </p>
      </section>

      <section className="mt-6 space-y-4">
        <h2 className="font-display text-xl">Screening Answers</h2>
        {application.answers.map((answer) => (
          <div key={answer.questionId} className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">{answer.prompt}</p>
            <p className="mt-3 whitespace-pre-wrap text-[15px] text-foreground/90">
              {answer.value}
            </p>
          </div>
        ))}
      </section>
    </AppShell>
  );
}

function StatusChip({ application }: { application: CandidateApplication }) {
  const tone =
    application.status === "active" && !application.screeningKnockout
      ? "bg-success/15 text-success border-success/30"
      : "bg-muted text-muted-foreground border-border";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${tone}`}
    >
      {application.statusLabel}
    </span>
  );
}
