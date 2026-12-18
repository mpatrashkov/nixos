import {
  AssistantMessageComponent,
  copyToClipboard,
  type ExtensionAPI,
  type Theme,
} from "@earendil-works/pi-coding-agent";
import { Markdown, type Component } from "@earendil-works/pi-tui";
import { Frame, type Source } from "./frame.ts";
import { installSelection, type Screen } from "./selection.ts";

interface Assistant extends Component {
  contentContainer: { children: Component[] };
  markdownSlots: { kind: string; markdown: Source }[];
}

export function install(
  screen: Screen,
  theme: Theme,
  copy: (text: string) => void,
  warn: (error: unknown) => void,
) {
  const prototype = AssistantMessageComponent.prototype as unknown as Assistant;
  const render = prototype.render;
  const invalidate = prototype.invalidate;
  const markdown = Markdown.prototype as unknown as Record<string, unknown>;
  const required = [
    render,
    invalidate,
    markdown.renderToken,
    screen.getSelectionColumns,
    screen.getActiveSelectionText,
  ];
  if (required.some((method) => typeof method !== "function")) {
    throw new Error("Unsupported Pi rendering or selection API");
  }

  const frames = new WeakMap<Source, Frame>();
  function refresh(this: Assistant) {
    for (const slot of this.markdownSlots ?? []) {
      frames.delete(slot.markdown);
    }
    invalidate.call(this);
  }

  let disabled = false;
  function boxed(this: Assistant, width: number) {
    if (!disabled) {
      try {
        return renderFrame.call(this, width);
      } catch (error) {
        // Never let an incompatible private API prevent Pi from drawing.
        disabled = true;
        queueMicrotask(() => warn(error));
      }
    }
    return render.call(this, width);
  }

  function renderFrame(this: Assistant, width: number) {
    const container = this.contentContainer;
    if (!container || !Array.isArray(this.markdownSlots)) {
      throw new Error("Unsupported assistant message layout");
    }

    const children = container.children;
    for (const { kind, markdown } of this.markdownSlots) {
      if (kind === "text" && !frames.has(markdown)) {
        frames.set(markdown, new Frame(markdown, theme, copy));
      }
    }

    // Container caches the rendered children for mouse dispatch. Restore the
    // originals immediately so Pi can reuse its Markdown slots while streaming.
    container.children = children.map(
      (child) => frames.get(child as Source) ?? child,
    );
    try {
      return render.call(this, width);
    } finally {
      container.children = children;
    }
  }

  const restoreSelection = installSelection(screen);
  prototype.render = boxed;
  prototype.invalidate = refresh;
  return () => {
    restoreSelection();
    if (prototype.render === boxed) {
      prototype.render = render;
    }
    if (prototype.invalidate === refresh) {
      prototype.invalidate = invalidate;
    }
  };
}

export default function responseBox(pi: ExtensionAPI) {
  let restore: (() => void) | undefined;
  function dispose() {
    restore?.();
    restore = undefined;
  }

  pi.on("session_shutdown", dispose);
  pi.on("session_start", (_event, ctx) => {
    if (ctx.mode !== "tui") {
      return;
    }

    // A zero-height widget supplies the actual TUI instance, including CLI
    // mode overrides, without replacing the editor or footer.
    ctx.ui.setWidget("response-box", (tui, theme) => {
      dispose();
      if (tui.mode === "fullscreen") {
        const warn = (error: unknown) => {
          ctx.ui.notify(`Response boxes disabled: ${error}`, "warning");
        };
        const copy = async (text: string) => {
          try {
            await copyToClipboard(text);
            ctx.ui.notify("Copied", "info");
          } catch (error) {
            ctx.ui.notify(`Copy failed: ${error}`, "error");
          }
        };
        try {
          restore = install(tui as unknown as Screen, theme, copy, warn);
        } catch (error) {
          warn(error);
        }
      }
      return { render: () => [], invalidate() {}, dispose };
    });
  });
}
