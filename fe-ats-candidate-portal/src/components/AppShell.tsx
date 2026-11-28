import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useAts } from "@/lib/ats-store";

export function AppShell({ children }: { children: ReactNode }) {
  const { session, signOut } = useAts();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border/70 backdrop-blur-sm">
        <div className="mx-auto max-w-3xl px-5 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 group">
            <span
              aria-hidden
              className="inline-block h-2.5 w-2.5 rounded-full bg-accent group-hover:scale-125 transition"
            />
            <span className="font-display text-lg tracking-tight">Candidate Portal</span>
          </Link>
          {session ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden sm:inline text-muted-foreground truncate max-w-[180px]">
                {session.name}
              </span>
              <button
                onClick={() => {
                  void signOut().then(() => navigate({ to: "/entrar" }));
                }}
                className="rounded-md border border-border bg-card px-3 py-1.5 hover:bg-muted transition"
              >
                Sair
              </button>
            </div>
          ) : (
            <Link
              to="/entrar"
              className="rounded-md border border-border bg-card px-3 py-1.5 text-sm hover:bg-muted transition"
            >
              Entrar
            </Link>
          )}
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-3xl px-5 py-8 sm:py-12">{children}</div>
      </main>
      <footer className="border-t border-border/60">
        <div className="mx-auto max-w-3xl px-5 py-6 text-xs text-muted-foreground">
          Portal do candidato — sessão de acesso apenas.
        </div>
      </footer>
    </div>
  );
}
