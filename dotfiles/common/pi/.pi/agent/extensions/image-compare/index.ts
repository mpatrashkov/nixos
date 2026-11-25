import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  getCapabilities,
  getImageDimensions,
  Image,
  matchesKey,
  Text,
  truncateToWidth,
} from "@earendil-works/pi-tui";
import { Type } from "typebox";

interface Option {
  label: string;
  path: string;
}

interface Preview extends Option {
  data: string;
  mimeType: string;
}

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function displayText(text: string): string {
  // Labels and paths are untrusted terminal content, not ANSI markup.
  return text.replace(/[\x00-\x1f\x7f-\x9f]/g, " ");
}

function resolveImagePath(path: string, cwd: string): string {
  let normalized = path.replace(/^@/, "");
  if (normalized === "~" || normalized.startsWith("~/")) {
    normalized = homedir() + normalized.slice(1);
  }
  return resolve(cwd, normalized);
}

async function loadPreview(option: Option, cwd: string, signal?: AbortSignal): Promise<Preview> {
  signal?.throwIfAborted();
  const path = resolveImagePath(option.path, cwd);
  const file = await open(path, "r");

  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) {
      throw new Error(`Image must be a regular file no larger than 20 MiB: ${path}`);
    }

    // A bounded read also protects against a file growing after stat().
    const buffer = Buffer.alloc(Math.min(stat.size + 1, MAX_IMAGE_BYTES + 1));
    let size = 0;
    while (size < buffer.length) {
      signal?.throwIfAborted();
      const result = await file.read(buffer, size, buffer.length - size, null);
      if (result.bytesRead === 0) {
        break;
      }
      size += result.bytesRead;
    }
    if (size > MAX_IMAGE_BYTES) {
      throw new Error(`Image exceeds 20 MiB: ${path}`);
    }

    const data = buffer.subarray(0, size).toString("base64");
    for (const mimeType of ["image/png", "image/jpeg", "image/gif", "image/webp"]) {
      const dimensions = getImageDimensions(data, mimeType);
      if (dimensions && dimensions.widthPx > 0 && dimensions.heightPx > 0) {
        return { ...option, path, data, mimeType };
      }
    }
    throw new Error(`Unsupported or invalid image (use PNG, JPEG, GIF, or WebP): ${path}`);
  } finally {
    await file.close();
  }
}

async function pickImages(
  pi: ExtensionAPI,
  ctx: ExtensionContext,
  question: string,
  options: Option[],
  signal?: AbortSignal,
): Promise<Option | null> {
  if (ctx.mode !== "tui") {
    throw new Error("compare_images requires interactive Pi terminal mode.");
  }
  if (options.length !== 2) {
    throw new Error("compare_images requires exactly two image options.");
  }
  if (pi.getSettings().terminal?.showImages === false) {
    throw new Error("Image previews are disabled. Enable terminal.showImages in Pi settings.");
  }
  if (!getCapabilities().images) {
    throw new Error(
      "Pi has no supported inline-image protocol on this terminal path. " +
      "Run Pi directly in Kitty (outside tmux) for reliable previews. " +
      "Do not force terminal.images unless the whole terminal path supports it.",
    );
  }

  const previews = await Promise.all(options.map((option) => loadPreview(option, ctx.cwd, signal)));
  signal?.throwIfAborted();

  const selectedIndex = await ctx.ui.custom<number | null>((tui, theme, keybindings, done) => {
    let selected = 0;
    let singleView = false;
    let images: Image[] = [];
    let layoutKey = "";
    let closed = false;

    const finish = (index: number | null) => {
      if (closed) {
        return;
      }
      closed = true;
      signal?.removeEventListener("abort", onAbort);
      done(index);
    };
    const onAbort = () => finish(null);
    signal?.addEventListener("abort", onAbort, { once: true });

    return {
      render(width: number): string[] {
        const rows = tui.terminal.rows;
        const height = Math.max(1, Math.floor((rows - 12) / (singleView ? 1 : 2)));
        const nextLayoutKey = `${width}:${height}:${singleView}`;
        if (nextLayoutKey !== layoutKey) {
          layoutKey = nextLayoutKey;
          images = previews.map((preview) => new Image(
            preview.data,
            preview.mimeType,
            { fallbackColor: (text) => theme.fg("warning", text) },
            {
              filename: displayText(preview.path),
              maxWidthCells: Math.max(1, width - 2),
              maxHeightCells: height,
            },
          ));
        }

        const line = (text: string) => truncateToWidth(text, width);
        const lines = [line(theme.fg("accent", displayText(question)))];
        for (let index = 0; index < previews.length; index += 1) {
          if (singleView && index !== selected) {
            continue;
          }
          const preview = previews[index];
          const label = `${index === selected ? ">" : " "} ${index === 0 ? "A" : "B"} — ${displayText(preview.label)}`;
          lines.push(line(theme.fg(index === selected ? "accent" : "muted", label)));
          lines.push(...images[index].render(width));
          lines.push(line(theme.fg("dim", displayText(preview.path))));
        }
        lines.push(line(theme.fg("muted", `Highlighted: ${selected === 0 ? "A" : "B"} — ${displayText(previews[selected].label)}`)));
        lines.push(line(theme.fg("dim", "A/B or arrows: highlight · Tab: both/large view")));
        lines.push(line(theme.fg("dim", "Enter: choose · Escape: cancel")));
        return lines;
      },
      handleInput(data: string): void {
        if (keybindings.matches(data, "tui.select.cancel") || matchesKey(data, "ctrl+c")) {
          finish(null);
          return;
        }
        if (keybindings.matches(data, "tui.select.confirm")) {
          finish(selected);
          return;
        }
        if (data.toLowerCase() === "a" || data === "1") {
          selected = 0;
        } else if (data.toLowerCase() === "b" || data === "2") {
          selected = 1;
        } else if (
          keybindings.matches(data, "tui.select.up") ||
          keybindings.matches(data, "tui.select.down") ||
          matchesKey(data, "left") || matchesKey(data, "right")
        ) {
          selected = 1 - selected;
        } else if (matchesKey(data, "tab")) {
          singleView = !singleView;
        } else {
          return;
        }
        tui.requestRender();
      },
      invalidate(): void {
        for (const image of images) {
          image.invalidate();
        }
      },
      dispose(): void {
        closed = true;
        signal?.removeEventListener("abort", onAbort);
      },
    };
  }, { blocked: { kind: "question", message: displayText(question) } });

  if (selectedIndex === null || selectedIndex === undefined || signal?.aborted) {
    return null;
  }
  const { label, path } = previews[selectedIndex];
  return { label, path };
}

