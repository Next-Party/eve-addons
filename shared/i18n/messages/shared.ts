import { defineMessages } from "../define";

/* As frases de outras áreas do NextParty que o addon e os componentes copiados usam (ADR 0082), com as mesmas chaves. */

export const common = defineMessages({
  "pt-BR": {
    cancel: "Cancelar",
    close: "Fechar",
    now: "agora",
    hostMissing: "Esta página é de um addon: abra pelo programa que hospeda os addons (no NextParty, \"Abrir addon\").",
    panelEmpty: "Nada por enquanto.",
  },
  en: {
    cancel: "Cancel",
    close: "Close",
    now: "now",
    hostMissing: "This page belongs to an add-on: open it from the program that hosts add-ons (in NextParty, \"Open add-on\").",
    panelEmpty: "Nothing yet.",
  },
  es: {
    cancel: "Cancelar",
    close: "Cerrar",
    now: "ahora",
    hostMissing: "Esta página es de un addon: ábrela desde el programa que aloja los addons (en NextParty, \"Abrir addon\").",
    panelEmpty: "Nada por ahora.",
  },
});

export const hotkeys = defineMessages({
  "pt-BR": {
    recorderWaiting: "Pressione a tecla ou o botão…",
  },
  en: {
    recorderWaiting: "Press the key or button…",
  },
  es: {
    recorderWaiting: "Pulsa la tecla o el botón…",
  },
});

export const modules = defineMessages({
  "pt-BR": {
    failed: "Não foi possível mudar o módulo.",
  },
  en: {
    failed: "Couldn't change the module.",
  },
  es: {
    failed: "No se pudo cambiar el módulo.",
  },
});

export const overlay = defineMessages({
  "pt-BR": {
    closeSettings: "Fechar as opções",
    lock: "Travar no lugar",
    opacity: "Opacidade",
    preview: "Prévia",
    previewHint: "Dados de exemplo, para mostrar o que suas opções mudam. No jogo, a sobreposição mostra os seus dados.",
    reset: "Voltar ao padrão",
    settings: "Opções: {name}",
    size: "Tamanho",
    tabLayout: "Formato",
    visible: "Mostrar sobre o jogo",
  },
  en: {
    closeSettings: "Close settings",
    lock: "Lock in place",
    opacity: "Opacity",
    preview: "Preview",
    previewHint: "Sample data, to show what your settings change. In game, the overlay shows your own data.",
    reset: "Back to default",
    settings: "Settings: {name}",
    size: "Size",
    tabLayout: "Layout",
    visible: "Show over the game",
  },
  es: {
    closeSettings: "Cerrar las opciones",
    lock: "Fijar en su lugar",
    opacity: "Opacidad",
    preview: "Vista previa",
    previewHint: "Datos de ejemplo, para mostrar lo que cambian tus opciones. En el juego, la superposición muestra tus propios datos.",
    reset: "Volver al predeterminado",
    settings: "Opciones: {name}",
    size: "Tamaño",
    tabLayout: "Formato",
    visible: "Mostrar sobre el juego",
  },
});

export const ui = defineMessages({
  "pt-BR": {
    confirmTypeToConfirm: "Para confirmar, digite",
    pageNav: "Paginação",
    pageNext: "Próxima página",
    pagePrev: "Página anterior",
    pageRange: "{from}–{to} de {total}",
    pageSize: "Linhas por página",
  },
  en: {
    confirmTypeToConfirm: "To confirm, type",
    pageNav: "Pagination",
    pageNext: "Next page",
    pagePrev: "Previous page",
    pageRange: "{from}–{to} of {total}",
    pageSize: "Rows per page",
  },
  es: {
    confirmTypeToConfirm: "Para confirmar, escribe",
    pageNav: "Paginación",
    pageNext: "Página siguiente",
    pagePrev: "Página anterior",
    pageRange: "{from}–{to} de {total}",
    pageSize: "Filas por página",
  },
});
