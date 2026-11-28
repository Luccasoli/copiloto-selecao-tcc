import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useTemplateQuery } from "@/lib/ats/template-hooks";
import { SECTION_LABELS, SECTION_ORDER, type SectionKey } from "@/lib/ats/types";
import { TemplateSectionEditor } from "@/components/ats/TemplateSectionEditor";

export const Route = createFileRoute("/job-templates/$templateId/$section")({
  component: TemplateSectionRoute,
});

function isSectionKey(v: string): v is SectionKey {
  return (SECTION_ORDER as string[]).includes(v);
}

function TemplateSectionRoute() {
  const { templateId, section } = useParams({
    from: "/job-templates/$templateId/$section",
  });
  const { data: template } = useTemplateQuery(templateId);
  if (!template) return null;

  if (!isSectionKey(section)) {
    return (
      <div className="paper-panel p-8 text-center">
        <h2 className="text-xl">Seção desconhecida</h2>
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

      <TemplateSectionEditor template={template} section={section} />

      <div className="flex items-center justify-between gap-4 text-sm">
        {prev ? (
          <Link
            to="/job-templates/$templateId/$section"
            params={{ templateId: template.id, section: prev }}
            className="text-muted-foreground hover:text-foreground"
          >
            ← {SECTION_LABELS[prev]}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            to="/job-templates/$templateId/$section"
            params={{ templateId: template.id, section: next }}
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
