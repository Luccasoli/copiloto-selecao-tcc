import { createFileRoute, Link, useParams } from "@tanstack/react-router";

import { SectionProgress } from "@/components/ats/SectionProgress";
import { useTemplateQuery } from "@/lib/ats/template-hooks";

export const Route = createFileRoute("/job-templates/$templateId/")({
  component: TemplateOverview,
});

/** Resumo do modelo: o que falta preencher (incompleto é permitido em modelo). */
function TemplateOverview() {
  const { templateId } = useParams({ from: "/job-templates/$templateId/" });
  const { data: template } = useTemplateQuery(templateId);
  if (!template) return null;

  return (
    <div className="space-y-4">
      <SectionProgress
        sections={template.jobSections}
        renderLink={(key, children) => (
          <Link
            to="/job-templates/$templateId/$section"
            params={{ templateId: template.id, section: key }}
            className="group flex items-center justify-between gap-3 py-2.5 text-sm"
          >
            {children}
          </Link>
        )}
      />
      <p className="text-xs text-muted-foreground">
        Modelos podem ficar incompletos. Uma vaga criada a partir dele começa como rascunho e copia
        as seções preenchidas.
      </p>
    </div>
  );
}
