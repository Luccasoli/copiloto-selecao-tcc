import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useJobQuery } from "@/lib/ats/job-hooks";
import { SECTION_LABELS, SECTION_ORDER, type SectionKey } from "@/lib/ats/types";
import { SectionEditor } from "@/components/ats/SectionEditor";

export const Route = createFileRoute("/jobs/$jobId/$section")({
  component: SectionRoute,
});

function isSectionKey(v: string): v is SectionKey {
  return (SECTION_ORDER as string[]).includes(v);
}

function SectionRoute() {
  const { jobId, section } = useParams({ from: "/jobs/$jobId/$section" });
  const { data: job } = useJobQuery(jobId);
  if (!job) return null;

  if (!isSectionKey(section)) {
    return (
      <div className="paper-panel p-8 text-center">
        <h2 className="text-xl">Seção desconhecida</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Escolha uma Job Section válida no menu à esquerda.
        </p>
      </div>
    );
  }

  const idx = SECTION_ORDER.indexOf(section);
  const prev = idx > 0 ? SECTION_ORDER[idx - 1] : null;
  const next = idx < SECTION_ORDER.length - 1 ? SECTION_ORDER[idx + 1] : null;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs text-muted-foreground">
          Seção {idx + 1} de {SECTION_ORDER.length}
        </div>
        <h2 className="mt-0.5 text-lg">{SECTION_LABELS[section]}</h2>
      </div>

      <SectionEditor job={job} section={section} />

      <div className="flex items-center justify-between gap-4 text-sm">
        {prev ? (
          <Link
            to="/jobs/$jobId/$section"
            params={{ jobId: job.id, section: prev }}
            className="text-muted-foreground hover:text-foreground"
          >
            ← {SECTION_LABELS[prev]}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            to="/jobs/$jobId/$section"
            params={{ jobId: job.id, section: next }}
            className="text-muted-foreground hover:text-foreground"
          >
            {SECTION_LABELS[next]} →
          </Link>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
