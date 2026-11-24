import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { SECTION_LABELS, SECTION_ORDER, type SectionKey, type SectionState } from "@/lib/ats/types";

const FIELD_LABELS: Record<string, string> = {
  title: "título",
  department: "departamento",
  employmentType: "tipo de vínculo",
  seniority: "senioridade",
  headcount: "vagas abertas",
  description: "descrição",
  responsibilities: "responsabilidades",
  requirements: "requisitos",
  niceToHaves: "diferenciais",
  workMode: "modo de trabalho",
  location: "local",
  timezone: "fuso horário",
  currency: "moeda",
  salaryMin: "salário mínimo",
  salaryMax: "salário máximo",
  payPeriod: "período de pagamento",
  benefitsSummary: "benefícios",
  businessJustification: "justificativa",
  targetHireDate: "data-alvo",
  costCenter: "centro de custo",
  hiringManagerName: "gestor(a)",
  screeningQuestions: "perguntas de triagem",
  stages: "etapas",
  criteria: "critérios",
};

/** Progresso das 9 seções e o que falta em cada uma (vaga ou modelo). */
export function SectionProgress({
  sections,
  renderLink,
}: {
  sections: Record<SectionKey, SectionState>;
  renderLink: (key: SectionKey, children: ReactNode) => ReactNode;
}) {
  const pending = SECTION_ORDER.filter((key) => sections[key].status !== "complete");
  const done = SECTION_ORDER.length - pending.length;
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">Preenchimento</h2>
        <span className="text-sm tabular-nums text-muted-foreground">
          {done} de {SECTION_ORDER.length} seções
        </span>
      </div>
      <div className="flex gap-1" aria-hidden>
        {SECTION_ORDER.map((key, i) => (
          <span
            key={key}
            className={"h-1.5 flex-1 rounded-full " + (i < done ? "bg-success" : "bg-muted")}
          />
        ))}
      </div>
      {pending.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todas as seções estão completas.</p>
      ) : (
        <ul className="divide-y divide-border/70">
          {pending.map((key) => {
            const missing = sections[key].missingFields;
            return (
              <li key={key}>
                {renderLink(
                  key,
                  <>
                    <span className="min-w-0">
                      <span className="font-medium">{SECTION_LABELS[key]}</span>
                      {missing.length > 0 && (
                        <span className="block truncate text-[13px] text-muted-foreground">
                          Falta: {missing.map((f) => FIELD_LABELS[f] ?? f).join(", ")}
                        </span>
                      )}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </>,
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
