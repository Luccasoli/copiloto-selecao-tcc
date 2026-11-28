import { AlertTriangle, Check, Info, Loader2, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Toaster } from "sonner";

function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={"grid h-6 w-6 place-items-center rounded-full " + className}>{children}</span>
  );
}

/**
 * Toasts no estilo do portal: cartão branco com sombra, ícone num círculo colorido e uma
 * faixa da cor do tipo à esquerda. O comportamento (empilhar, arrastar, fechar) é o do sonner.
 */
export function AppToaster() {
  return (
    <Toaster
      // À esquerda: o painel do copiloto fica à direita, e o aviso não cobre o campo de mensagem.
      position="bottom-left"
      closeButton
      gap={10}
      style={
        {
          "--normal-bg": "var(--color-card)",
          "--normal-border": "var(--color-border)",
          "--normal-text": "var(--color-foreground)",
          "--border-radius": "12px",
          fontFamily: "var(--font-sans)",
        } as CSSProperties
      }
      icons={{
        success: (
          <Badge className="bg-success/15 text-success">
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </Badge>
        ),
        error: (
          <Badge className="bg-destructive/12 text-destructive">
            <X className="h-3.5 w-3.5" strokeWidth={2.5} />
          </Badge>
        ),
        warning: (
          <Badge className="bg-warning/15 text-warning">
            <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2.5} />
          </Badge>
        ),
        info: (
          <Badge className="bg-primary/12 text-primary">
            <Info className="h-3.5 w-3.5" strokeWidth={2.5} />
          </Badge>
        ),
        loading: (
          <Badge className="bg-muted text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          </Badge>
        ),
      }}
      toastOptions={{
        classNames: {
          toast:
            "group !items-start !gap-3 !py-3.5 !pl-5 !pr-9 !shadow-lg !text-sm overflow-hidden before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-border",
          title: "!font-medium !leading-snug",
          description: "!text-[13px] !text-muted-foreground",
          icon: "!m-0 !h-6 !w-6",
          success: "before:!bg-success",
          error: "before:!bg-destructive",
          warning: "before:!bg-warning",
          info: "before:!bg-primary",
          closeButton:
            "!left-auto !right-2 !top-2 !translate-x-0 !translate-y-0 !border-0 !bg-transparent !text-muted-foreground transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 focus-visible:opacity-100 hover:!bg-muted",
        },
      }}
    />
  );
}
