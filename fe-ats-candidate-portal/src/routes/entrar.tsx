import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { useAts } from "@/lib/ats-store";

const searchSchema = z.object({
  redirectTo: z.string().optional(),
});

export const Route = createFileRoute("/entrar")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Entrar — Candidate Portal" },
      { name: "description", content: "Acesse o portal do candidato com seu e-mail e código OTP." },
      { property: "og:title", content: "Entrar — Candidate Portal" },
      { property: "og:description", content: "Acesse com seu e-mail e código OTP." },
    ],
  }),
  component: EntrarPage,
});

function EntrarPage() {
  const { redirectTo } = Route.useSearch();
  const { requestOtp } = useAts();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Informe um e-mail válido.");
      return;
    }
    setPending(true);
    try {
      const result = await requestOtp(clean);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDemoCode(result.code);
      setSentEmail(clean);
    } finally {
      setPending(false);
    }
  }

  function goToVerify() {
    if (!sentEmail) return;
    navigate({
      to: "/verificar",
      search: { email: sentEmail, redirectTo: redirectTo ?? undefined },
    });
  }

  return (
    <AppShell>
      <div className="max-w-md">
        <p className="text-sm text-muted-foreground">Acesso do candidato</p>
        <h1 className="mt-1 font-display text-3xl text-foreground">Entrar no portal</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enviaremos um código de acesso para o seu e-mail. Sem senha.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <label className="block">
            <span className="text-sm font-medium">E-mail</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              disabled={pending}
              className="mt-1.5 block w-full rounded-md border border-input bg-card px-3 py-2.5 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          </label>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition disabled:opacity-60"
          >
            {pending ? "Enviando…" : demoCode ? "Reenviar código" : "Enviar código"}
          </button>
        </form>

        {demoCode && sentEmail && (
          <div className="mt-5 rounded-lg border border-warn/40 bg-warn/15 p-4">
            <p className="text-xs uppercase tracking-wide text-warn-foreground/80">
              Código de demonstração
            </p>
            <p className="mt-1 break-all font-mono text-lg tracking-wide text-warn-foreground">
              {demoCode}
            </p>
            <p className="mt-2 text-xs text-warn-foreground/80">
              Enviado para <span className="font-medium">{sentEmail}</span>. Anote antes de
              continuar — em produção você receberia por e-mail.
            </p>
            <button
              type="button"
              onClick={goToVerify}
              className="mt-4 w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition"
            >
              Já anotei o código — continuar
            </button>
          </div>
        )}

        <p className="mt-6 text-xs text-muted-foreground">
          Já enviou um código?{" "}
          <Link
            to="/verificar"
            search={{
              email: email.trim().toLowerCase() || undefined,
              redirectTo: redirectTo ?? undefined,
            }}
            className="underline underline-offset-2 hover:text-foreground"
          >
            Ir para verificação
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
