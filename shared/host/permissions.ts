declare const __ADDON_PERMISSIONS__: Record<string, string[]> | undefined;

/**
 * As permissões que o manifesto de cada addon declara, gravadas no build (vite.config.ts). A página só faz o pedido que
 * o manifesto permite: o host recusaria o resto e anotaria a recusa no log a cada abertura. Fora do build (testes),
 * nulo, e a página pede como antes.
 */
export function declaredPermissions(addon: string): readonly string[] | null {
  if (typeof __ADDON_PERMISSIONS__ === "undefined") return null;
  return __ADDON_PERMISSIONS__[addon] ?? null;
}

/** O addon pode pedir isso (ou não se sabe, e pede). */
export function mayRequest(addon: string, permission: string): boolean {
  const declared = declaredPermissions(addon);
  return declared === null || declared.includes(permission);
}
