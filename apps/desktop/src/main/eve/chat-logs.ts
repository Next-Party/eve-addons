import { existsSync } from "node:fs";
import { open, readdir } from "node:fs/promises";
import { join } from "node:path";
import type { DesktopEveChat, DesktopEveLine } from "../../shared/bridge";

/** `Canal_20261203_050000_2112625428.txt`; clientes antigos não põem o id do personagem. */
const FILE_NAME = /^(.+)_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})(?:_\d+)?\.txt$/i;
const LINE = /^﻿?\[\s*([^\]]+?)\s*\]\s*(.+?) > (.*)$/;
const SYSTEM_SPEAKER = "EVE System";
const LOCAL = "Local";
/** O jogo fecha os logs na manutenção diária: arquivo mais velho que isto não está em uso. */
const MAX_AGE_MS = 36 * 60 * 60 * 1000;
const MAX_LINES = 100;
const MAX_SEEN = 1_000;

interface Tail {
  offset: number;
}

/** A pasta de logs em uma destas ou abaixo delas: a pessoa pode apontar para a do EVE. Nenhuma: onde o jogo a criaria. */
export function findChatLogs(folders: readonly string[], exists: (path: string) => boolean = existsSync): string {
  const below = folders.flatMap((folder) => [["EVE", "logs", "Chatlogs"], ["logs", "Chatlogs"], ["Chatlogs"]].map((parts) => join(folder, ...parts)));
  return below.find(exists) ?? (folders.length === 1 ? folders[0]! : below[0]!);
}

/** O que já foi lido de um arquivo, até o fim da última linha inteira (UTF-16LE). */
async function readNew(path: string, tail: Tail, skip: boolean): Promise<string[]> {
  const file = await open(path, "r");
  try {
    // O tamanho pelo arquivo aberto: o do diretório só muda quando o jogo fecha o log.
    const { size } = await file.stat();
    if (skip) {
      tail.offset = size;
      return [];
    }
    // Duas leituras ao mesmo tempo partem do mesmo ponto: o avanço é absoluto, nunca somado duas vezes.
    const start = tail.offset;
    if (size <= start) return [];
    const buffer = Buffer.alloc(size - start);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, start);
    const text = buffer.toString("utf16le", 0, bytesRead - (bytesRead % 2));
    const end = text.lastIndexOf("\n") + 1;
    tail.offset = start + end * 2;
    return text.slice(0, end).split(/\r?\n/);
  } finally {
    await file.close();
  }
}

/**
 * Lê os logs de chat que o EVE grava (ADR 0080): as linhas novas dos canais pedidos e o sistema em que o
 * personagem está, pelo Local. Só lê, e nunca devolve a conversa do Local.
 *
 * shortcut: só o cliente em inglês grava "Local" e "Channel changed"; nos outros, a pessoa digita o sistema. E com
 * várias contas vale o último personagem que mudou de sistema.
 */
export function createEveChatLogs(folder: string, now: () => number = Date.now): { read(channels: readonly string[]): Promise<DesktopEveChat> } {
  const tails = new Map<string, Tail>();
  // Duas contas no mesmo canal gravam a mesma linha em dois arquivos.
  const seen = new Set<string>();
  let location = { time: "", system: null as string | null };

  return {
    async read(channels) {
      const names = await readdir(folder).catch(() => null);
      if (!names) return { found: false, channels: [], system: null, lines: [] };

      const available = new Set<string>();
      const lines: DesktopEveLine[] = [];
      for (const name of names) {
        const match = FILE_NAME.exec(name);
        if (!match) continue;
        const [, channel = "", year, month, day, hour, minute, second] = match;
        if (now() - Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)) > MAX_AGE_MS) continue;
        const local = channel === LOCAL;
        if (!local) available.add(channel);
        if (!local && !channels.includes(channel)) {
          // Desmarcou: ao marcar de novo, começa do fim.
          tails.delete(name);
          continue;
        }

        // Canal visto agora começa do fim (o passado não vira alerta); o Local é lido inteiro, para saber onde a pessoa está.
        const known = tails.get(name);
        const tail = known ?? { offset: 0 };
        tails.set(name, tail);
        const fresh = await readNew(join(folder, name), tail, !known && !local).catch(() => []);
        for (const raw of fresh) {
          const [, time, speaker, text] = LINE.exec(raw) ?? [];
          if (!time || !speaker || text === undefined) continue;
          if (local) {
            const system = speaker === SYSTEM_SPEAKER ? /^Channel changed to Local : (.+?)\*?\s*$/.exec(text)?.[1] : undefined;
            if (system && time >= location.time) location = { time, system };
            continue;
          }
          const key = `${channel}|${raw}`;
          if (speaker === SYSTEM_SPEAKER || seen.has(key)) continue;
          seen.add(key);
          if (seen.size > MAX_SEEN) seen.delete(seen.values().next().value!);
          lines.push({ channel, time, speaker, text });
        }
      }
      return { found: true, channels: [...available].sort(), system: location.system, lines: lines.slice(-MAX_LINES) };
    },
  };
}
