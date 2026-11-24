import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { useAts } from "@/lib/ats-store";

const searchSchema = z.object({
  email: z.string().optional(),
  redirectTo: z.string().optional(),
});

export const Route = createFileRoute("/verificar")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Verificar código — Candidate Portal" },
      { name: "description", content: "Digite o código OTP enviado para o seu e-mail." },
      { property: "og:title", content: "Verificar código — Candidate Portal" },
      { property: "og:description", content: "Confirme sua identidade com o código OTP." },
    ],
  }),
  component: VerificarPage,
});

function VerificarPage() {
  const { email: initialEmail, redirectTo } = Route.useSearch();
  const { verifyOtp, peekPendingOtp, refreshDemoOtp } = useAts();
  const navigate = useNavigate();
  const [email, setEmail] = useState(initialEmail ?? "");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [pendingCode, setPendingCode] = useState<string | null>(() =>
    initialEmail ? peekPendingOtp(initialEmail) : null,
  );

  useEffect(() => {
    if (!email) return;
    const local = peekPendingOtp(email);
    if (local) {
      setPendingCode(local);
      return;
    }
    let cancelled = false;
    void refreshDemoOtp(email).then((otp) => {
      if (!cancelled) setPendingCode(otp);
    });
    return () => {
      cancelled = true;
    };
  }, [email, peekPendingOtp, refreshDemoOtp]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await verifyOtp(email, code, name);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (redirectTo && redirectTo.startsWith("/")) {
        navigate({ to: redirectTo });
      } else {
        navigate({ to: "/" });
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AppShell>
      <div className="max-w-md">
        <p className="text-sm text-muted-foreground">Verificação</p>
        <h1 className="mt-1 font-display text-3xl text-foreground">Confirme seu código</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Digite o código de acesso enviado para o seu e-mail.
        </p>

        {pendingCode && (
          <div className="mt-5 rounded-lg border border-warn/40 bg-warn/15 p-3 text-sm">
            <span className="text-warn-foreground/80">Código de demo pendente para {email}: </span>
            <span className="break-all font-mono text-warn-foreground">{pendingCode}</span>
          </div>
        )}

        <form onSubmit={submit} className="mt-8 space-y-4">
          <label className="block">
            <span className="text-sm font-medium">E-mail</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={pending}
              className="mt-1.5 block w-full rounded-md border border-input bg-card px-3 py-2.5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Código</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
              placeholder="Cole o código de acesso"
              disabled={pending}
              autoComplete="one-time-code"
              className="mt-1.5 block w-full rounded-md border border-input bg-card px-3 py-2.5 font-mono text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Nome</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Como podemos te chamar?"
              disabled={pending}
              className="mt-1.5 block w-full rounded-md border border-input bg-card px-3 py-2.5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              Só é necessário no primeiro acesso.
            </span>
          </label>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition disabled:opacity-60"
          >
            {pending ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="mt-6 text-xs text-muted-foreground">
          Não recebeu?{" "}
          <Link
            to="/entrar"
            search={{ redirectTo: redirectTo ?? undefined }}
            className="underline underline-offset-2 hover:text-foreground"
          >
            Voltar e reenviar
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
