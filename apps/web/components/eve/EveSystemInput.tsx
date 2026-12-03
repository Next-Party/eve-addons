"use client";

import { useDeferredValue, useId } from "react";
import { Input, type InputProps } from "@/components/ui/Input";
import { searchNames } from "@/lib/eve-watch";
import { useEveSystems } from "@/lib/queries-eve-tools";

/** Campo de sistema do EVE: completa o nome enquanto a pessoa digita, com a segurança ao lado. */
export function EveSystemInput({ value, ...props }: Omit<InputProps, "value"> & { value: string }) {
  const listId = useId();
  const systems = useEveSystems().data;
  const term = useDeferredValue(value.trim().toLowerCase());
  return (
    <>
      <Input {...props} value={value} list={listId} autoComplete="off" spellCheck={false} maxLength={40} />
      <datalist id={listId}>
        {systems && term
          ? searchNames(systems, term, 8)
              .filter(([name]) => name !== value)
              .map(([name, security]) => (
                <option key={name} value={name}>
                  {security}
                </option>
              ))
          : null}
      </datalist>
    </>
  );
}
