import { useCallback, useEffect, useState } from "react";

/**
 * A largura do elemento em px, atualizada quando ele muda de tamanho (o painel redimensionado no editor). Devolve o
 * `ref` para pôr no elemento: ele pode aparecer depois do primeiro desenho.
 */
export function useWidth(): [(element: HTMLElement | null) => void, number] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [useCallback((next: HTMLElement | null) => setElement(next), []), width];
}
