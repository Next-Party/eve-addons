/* Cópia do componente do NextParty (components/ui/ToggleRow.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import { useId } from "react";
import { Switch } from "./Switch";

/** Linha de opção liga/desliga: rótulo, descrição, uma dica opcional (em destaque) e o interruptor. */
export function ToggleRow({
  label,
  description,
  hint,
  checked,
  disabled,
  danger,
  onChange,
}: {
  label: string;
  description: string;
  hint?: string | null;
  checked: boolean;
  disabled?: boolean;
  danger?: boolean;
  onChange: (next: boolean) => void;
}) {
  const descriptionId = useId();

  return (
    <div className="flex items-center gap-4 rounded-[10px] bg-base-850 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className={clsx("text-sm font-bold", danger ? "text-danger-400" : "text-ink-100")}>{label}</p>
        <p id={descriptionId} className="mt-0.5 text-xs text-ink-500">
          {description}
          {hint ? <span className="mt-1 block text-accent-300">{hint}</span> : null}
        </p>
      </div>
      <Switch checked={checked} disabled={disabled} label={label} describedBy={descriptionId} onChange={onChange} />
    </div>
  );
}

export default ToggleRow;
