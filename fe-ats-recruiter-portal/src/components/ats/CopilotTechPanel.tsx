/**
 * Modo pesquisa (TCC): dados técnicos de um cartão do copiloto (tokens, tempos, versões,
 * mensagens cruas). Só aparece com o modo pesquisa ligado; no uso normal fica escondido.
 */
export function CopilotTechPanel({
  rows,
  messages = [],
  testId,
}: {
  rows: Array<[label: string, value: string]>;
  messages?: string[];
  testId?: string;
}) {
  return (
    <div
      className="border-t border-dashed border-border bg-foreground px-4 py-3 font-mono text-[11px] leading-relaxed text-background/80"
      data-testid={testId}
    >
      <div className="mb-1.5 font-sans text-[11px] font-medium uppercase tracking-wider text-background/50">
        Dados técnicos · modo pesquisa
      </div>
      <dl className="grid grid-cols-1 gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-background/50">{label}</dt>
            <dd className="break-words text-background">{value}</dd>
          </div>
        ))}
      </dl>
      {messages.length > 0 && (
        <>
          <div className="mt-2 text-background/50">mensagens do copiloto</div>
          <ul className="text-background">
            {messages.map((m) => (
              <li key={m}>› {m}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
