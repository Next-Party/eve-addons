import { useMemo, useState } from "react";
import { useT } from "@shared/i18n";
import { useEveGroups, useEveTypes } from "@shared/lib/queries-eve-tools";
import { Spinner } from "@shared/ui/Spinner";
import { Notice } from "@shared/ui/Notice";

export interface EveItem {
  id: number;
  name: string;
}

interface Branch {
  name: string;
  groups: Branch[];
  items: EveItem[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** As categorias do mercado, como as do jogo: abre até o item. */
export function EveMarketTree({ selected, onPick }: { selected: number | null; onPick: (item: EveItem) => void }) {
  const t = useT();
  const types = useEveTypes().data;
  const groups = useEveGroups();
  const roots = useMemo(() => {
    if (!types || !groups.data) return [];
    const names = new Map(Object.entries(types).map(([name, id]) => [id, name]));
    const branches = new Map(
      Object.entries(groups.data).map(([id, [name, , items]]) => [Number(id), { name, groups: [], items: items.map((item) => ({ id: item, name: names.get(item) ?? String(item) })).sort(byName) } as Branch]),
    );
    const top: Branch[] = [];
    for (const [id, [, parent]] of Object.entries(groups.data)) (branches.get(parent)?.groups ?? top).push(branches.get(Number(id))!);
    for (const branch of branches.values()) branch.groups.sort(byName);
    return top.sort(byName);
  }, [types, groups.data]);

  return (
    <nav aria-label={t("eve.marketCategories")} className="max-h-72 overflow-y-auto rounded-[14px] border border-line-strong bg-base-850 p-2 text-sm md:max-h-[75vh]">
      {groups.isError ? <Notice tone="error">{t("eve.marketTypesFailed")}</Notice> : null}
      {/* As categorias vêm de um arquivo grande: até chegar, a pessoa vê que está carregando, não um menu vazio. */}
      {!groups.isError && roots.length === 0 ? (
        <p className="flex items-center gap-2 px-1.5 py-1 text-xs text-ink-400">
          <Spinner size={14} label={t("eve.marketCategoriesLoading")} />
          {t("eve.marketCategoriesLoading")}
        </p>
      ) : null}
      <Branches branches={roots} selected={selected} onPick={onPick} />
    </nav>
  );
}

const ROW = "flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left hover:bg-base-800";

function Branches({ branches, selected, onPick }: { branches: Branch[]; selected: number | null; onPick: (item: EveItem) => void }) {
  return (
    <ul>
      {branches.map((branch) => (
        <BranchRow key={branch.name} branch={branch} selected={selected} onPick={onPick} />
      ))}
    </ul>
  );
}

function BranchRow({ branch, selected, onPick }: { branch: Branch; selected: number | null; onPick: (item: EveItem) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${ROW} text-ink-200`}>
        <span aria-hidden="true" className={`text-[10px] text-ink-500 transition-transform ${open ? "rotate-90" : ""}`}>
          ▶
        </span>
        {branch.name}
      </button>
      {/* Só desenha o que está aberto: são quase 20 mil itens. */}
      {open ? (
        <div className="ml-2.5 border-l border-line pl-1.5">
          <Branches branches={branch.groups} selected={selected} onPick={onPick} />
          <ul>
            {branch.items.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={item.id === selected} onClick={() => onPick(item)} className={`${ROW} text-ink-400 aria-pressed:bg-base-800 aria-pressed:text-ink-100`}>
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}
