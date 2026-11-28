import { useEffect } from "react";
import {
  useFormState,
  type FieldValues,
  type SubmitHandler,
  type UseFormReturn,
} from "react-hook-form";
import { useBlocker } from "@tanstack/react-router";

import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export function Row({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-2 sm:grid-cols-2">{children}</div>;
}

/** Fica fixo no rodapé enquanto o formulário está na tela (seções longas, como a rubrica). */
export function SaveBar() {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex items-center justify-end gap-3 rounded-b-xl border-t border-border bg-card/95 px-5 py-3 backdrop-blur">
      <Button type="submit">Salvar seção</Button>
    </div>
  );
}

/** Visual mark for fields required by the section PUT OpenAPI contract. */
export function RequiredAsterisk() {
  return <span className="text-destructive">*</span>;
}

/** RHF + dirty navigation blocker for Job/Template “Salvar seção” forms. */
export function SectionFormShell<T extends FieldValues>({
  form,
  onSubmit,
  children,
}: {
  form: UseFormReturn<T>;
  onSubmit: SubmitHandler<T>;
  children: React.ReactNode;
}) {
  const { isDirty } = useFormState({ control: form.control });
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: () => isDirty,
    enableBeforeUnload: isDirty,
    withResolver: true,
  });

  useEffect(() => {
    if (status !== "blocked") return;
    const ok = window.confirm("Há alterações não salvas nesta seção. Descartar e sair?");
    if (ok) proceed();
    else reset();
  }, [status, proceed, reset]);

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-xs"
      >
        {isDirty && (
          <p className="rounded-md bg-warning/10 px-3 py-1.5 text-xs text-foreground" role="status">
            Alterações não salvas nesta seção.
          </p>
        )}
        {children}
      </form>
    </Form>
  );
}