export default function imageCompare(pi: ExtensionAPI) {
  pi.registerTool({
    name: "compare_images",
    label: "Compare images",
    description: "Show two labeled local images in the terminal and ask the user to choose. Supports PNG, JPEG, GIF, WebP up to 20 MiB each. Returns the chosen label and absolute path, or cancellation. Does not generate images.",
    promptSnippet: "Show two image variants and let the user choose visually",
    promptGuidelines: [
      "Use compare_images when asking the user to choose between two visual variants. Generate or capture both images first, then pass their local paths and clear labels. Never treat cancellation as a choice.",
    ],
    exposure: "model-only",
    executionMode: "sequential",
    parameters: Type.Object({
      question: Type.String({ minLength: 1, maxLength: 500 }),
      options: Type.Array(Type.Object({
        label: Type.String({ minLength: 1, maxLength: 200 }),
        path: Type.String({ minLength: 1, maxLength: 4096 }),
      }), { minItems: 2, maxItems: 2 }),
    }),
    async execute(_id, params, signal, _onUpdate, ctx) {
      const selected = await pickImages(pi, ctx, params.question, params.options, signal);
      return {
        content: [{ type: "text", text: selected
          ? `User selected ${JSON.stringify(selected)}.`
          : "User cancelled the image comparison. No option was selected." }],
        details: { question: params.question, selected, cancelled: selected === null },
      };
    },
    renderCall(args, theme) {
      return new Text(theme.fg("toolTitle", `Compare images: ${displayText(args.question ?? "")}`), 0, 0);
    },
  });

  pi.registerCommand("compare-images", {
    description: 'Compare two local images: /compare-images ["path A.png", "path B.png"]',
    async handler(args, ctx) {
      try {
        const paths: unknown = JSON.parse(args);
        if (!Array.isArray(paths) || paths.length !== 2 || paths.some((path) => typeof path !== "string")) {
          throw new Error('Usage: /compare-images ["path A.png", "path B.png"]');
        }
        const selected = await pickImages(pi, ctx, "Which image do you prefer?", [
          { label: "Version A", path: paths[0] },
          { label: "Version B", path: paths[1] },
        ]);
        ctx.ui.notify(selected ? `Selected: ${displayText(selected.path)}` : "Comparison cancelled", "info");
      } catch (error) {
        ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
      }
    },
  });
}
