/** As frases das recusas, no idioma do `Accept-Language` que a página manda. */
const MESSAGES = {
  unauthorized: ["O acesso venceu. Abra o addon de novo.", "Access expired. Open the addon again.", "El acceso venció. Abre el addon de nuevo."],
  not_found: ["Recurso não encontrado.", "Resource not found.", "Recurso no encontrado."],
  rate_limited: ["Pedidos demais. Tente de novo em instantes.", "Too many requests. Try again in a moment.", "Demasiados pedidos. Inténtalo de nuevo en unos instantes."],
  map_loading: ["O mapa do EVE ainda está carregando. Tente de novo em instantes.", "The EVE map is still loading. Try again in a moment.", "El mapa de EVE todavía se está cargando. Inténtalo de nuevo en unos instantes."],
  unknown_system: ["Sistema não encontrado no EVE. Confira os nomes.", "System not found in EVE. Check the names.", "Sistema no encontrado en EVE. Revisa los nombres."],
  too_many_stops: ["Uma rota tem no máximo 10 sistemas escolhidos.", "A route can have at most 10 chosen systems.", "Una ruta tiene como máximo 10 sistemas elegidos."],
  too_many_avoided: ["A lista de sistemas a evitar tem no máximo 50.", "The list of systems to avoid can have at most 50.", "La lista de sistemas a evitar tiene como máximo 50."],
  unknown_avoided: ["Um sistema da lista a evitar não existe no EVE. Confira os nomes.", "A system on the avoid list doesn't exist in EVE. Check the names.", "Un sistema de la lista a evitar no existe en EVE. Revisa los nombres."],
  no_path_avoiding: ["Não há caminho sem passar pelos sistemas a evitar. Tire algum da lista.", "There's no path without the systems to avoid. Remove one from the list.", "No hay camino sin pasar por los sistemas a evitar. Quita alguno de la lista."],
  no_path: ["Não há caminho por stargates entre esses sistemas.", "There's no stargate path between those systems.", "No hay camino por stargates entre esos sistemas."],
  scout_down: ["O EVE-Scout não respondeu. Tente de novo em instantes.", "EVE-Scout didn't respond. Try again in a moment.", "EVE-Scout no respondió. Inténtalo de nuevo en unos instantes."],
  internal: ["Algo deu errado no servidor dos addons. Tente de novo em instantes.", "Something went wrong on the addons server. Try again in a moment.", "Algo salió mal en el servidor de los addons. Inténtalo de nuevo en unos instantes."],
} as const;

export type MessageCode = keyof typeof MESSAGES;

export function message(code: MessageCode, language: string | undefined): string {
  const locale = (language ?? "").toLowerCase();
  return MESSAGES[code][locale.startsWith("en") ? 1 : locale.startsWith("es") ? 2 : 0];
}
