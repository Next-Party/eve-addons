/* Cópia do componente do NextParty (components/ui/Avatar.tsx): o addon do EVE não importa nada de quem o hospeda (ADR 0082). */
import clsx from "clsx";
import { useEffect, useState } from "react";
import { colorFromId, initialsOf } from "../lib/format";

export interface AvatarProps {
  /** Nome exibido; também é a origem das iniciais. */
  name: string;
  src?: string | null;
  /** Lado do quadrado, em pixels. */
  size?: number;
  /** Semente da cor de fundo: use o id do usuário para manter o tom estável entre telas. */
  id?: string;
  /** Círculo para pessoas; quadrado arredondado para comunidades. */
  shape?: "circle" | "square";
  className?: string;
}

export function Avatar({ name, src, size = 32, id, shape = "circle", className }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  // Trocar de usuário precisa dar uma nova chance à imagem.
  useEffect(() => setFailed(false), [src]);

  const dimension = { width: size, height: size };
  const shared = clsx(
    "shrink-0 object-cover select-none",
    shape === "circle" ? "rounded-full" : "rounded-[30%]",
    className,
  );

  if (src && !failed) {
    return (
      // A imagem vem direto do servidor de imagens do EVE (ou da URL que a API assinou).
      // Preguiçosa e decodificada fora da thread principal: numa lista de mil membros, só as fotos à
      // vista são baixadas e decodificadas.
      <img
        src={src}
        alt={name}
        style={dimension}
        loading="lazy"
        decoding="async"
        className={clsx(shared, "bg-base-800")}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    // aria-hidden: o nome do usuário aparece ao lado, repeti-lo só atrapalharia a leitura.
    <span
      aria-hidden="true"
      style={{ ...dimension, backgroundColor: colorFromId(id ?? name), fontSize: Math.max(10, size * 0.4) }}
      className={clsx(shared, "inline-flex items-center justify-center font-semibold text-ink-100")}
    >
      {initialsOf(name)}
    </span>
  );
}

export default Avatar;
