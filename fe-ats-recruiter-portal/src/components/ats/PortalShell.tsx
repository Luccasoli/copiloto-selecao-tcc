import { Link, Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { ChevronDown, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/ats/BrandMark";
import { useSlidingIndicator } from "@/components/ats/useSlidingIndicator";
import { ACTORS } from "@/lib/ats/actors";
import { personInitials } from "@/lib/ats/person-name";
import { useResearchMode } from "@/lib/ats/research-mode";
import { useAts } from "@/lib/ats/use-ats";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";

type Area = {
  label: string;
  /** Rotas que pertencem à área (prefixos). */
  match: string[];
  tabs: { label: string; to: "/jobs" | "/job-templates" | "/applications" | "/candidates" }[];
};

/**
 * Arquitetura de informação: duas áreas. "Vagas" reúne vagas e modelos; "Candidatos" reúne
 * inscrições e o cadastro de pessoas.
 */
const AREAS: Area[] = [
  {
    label: "Vagas",
    match: ["/jobs", "/job-templates"],
    tabs: [
      { label: "Vagas", to: "/jobs" },
      { label: "Modelos", to: "/job-templates" },
    ],
  },
  {
    label: "Candidatos",
    match: ["/applications", "/candidates"],
    tabs: [
      { label: "Inscrições", to: "/applications" },
      { label: "Pessoas", to: "/candidates" },
    ],
  },
];

const LIST_ROUTES = new Set(["/jobs", "/job-templates", "/applications", "/candidates"]);

export function PortalShell() {
  const { actor, setActor } = useAts();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "") || "/";
  const [researchMode, setResearchMode] = useResearchMode();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  const activeArea = AREAS.find((a) =>
    a.match.some((m) => pathname === m || pathname.startsWith(`${m}/`)),
  );
  const showTabs = activeArea !== undefined && LIST_ROUTES.has(pathname);
  const navigating = useRouterState({ select: (s) => s.status === "pending" });
  const isWorkspace = /^\/jobs\/[^/]+\/applications$/.test(pathname);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        {navigating && (
          <div
            className="absolute inset-x-0 top-0 h-0.5 overflow-hidden"
            role="progressbar"
            aria-label="Carregando"
          >
            <div className="nav-progress h-full w-2/5 rounded-full bg-primary" />
          </div>
        )}
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
          <button
            type="button"
            className="-ml-1 rounded-md p-1 md:hidden"
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link
            to="/jobs"
            className="flex items-center gap-2 rounded-md"
            aria-label="ATS, portal do recrutador"
          >
            <BrandMark />
            <span className="leading-none">
              <span className="block text-[15px] font-bold tracking-tight">ATS</span>
              <span className="hidden text-[11px] text-muted-foreground sm:block">Recrutador</span>
            </span>
          </Link>

          <MainNav activeArea={activeArea} />

          <DropdownMenu>
            <DropdownMenuTrigger
              className="ml-auto inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-[13px] outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Recrutador: ${actor.name}`}
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background">
                {personInitials(actor.name)}
              </span>
              <span className="hidden sm:inline">{actor.name}</span>
              {researchMode && (
                <span className="rounded bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-background">
                  pesquisa
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Recrutador da demonstração
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={actor.id}
                onValueChange={(id) => {
                  setActor(id);
                  void router.invalidate();
                }}
              >
                {ACTORS.map((a) => (
                  <DropdownMenuRadioItem key={a.id} value={a.id}>
                    {a.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <label className="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-2 text-sm hover:bg-muted">
                <span className="flex-1">
                  <span className="block font-medium">Modo pesquisa (TCC)</span>
                  <span className="block text-xs text-muted-foreground">
                    Mostra tokens, tempos e versões nos cartões do copiloto.
                  </span>
                </span>
                <Switch
                  checked={researchMode}
                  onCheckedChange={setResearchMode}
                  aria-label="Modo pesquisa (TCC)"
                />
              </label>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {menuOpen && (
          <nav
            className="border-t border-border bg-surface px-5 pb-5 pt-2 md:hidden"
            aria-label="Principal"
          >
            {AREAS.map((a) => (
              <div key={a.label} className="mt-3">
                <div className="text-[15px] font-semibold">{a.label}</div>
                <div className="mt-1 grid gap-0.5">
                  {a.tabs.map((t) => (
                    <Link
                      key={t.to}
                      to={t.to}
                      className={cn(
                        "rounded-md px-3 py-2 text-[15px] text-muted-foreground hover:bg-muted",
                        pathname === t.to && "bg-muted font-medium text-foreground",
                      )}
                    >
                      {t.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        )}

        {showTabs && !menuOpen && <AreaTabs area={activeArea} pathname={pathname} />}
      </header>

      <main
        className={cn(
          "mx-auto max-w-6xl px-5",
          // Tela da vaga: em telas largas ocupa exatamente a janela; quadro e chat rolam por dentro.
          isWorkspace ? "flex flex-col pb-5 pt-6 xl:h-[calc(100dvh-3.5rem)]" : "py-8",
        )}
      >
        {/* Fade curto só ao trocar de lista/aba (não em cada navegação dentro de uma tela). */}
        <div
          key={showTabs ? pathname : "detail"}
          className={cn(
            "duration-150 animate-in fade-in",
            isWorkspace && "flex min-h-0 flex-1 flex-col",
          )}
        >
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function MainNav({ activeArea }: { activeArea: Area | undefined }) {
  const { containerRef, style } = useSlidingIndicator<HTMLElement>(activeArea?.label);
  return (
    <nav ref={containerRef} className="relative hidden gap-1 md:flex" aria-label="Principal">
      {style && (
        <span aria-hidden className="absolute left-0 top-0 rounded-md bg-muted" style={style} />
      )}
      {AREAS.map((a) => (
        <Link
          key={a.label}
          to={a.tabs[0].to}
          data-active={a === activeArea}
          className={cn(
            "relative rounded-md px-3 py-1.5 text-sm transition-colors duration-150",
            a === activeArea
              ? "font-medium text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          aria-current={a === activeArea ? "page" : undefined}
        >
          {a.label}
        </Link>
      ))}
    </nav>
  );
}

function AreaTabs({ area, pathname }: { area: Area; pathname: string }) {
  const { containerRef, underlineStyle } = useSlidingIndicator<HTMLElement>(pathname);
  return (
    <div className="border-t border-border bg-surface">
      <nav
        ref={containerRef}
        className="relative mx-auto flex max-w-6xl gap-5 px-5"
        aria-label={area.label}
      >
        {underlineStyle && (
          <span
            aria-hidden
            className="absolute left-0 top-0 rounded-full bg-primary"
            style={underlineStyle}
          />
        )}
        {area.tabs.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            data-active={pathname === t.to}
            className={cn(
              "py-2.5 text-sm transition-colors duration-150",
              pathname === t.to
                ? "font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            aria-current={pathname === t.to ? "page" : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
