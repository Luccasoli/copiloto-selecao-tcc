/**
 * Linha clicável inteira: o primeiro link (`primary`) se estende sobre a linha; links e
 * botões secundários ficam acima dele com `relative z-10`.
 */
export const rowClass =
  "group relative px-4 py-3 transition-colors hover:bg-muted/60 focus-within:bg-muted/60";
export const rowPrimaryLinkClass =
  "font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline";
export const rowSecondaryClass = "relative z-10";
