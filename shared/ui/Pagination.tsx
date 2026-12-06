/* Cópia do componente do NextParty (components/ui/Pagination.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import { useEffect, useState, type ReactNode } from "react";
import { useT } from "../i18n";

const PAGE_SIZES: readonly number[] = [10, 25, 50, 100];
const PAGE_SIZE_KEY = "nextparty.table.pageSize";

function readPageSize(sizes: readonly number[]): number {
  try {
    const stored = Number(window.localStorage.getItem(PAGE_SIZE_KEY));
    return sizes.includes(stored) ? stored : sizes[0];
  } catch {
    return sizes[0];
  }
}

/**
 * Fatia das linhas de uma tabela. O tamanho da página vale para todas as tabelas e fica
 * lembrado neste navegador; trocar `resetKey` (ordem, filtro) volta para a primeira página, e a
 * lista que encolhe no refetch não deixa a página atual além da última. `sizes` é uma constante.
 */
export function usePagination<T>(rows: readonly T[], resetKey?: unknown, sizes = PAGE_SIZES) {
  const [size, setSize] = useState(sizes[0]);
  const [page, setPage] = useState(0);

  // O servidor não enxerga o storage: o tamanho salvo entra depois da primeira pintura.
  useEffect(() => setSize(readPageSize(sizes)), [sizes]);
  useEffect(() => setPage(0), [resetKey]);

  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages - 1);

  const changeSize = (next: number) => {
    setSize(next);
    setPage(0);
    try {
      window.localStorage.setItem(PAGE_SIZE_KEY, String(next));
    } catch {
      /* sem storage: vale só nesta visita */
    }
  };

  return {
    pageRows: rows.slice(current * size, (current + 1) * size),
    pager: { page: current, pages, size, sizes, total: rows.length, onPage: setPage, onSize: changeSize },
  };
}

export type PagerProps = ReturnType<typeof usePagination>["pager"];

/** Rodapé da tabela: "1–10 de 340", linhas por página e as páginas. Some quando cabe tudo numa. */
export function Pagination({ page, pages, size, sizes, total, onPage, onSize }: PagerProps) {
  const t = useT();
  if (total <= sizes[0]) return null;

  return (
    <nav
      aria-label={t("ui.pageNav")}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-base-900 px-4 py-2.5 text-[13px] text-ink-400"
    >
      <span>{t("ui.pageRange", { from: page * size + 1, to: Math.min(total, (page + 1) * size), total })}</span>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          {t("ui.pageSize")}
          <select
            value={size}
            onChange={(event) => onSize(Number(event.target.value))}
            className="h-8 rounded-lg border border-line-strong bg-base-900 px-2 text-ink-100"
          >
            {sizes.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-1">
          <PageButton label={t("ui.pagePrev")} disabled={page === 0} onClick={() => onPage(page - 1)}>
            ‹
          </PageButton>
          {pageWindow(page, pages).map((item, index) =>
            item === null ? (
              <span key={`gap${index}`} className="px-1 text-ink-500" aria-hidden="true">
                …
              </span>
            ) : (
              <PageButton key={item} current={item === page} onClick={() => onPage(item)}>
                {item + 1}
              </PageButton>
            ),
          )}
          <PageButton label={t("ui.pageNext")} disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
            ›
          </PageButton>
        </div>
      </div>
    </nav>
  );
}

/** Primeira, última e as vizinhas da atual; o resto vira reticências (null). */
export function pageWindow(page: number, pages: number): (number | null)[] {
  const shown = new Set([0, pages - 1, page - 1, page, page + 1].filter((item) => item >= 0 && item < pages));
  const sorted = [...shown].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((item, index) => {
    if (index > 0 && item - sorted[index - 1] > 1) out.push(null);
    out.push(item);
  });
  return out;
}

function PageButton({
  children,
  label,
  current,
  disabled,
  onClick,
}: {
  children: ReactNode;
  label?: string;
  current?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? "page" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "h-8 min-w-8 rounded-lg px-2 font-semibold tabular-nums transition-colors disabled:opacity-40",
        current ? "bg-base-700 text-ink-100" : "text-ink-400 enabled:hover:bg-base-800 enabled:hover:text-ink-100",
      )}
    >
      {children}
    </button>
  );
}
