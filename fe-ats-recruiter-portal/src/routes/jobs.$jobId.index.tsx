import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { SectionProgress } from "@/components/ats/SectionProgress";
import { useJobQuery } from "@/lib/ats/job-hooks";
import {
  EMPLOYMENT_TYPE_LABELS,
  PAY_PERIOD_LABELS,
  SENIORITY_LABELS,
  WORK_MODE_LABELS,
  type Job,
} from "@/lib/ats/types";

export const Route = createFileRoute("/jobs/$jobId/")({
  component: JobOverview,
});

/** Nomes dos campos pendentes como o ATS os devolve → rótulo em português. */
function salary(job: Job): string | null {
  if (job.salaryMin == null && job.salaryMax == null) return null;
  const fmt = (n: number) =>
    job.currency
      ? n.toLocaleString("pt-BR", {
          style: "currency",
          currency: job.currency,
          maximumFractionDigits: 0,
        })
      : n.toLocaleString("pt-BR");
  const range =
    job.salaryMin != null && job.salaryMax != null
      ? `${fmt(job.salaryMin)} a ${fmt(job.salaryMax)}`
      : fmt((job.salaryMin ?? job.salaryMax)!);
  return job.payPeriod ? `${range} ${PAY_PERIOD_LABELS[job.payPeriod]}` : range;
}

/** Resumo da vaga: progresso, o que falta e os dados principais (sem repetir a lista de seções). */
function JobOverview() {
  const { jobId } = useParams({ from: "/jobs/$jobId/" });
  const { data: job } = useJobQuery(jobId);
  if (!job) return null;

  const facts: Array<[string, string | null | undefined]> = [
    ["Departamento", job.department],
    ["Vínculo", job.employmentType ? EMPLOYMENT_TYPE_LABELS[job.employmentType] : null],
    ["Senioridade", job.seniority ? SENIORITY_LABELS[job.seniority] : null],
    ["Vagas abertas", job.headcount != null ? String(job.headcount) : null],
    [
      "Modo de trabalho",
      job.workMode
        ? [WORK_MODE_LABELS[job.workMode], job.location].filter(Boolean).join(" · ")
        : job.location,
    ],
    ["Remuneração", salary(job)],
    ["Gestor(a) da contratação", job.hiringManagerName],
    ["Processo seletivo", job.stages.length > 0 ? job.stages.map((s) => s.name).join(" → ") : null],
    [
      "Rubrica de avaliação",
      job.criteria.length > 0
        ? `${job.criteria.length} ${job.criteria.length === 1 ? "critério" : "critérios"}`
        : null,
    ],
    [
      "Perguntas de triagem",
      job.screeningQuestions.length > 0 ? String(job.screeningQuestions.length) : null,
    ],
  ];

  return (
    <div className="space-y-6">
      <SectionProgress
        sections={job.jobSections}
        renderLink={(key, children) => (
          <Link
            to="/jobs/$jobId/$section"
            params={{ jobId: job.id, section: key }}
            className="group flex items-center justify-between gap-3 py-2.5 text-sm"
          >
            {children}
          </Link>
        )}
      />

      <section className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs">
        <h2 className="text-base font-semibold">Resumo da vaga</h2>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className={"break-words " + (value ? "" : "text-muted-foreground/70")}>
                {value || "Não preenchido"}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
