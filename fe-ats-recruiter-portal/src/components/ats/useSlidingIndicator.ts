import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Indicador que desliza até o item ativo (filtro, abas, menu). O contêiner precisa ser
 * `relative` e o item ativo, marcado com `data-active="true"`. A primeira posição entra
 * sem animação; as trocas seguintes deslizam (só `transform` e `width`, 200 ms, ease-out).
 */
export function useSlidingIndicator<T extends HTMLElement>(activeKey: string | undefined) {
  const containerRef = useRef<T>(null);
  const [box, setBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [animate, setAnimate] = useState(false);

  useIsoLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const active = el.querySelector<HTMLElement>('[data-active="true"]');
      setBox(
        active
          ? {
              left: active.offsetLeft,
              top: active.offsetTop,
              width: active.offsetWidth,
              height: active.offsetHeight,
            }
          : null,
      );
    };
    measure();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [activeKey]);

  useEffect(() => {
    if (box !== null && !animate) {
      const id = requestAnimationFrame(() => setAnimate(true));
      return () => cancelAnimationFrame(id);
    }
  }, [box, animate]);

  const style: CSSProperties | undefined =
    box === null
      ? undefined
      : {
          transform: `translate(${box.left}px, ${box.top}px)`,
          width: box.width,
          height: box.height,
          transitionProperty: animate ? "transform, width" : "none",
          transitionDuration: "200ms",
          transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
        };

  /** Variante sublinhado: linha de 2 px na base do item ativo. */
  const underlineStyle: CSSProperties | undefined =
    box === null || style === undefined
      ? undefined
      : {
          ...style,
          height: 2,
          transform: `translate(${box.left}px, ${box.top + box.height - 2}px)`,
        };

  return { containerRef, style, underlineStyle, visible: box !== null };
}
