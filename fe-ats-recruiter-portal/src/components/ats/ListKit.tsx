import { AlertTriangle, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useSlidingIndicator } from "@/components/ats/useSlidingIndicator";

/** Peças comuns das listas (Vagas, Modelos, Inscrições, Pessoas). */

export function ListHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[22px] leading-tight">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Contêiner das linhas; `header` é a linha de títulos de coluna (só em telas largas). */
export function ListRows({ header, children }: { header?: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {header ? (
        <div className="hidden border-b border-border px-4 py-2.5 text-xs text-muted-foreground md:block">
          {header}
        </div>
      ) : null}
      <ul className="divide-y divide-border/70">{children}</ul>
    </div>
  );
}

export function ListEmpty({ children }: { children: ReactNode }) {
  return <li className="px-4 py-12 text-center text-sm text-muted-foreground">{children}</li>;
}

export function ListSkeleton({ rows = 3, label }: { rows?: number; label: string }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="px-4 py-3.5" aria-hidden={i > 0 || undefined}>
          {i === 0 ? <span className="sr-only">{label}</span> : null}
          <div className="h-3.5 w-48 max-w-full animate-pulse rounded bg-muted" />
          <div className="mt-2 h-3 w-28 animate-pulse rounded bg-muted" />
        </li>
      ))}
    </>
  );
}

export function ListError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <li className="flex items-start gap-3 px-4 py-4" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-medium">Não foi possível carregar {what}.</p>
        <p className="text-muted-foreground">O ATS não respondeu. Nada foi alterado.</p>
      </div>
      <button
        type="button"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-input px-2.5 py-1.5 text-[13px] font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97]"
        onClick={onRetry}
      >
        <RotateCw className="h-3.5 w-3.5" aria-hidden />
        Tentar de novo
      </button>
    </li>
  );
}

/** Controle segmentado (filtro de status), com a pílula ativa deslizando entre as opções. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (key: K) => void;
}) {
  const { containerRef, style } = useSlidingIndicator<HTMLDivElement>(value);
  return (
    <div
      ref={containerRef}
      className="relative flex w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1 sm:w-auto"
    >
      {style && (
        <span
          aria-hidden
          className="absolute left-0 top-0 rounded-md bg-card shadow-xs"
          style={style}
        />
      )}
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          data-active={value === o.key}
          className={cn(
            "relative flex-1 shrink-0 whitespace-nowrap rounded-md px-2 py-1.5 text-[13px] transition-colors duration-150 sm:flex-none sm:px-3",
            value === o.key
              ? "font-medium text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className="ml-1 tabular-nums text-muted-foreground">{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
