import {
  stripTerminalSequences,
  visibleWidth,
  wrapTextWithAnsi,
} from "@earendil-works/pi-tui";

// Pi flattens components to strings before hit testing. Distinct, equivalent
// SGR resets on the left border carry row semantics through scrolling without
// a global text lookup (identical lines may wrap differently).
export const tags = {
  decoration: "\x1b[0;0;0m",
  hard: "\x1b[0;0;0;0m",
  space: "\x1b[0;0;0;0;0m",
  tight: "\x1b[0;0;0;0;0;0m",
};

// Tag before list and quote renderers add their continuation margins. The
// frame moves the tag to the border and drops those artificial margins.
export function wrapLine(line: string, width: number): string[] {
  const parts = wrapTextWithAnsi(line, width);
  if (parts.length === 1) {
    return parts;
  }

  const source = stripTerminalSequences(line);
  let offset = 0;
  return parts.map((part, index) => {
    const text = stripTerminalSequences(part);
    const start = source.indexOf(text, offset);
    const gap = source.slice(offset, start);
    offset = start + text.length;
    if (index === 0 || start < 0 || gap.includes("\n")) {
      return part;
    }

    return (gap.length ? tags.space : tags.tight) + part;
  });
}

type Range = { start: number; end: number };
type Row = { join: string; skip: boolean };

function contentRange(line: string, range: Range, rows?: Row[]): Range {
  const marker = line.lastIndexOf("\x1b[0;0;0");
  const kind =
    marker < 0
      ? undefined
      : Object.values(tags).find((tag) => line.startsWith(tag, marker));
  if (!kind) {
    rows?.push({ join: "\n", skip: false });
    return range;
  }

  if (kind === tags.decoration) {
    rows?.push({ join: "", skip: true });
    return { start: 0, end: 0 };
  }

  // Wrapped list items and block quotes have extra layout before the tag.
  const prefix = stripTerminalSequences(line.slice(0, marker));
  if (!prefix.startsWith("│ ")) {
    rows?.push({ join: "\n", skip: false });
    return range;
  }
  const left = visibleWidth(prefix);
  const body = stripTerminalSequences(line.slice(marker))
    .replace(/ │\s*$/u, "")
    .trimEnd();
  const start = Math.max(left, range.start);
  const end = Math.min(range.end, left + visibleWidth(body));
  let join = "\n";
  if (kind === tags.space) {
    join = " ";
  } else if (kind === tags.tight) {
    join = "";
  }

  rows?.push({ join, skip: body.length > 0 && end <= start });
  return { start, end: Math.max(start, end) };
}

export interface Screen {
  getSelectionColumns(line: string, ...args: unknown[]): Range;
  getActiveSelectionText(): string | undefined;
}

export function installSelection(screen: Screen) {
  const columns = screen.getSelectionColumns;
  const extract = screen.getActiveSelectionText;
  let recording: Row[] | undefined;

  // Both highlighting and clipboard extraction ask for the same bounds.
  function select(this: Screen, line: string, ...args: unknown[]) {
    return contentRange(line, columns.call(this, line, ...args), recording);
  }

  function copy(this: Screen) {
    const rows: Row[] = [];
    recording = rows;
    let text;
    try {
      text = extract.call(this);
    } finally {
      recording = undefined;
    }

    const parts = text?.split("\n");
    if (!parts || parts.length !== rows.length) {
      return text;
    }

    const result: string[] = [];
    for (const [index, row] of rows.entries()) {
      if (row.skip) {
        continue;
      }
      if (result.length) {
        result.push(row.join);
      }
      result.push(parts[index]);
    }
    return result.join("") || undefined;
  }

  screen.getSelectionColumns = select;
  screen.getActiveSelectionText = copy;
  return () => {
    if (screen.getSelectionColumns === select) {
      screen.getSelectionColumns = columns;
    }
    if (screen.getActiveSelectionText === copy) {
      screen.getActiveSelectionText = extract;
    }
  };
}
