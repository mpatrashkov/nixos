import type { Theme } from "@earendil-works/pi-coding-agent";
import {
  Markdown,
  stripTerminalSequences,
  truncateToWidth,
  visibleWidth,
  type Component,
  type TuiMouseEvent,
} from "@earendil-works/pi-tui";
import { tags, wrapLine } from "./selection.ts";

// Private Markdown surface used by Pi 1.9. Only our own renderer is modified.
type Token = { type: string; text: string; lang?: string };
export interface Source extends Component {
  text: string;
  theme: ConstructorParameters<typeof Markdown>[3];
  options: ConstructorParameters<typeof Markdown>[5];
}
interface Renderer extends Component {
  setText(text: string): void;
  renderToken(token: Token, width: number, ...args: unknown[]): string[];
  cachedTokens?: WeakRef<{ tokens: Token[] }>;
}

const codeStart = "\x1b[0;0;39m";
const codeEnd = "\x1b[0;0;49m";

function createRenderer(source: Source) {
  const theme = {
    ...source.theme,
    codeBlockIndent: "",
    quoteBorder: (text: string) => source.theme.quoteBorder(text) + tags.hard,
    hr: (text: string) => tags.decoration + source.theme.hr(text),
  };
  const markdown = new Markdown(
    "",
    0,
    0,
    theme,
    undefined,
    source.options,
  ) as unknown as Renderer;
  const render = markdown.renderToken;
  let depth = 0;
  markdown.renderToken = function (token, width, ...args) {
    depth++;
    try {
      const lines = render.call(this, token, width, ...args);
      if (token.type === "code" && depth === 1) {
        lines[0] = codeStart + truncateToWidth(token.lang || "code", width);
        const last = lines.at(-1) === "" ? lines.length - 2 : lines.length - 1;
        lines[last] = codeEnd;
      }

      // Lists/quotes have already wrapped their children recursively. Tables
      // and images have their own layout and must not be flowed as prose.
      if (["list", "blockquote", "table"].includes(token.type)) {
        return lines;
      }
      return lines.flatMap((line) => wrapLine(line, width));
    } finally {
      depth--;
    }
  };
  return markdown;
}

export class Frame implements Component {
  private markdown: Renderer;
  private buttons = new Map<number, string>();
  private lines: string[] = [];
  private width = 0;
  private text?: string;

  constructor(
    private source: Source,
    private theme: Theme,
    private copy: (text: string) => void,
  ) {
    this.markdown = createRenderer(source);
  }

  invalidate() {
    this.text = undefined;
    this.markdown.invalidate();
  }

  handleMouse(event: TuiMouseEvent) {
    const text = this.buttons.get(event.y);
    if (!text || event.type !== "click" || event.button !== "left") {
      return;
    }
    if (event.x < this.width - 8 || event.x >= this.width - 2) {
      return;
    }
    this.copy(text);
    return { handled: true };
  }

  private header(label: string, text?: string) {
    const left = truncateToWidth(label, this.width - 13);
    const right = text ? " [Copy] " : "────────";
    if (text) {
      this.buttons.set(this.lines.length, text);
    }
    const rule = "─".repeat(this.width - 13 - visibleWidth(left));
    const first = this.lines.length === 0;
    const row = `${first ? "╭" : "├"}─ ${left} ${rule}${right}${first ? "╮" : "┤"}`;
    this.lines.push(tags.decoration + this.theme.fg("accent", row));
  }

  private footer(divider = false) {
    const rule = "─".repeat(this.width - 2);
    const row = divider ? `├${rule}┤` : `╰${rule}╯`;
    this.lines.push(tags.decoration + this.theme.fg("dim", row));
  }

  render(width: number) {
    if (this.width === width && this.text === this.source.text) {
      return this.lines;
    }

    this.buttons.clear();
    this.width = width;
    this.text = this.source.text;
    if (width < 24 || this.text.includes("\x1b_G")) {
      this.lines = [...this.source.render(width)];
      return this.lines;
    }

    this.markdown.setText(this.text);
    const body = this.markdown.render(width - 4);
    const tokens = this.markdown.cachedTokens?.deref()?.tokens ?? [];
    const codes = tokens.filter((token) => token.type === "code");
    let codeIndex = 0;
    this.lines = [];
    this.header("Assistant", this.text);
    const edge = this.theme.fg("dim", "│");
    for (const line of body) {
      if (line.startsWith(codeStart)) {
        const code = codes[codeIndex++];
        this.header(stripTerminalSequences(line).trim(), code?.text);
        continue;
      }
      if (line.startsWith(codeEnd)) {
        this.footer(true);
        continue;
      }

      const tagged = line.includes("\x1b[0;0;0") ? line : tags.hard + line;
      const inner = truncateToWidth(tagged, width - 4, "", true);
      this.lines.push(`${edge} ${inner}\x1b[0m ${edge}`);
    }
    this.footer();
    return this.lines;
  }
}
