import { SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function AssistantComposer({
  draft,
  busy,
  placeholder = "Ex.: Crie uma vaga de Staff Engineer remota",
  onDraftChange,
  onSubmit,
  compact = false,
}: {
  draft: string;
  busy: boolean;
  placeholder?: string;
  onDraftChange: (value: string) => void;
  onSubmit: (raw: string) => void;
  /** Campo de uma linha com botão de ícone (chat da tela da vaga). */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <form
        className="flex items-end gap-2 rounded-lg border border-input bg-card py-1.5 pl-3 pr-1.5 focus-within:border-ring"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(draft);
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Mensagem</span>
          <Textarea
            className="max-h-32 min-h-0 resize-none border-0 bg-transparent px-0 py-1.5 text-sm shadow-none focus-visible:ring-0"
            rows={1}
            value={draft}
            disabled={busy}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={placeholder}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.repeat) return;
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              onSubmit(draft);
            }}
          />
        </label>
        <Button
          type="submit"
          size="icon"
          className="h-8 w-8 shrink-0 transition-transform duration-150 active:scale-[0.95]"
          disabled={busy || draft.trim() === ""}
          aria-label="Enviar"
        >
          <SendHorizontal className="h-4 w-4" aria-hidden />
        </Button>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(draft);
      }}
    >
      <label className="flex-1 text-xs">
        Mensagem
        <Textarea
          className="mt-1 min-h-[2.75rem] resize-none"
          rows={2}
          value={draft}
          disabled={busy}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={placeholder}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.repeat) return;
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            onSubmit(draft);
          }}
        />
      </label>
      <Button type="submit" size="sm" disabled={busy || draft.trim() === ""}>
        Enviar
      </Button>
    </form>
  );
}
