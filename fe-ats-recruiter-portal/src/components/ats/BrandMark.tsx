/** Símbolo do portal: um funil de seleção (três barras que afunilam) num quadrado verde-petróleo. */
export function BrandMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <rect x="7" y="9" width="18" height="3.2" rx="1.6" fill="white" />
      <rect x="10" y="14.4" width="12" height="3.2" rx="1.6" fill="white" opacity="0.85" />
      <rect x="13" y="19.8" width="6" height="3.2" rx="1.6" fill="white" opacity="0.7" />
    </svg>
  );
}
