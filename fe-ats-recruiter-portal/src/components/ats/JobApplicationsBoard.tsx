import { Link } from "@tanstack/react-router";
import { ChevronRight, MessageSquare } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApplicationStatusDot } from "@/components/ats/ApplicationStatusPill";
import { groupApplicationsByStage } from "@/lib/ats/group-applications-by-stage";
import type { ApplicationCatalogItem, Stage } from "@/lib/ats/types";
import { cn } from "@/lib/utils";

export function JobApplicationsBoard({
  stages,
  applications,
  emptyJobMessage,
  selectedApplicationId = null,
  onSelectForChat,
}: {
  stages: Stage[];
  applications: ApplicationCatalogItem[];
  emptyJobMessage?: string;
  selectedApplicationId?: string | null;
  onSelectForChat?: (applicationId: string) => void;
}) {
  const columns = groupApplicationsByStage(stages, applications);
  const jobEmpty = applications.length === 0;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hiddenRight, setHiddenRight] = useState(0);

  // Com muitas etapas o quadro rola para o lado; contamos as colunas fora da vista para avisar.
  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const viewRight = el.scrollLeft + el.clientWidth + 4;
    const hidden = Array.from(el.children).filter(
      (child) => (child as HTMLElement).offsetLeft + (child as HTMLElement).offsetWidth > viewRight,
    ).length;
    setHiddenRight(hidden);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [measure, columns.length]);

  return (
    <div className="space-y-3" data-testid="job-applications-board">
      {jobEmpty && emptyJobMessage ? (
        <p className="text-sm text-muted-foreground">{emptyJobMessage}</p>
      ) : null}

      <div className="relative">
        <div
          ref={scrollerRef}
          className="grid gap-4 lg:auto-cols-[minmax(12rem,1fr)] lg:grid-flow-col lg:overflow-x-auto lg:scroll-smooth lg:pb-2"
        >
          {columns.map((column) => (
            <section
              key={column.stage.id}
              className="flex min-w-0 flex-col"
              data-testid={`kanban-column-${column.stage.id}`}
            >
              <header className="mb-2 flex items-end gap-2 px-1 lg:min-h-[2.5rem]">
                <h3
                  className="line-clamp-2 text-[13px] font-semibold leading-5 tracking-normal"
                  title={column.stage.name}
                >
                  {column.stage.name}
                </h3>
                <span className="shrink-0 text-[13px] leading-5 tabular-nums text-muted-foreground">
                  {column.applications.length}
                </span>
              </header>

              <ul
                className={cn(
                  "overflow-hidden rounded-lg",
                  column.applications.length === 0
                    ? "border border-dashed border-border"
                    : "border border-border bg-card shadow-xs",
                )}
              >
                {column.applications.length === 0 ? (
                  <li className="px-3.5 py-2.5 text-[13px] text-muted-foreground">
                    Nenhuma inscrição nesta etapa.
                  </li>
                ) : (
                  column.applications.map((application) => {
                    const selected = selectedApplicationId === application.id;
                    return (
                      <li
                        key={application.id}
                        className={cn(
                          "group relative border-b border-border/70 px-3.5 py-3 last:border-0",
                          selected &&
                            "bg-accent before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-primary",
                        )}
                        data-testid={`kanban-card-${application.id}`}
                        data-selected={selected || undefined}
                      >
                        <Link
                          to="/applications/$applicationId"
                          params={{ applicationId: application.id }}
                          className="block truncate rounded-sm text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                          title={application.candidateName || undefined}
                        >
                          {application.candidateName || "—"}
                        </Link>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <ApplicationStatusDot status={application.status} />
                          {onSelectForChat ? (
                            <button
                              type="button"
                              className={cn(
                                "-my-1 -mr-1.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-accent-foreground transition-[opacity,background-color,transform] duration-150 hover:bg-accent focus-visible:opacity-100 active:scale-[0.97]",
                                !selected &&
                                  "lg:pointer-fine:opacity-0 lg:pointer-fine:group-hover:opacity-100",
                              )}
                              aria-label={`Conversar sobre ${application.candidateName || "esta inscrição"} no copiloto`}
                              aria-pressed={selected}
                              onClick={() => onSelectForChat(application.id)}
                            >
                              <MessageSquare className="h-3.5 w-3.5" aria-hidden />
                              Conversar
                            </button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })
                )}
              </ul>
            </section>
          ))}
        </div>
        {hiddenRight > 0 && (
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-24 items-start justify-end bg-gradient-to-l from-background via-background/80 to-transparent pt-14 lg:flex">
            <button
              type="button"
              className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium shadow-sm transition-transform duration-150 active:scale-[0.97]"
              onClick={() =>
                scrollerRef.current?.scrollBy({ left: scrollerRef.current.clientWidth * 0.8 })
              }
            >
              +{hiddenRight} {hiddenRight === 1 ? "etapa" : "etapas"}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
