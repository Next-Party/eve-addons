/* Cópia do formatador de frases do NextParty (lib/i18n/format.ts), para o addon não depender dele (ADR 0082). */

/**
 * Formatação de mensagens no estilo ICU, só com o que o NextParty usa:
 *
 * - `{nome}`: troca pelo valor (número formatado no idioma, texto como veio).
 * - `{n, plural, =0 {…} =1 {…} one {…} other {…}}`: casamento exato (`=N`) primeiro, depois a
 *   categoria do idioma (`Intl.PluralRules`); `#` vira o número formatado.
 * - `{v, select, a {…} b {…} other {…}}`: escolhe pelo texto.
 * - `'{'` e `'}'` escrevem as chaves literais (`''` é um apóstrofo).
 *
 * Sem dependência: o catálogo é pequeno e as regras acima cobrem as frases do app. Puro e testado.
 */

export type MessageValue = string | number | boolean | null | undefined;
export type MessageValues = Readonly<Record<string, MessageValue>>;

type Node =
  | { kind: "text"; value: string }
  | { kind: "arg"; name: string }
  | { kind: "pound" }
  | { kind: "plural"; name: string; offset: number; options: Map<string, Node[]> }
  | { kind: "select"; name: string; options: Map<string, Node[]> };

const cache = new Map<string, Node[]>();

class Parser {
  private position = 0;

  constructor(private readonly source: string) {}

  parse(): Node[] {
    const nodes = this.nodes(false, false);
    if (this.position < this.source.length) throw new SyntaxError(`Chave sobrando em: ${this.source}`);
    return nodes;
  }

  /** Lê até o fim ou até a `}` que fecha um bloco; `#` só vale dentro de um plural. */
  private nodes(insideBlock: boolean, insidePlural: boolean): Node[] {
    const nodes: Node[] = [];
    let text = "";
    const flush = () => {
      if (text) nodes.push({ kind: "text", value: text });
      text = "";
    };

    while (this.position < this.source.length) {
      const char = this.source[this.position]!;
      if (char === "'") {
        const next = this.source[this.position + 1];
        if (next === "'") {
          text += "'";
          this.position += 2;
          continue;
        }
        if (next === "{" || next === "}" || next === "#") {
          const end = this.source.indexOf("'", this.position + 1);
          const stop = end === -1 ? this.source.length : end;
          text += this.source.slice(this.position + 1, stop);
          this.position = stop + 1;
          continue;
        }
        text += char;
        this.position += 1;
        continue;
      }
      if (char === "}") {
        if (!insideBlock) throw new SyntaxError(`"}" sem abertura em: ${this.source}`);
        break;
      }
      if (char === "#" && insidePlural) {
        flush();
        nodes.push({ kind: "pound" });
        this.position += 1;
        continue;
      }
      if (char === "{") {
        flush();
        nodes.push(this.argument());
        continue;
      }
      text += char;
      this.position += 1;
    }

    flush();
    return nodes;
  }

  private argument(): Node {
    this.position += 1; // {
    const name = this.word();
    this.spaces();
    if (this.source[this.position] === "}") {
      this.position += 1;
      return { kind: "arg", name };
    }
    this.expect(",");
    this.spaces();
    const type = this.word();
    this.spaces();
    this.expect(",");
    this.spaces();

    let offset = 0;
    if (type === "plural" && this.source.startsWith("offset:", this.position)) {
      this.position += "offset:".length;
      offset = Number(this.word());
      this.spaces();
    }

    const options = new Map<string, Node[]>();
    while (this.source[this.position] !== "}") {
      if (this.position >= this.source.length) throw new SyntaxError(`Bloco sem fim em: ${this.source}`);
      const key = this.word();
      this.spaces();
      this.expect("{");
      options.set(key, this.nodes(true, type === "plural"));
      this.expect("}");
      this.spaces();
    }
    this.position += 1; // }
    if (!options.has("other")) throw new SyntaxError(`"${name}" sem a opção other em: ${this.source}`);

    if (type === "plural") return { kind: "plural", name, offset, options };
    if (type === "select") return { kind: "select", name, options };
    throw new SyntaxError(`Tipo "${type}" desconhecido em: ${this.source}`);
  }

  private word(): string {
    const start = this.position;
    while (this.position < this.source.length && !/[\s,{}]/.test(this.source[this.position]!)) this.position += 1;
    if (start === this.position) throw new SyntaxError(`Nome esperado na posição ${start} de: ${this.source}`);
    return this.source.slice(start, this.position);
  }

  private spaces(): void {
    while (this.position < this.source.length && /\s/.test(this.source[this.position]!)) this.position += 1;
  }

  private expect(char: string): void {
    if (this.source[this.position] !== char) throw new SyntaxError(`"${char}" esperado na posição ${this.position} de: ${this.source}`);
    this.position += 1;
  }
}

export function parseMessage(source: string): Node[] {
  let parsed = cache.get(source);
  if (!parsed) {
    parsed = new Parser(source).parse();
    cache.set(source, parsed);
  }
  return parsed;
}

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

function pluralCategory(locale: string, value: number): string {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules.select(value);
}

function formatNumber(locale: string, value: number): string {
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale);
    numberFormats.set(locale, format);
  }
  return format.format(value);
}

function render(nodes: Node[], values: MessageValues, locale: string, pound: number | null): string {
  let out = "";
  for (const node of nodes) {
    switch (node.kind) {
      case "text":
        out += node.value;
        break;
      case "pound":
        out += pound === null ? "#" : formatNumber(locale, pound);
        break;
      case "arg": {
        const value = values[node.name];
        out += typeof value === "number" ? formatNumber(locale, value) : value === null || value === undefined ? `{${node.name}}` : String(value);
        break;
      }
      case "plural": {
        const raw = Number(values[node.name]);
        const value = Number.isFinite(raw) ? raw : 0;
        const exact = node.options.get(`=${value}`);
        const branch = exact ?? node.options.get(pluralCategory(locale, value - node.offset)) ?? node.options.get("other")!;
        out += render(branch, values, locale, value - node.offset);
        break;
      }
      case "select": {
        const key = String(values[node.name] ?? "other");
        out += render(node.options.get(key) ?? node.options.get("other")!, values, locale, pound);
        break;
      }
    }
  }
  return out;
}

/** Monta a frase no idioma. Mensagem torta não derruba a tela: volta o texto cru. */
export function formatMessage(source: string, values: MessageValues = {}, locale = "pt-BR"): string {
  try {
    return render(parseMessage(source), values, locale, null);
  } catch {
    return source;
  }
}

/** Os nomes de variável que a frase usa (para conferir as traduções nos testes). */
export function messageArguments(source: string): string[] {
  const names = new Set<string>();
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.kind === "arg") names.add(node.name);
      if (node.kind === "plural" || node.kind === "select") {
        names.add(node.name);
        node.options.forEach(walk);
      }
    }
  };
  walk(parseMessage(source));
  return [...names].sort();
}
