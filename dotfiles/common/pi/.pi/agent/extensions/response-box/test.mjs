// node --experimental-transform-types test.mjs [path to Pi's pi-monorepo]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

const pi = realpathSync(
  execFileSync("which", ["pi"], { encoding: "utf8" }).trim(),
);
const root =
  process.argv[2] ?? resolve(pi, "../../lib/node_modules/pi-monorepo");
const imports = new Map([
  ["@earendil-works/pi-coding-agent", "dist/index.js"],
  [
    "@earendil-works/pi-tui",
    "node_modules/@earendil-works/pi-tui/dist/index.js",
  ],
]);
registerHooks({
  resolve(name, context, next) {
    const path = imports.get(name);
    if (path) {
      return {
        shortCircuit: true,
        url: pathToFileURL(resolve(root, path)).href,
      };
    }
    return next(name, context);
  },
});
const agent = await import("@earendil-works/pi-coding-agent");
const tui = await import("@earendil-works/pi-tui");
const { install } = await import("./index.ts");
agent.initTheme("dark", false);
const screen = Object.create(tui.TuiAltScreen.prototype);
const clipboard = [];
const original = agent.AssistantMessageComponent.prototype.render;
const { theme } = await import(
  resolve(root, "dist/modes/interactive/theme/theme.js")
);
const restore = install(
  screen,
  theme,
  (text) => clipboard.push(text),
  assert.fail,
);

function render(text, width = 32) {
  const message = new agent.AssistantMessageComponent({
    content: [{ type: "text", text }],
  });
  const lines = message.render(width);
  assert.ok(lines.every((line) => tui.visibleWidth(line) <= width));
  screen.previousScreen = lines;
  return { message, rows: lines.map(tui.stripTerminalSequences) };
}

function select(
  start = 1,
  end = screen.previousScreen.length - 1,
  from = 0,
  to = 99,
) {
  screen.selectionAnchor = { row: start, col: from };
  screen.selectionFocus = { row: end, col: to };
  return screen.getActiveSelectionText();
}

test("wraps, paragraphs and partial selections", () => {
  const text =
    "This sentence spans several rows and should end here.\n\nNext paragraph.";
  const { rows } = render(text);
  assert.match(rows[1], /Assistant/);
  assert.equal(select(), text);
  assert.equal(select(2, 3, 7, 5), "sentence spans several rows");
  assert.equal(select(3, 2, 5, 7), "sentence spans several rows");
  assert.equal(select(1, 1), undefined);
});

test("keeps literal breaks, Unicode and unbroken words", () => {
  for (const text of [
    "longlonglonglonglonglonglonglonglonglongword",
    "中文测试重复中文测试重复中文测试重复",
    "first\nsecond",
    "- a long list item containing many words that must be joined\n- another",
  ]) {
    render(text, 24);
    assert.equal(select(), text);
  }
});

test("decorations don't leak into quotes, styled text or horizontal rules", () => {
  render("> A quoted sentence that exceeds the width of the box.");
  assert.equal(
    select(),
    "A quoted sentence that exceeds the width of the box.",
  );
  render("A sentence with **bold content across multiple lines** here.");
  assert.equal(
    select(),
    "A sentence with bold content across multiple lines here.",
  );
  render("before\n\n---\n\nafter");
  assert.doesNotMatch(select(), /─/);
});

test("code indentation, click targets and native highlight bounds", () => {
  const code = "  if (true) {\n    console.log('a long line of code!');\n  }";
  const source = "```js\n" + code + "\n```";
  const { message, rows } = render(source);
  assert.equal(select(), code);
  const bounds = screen.getSelectionColumns(
    screen.previousScreen[3],
    3,
    screen.getSelectionBounds(),
  );
  assert.deepEqual(bounds, { start: 2, end: 15 });
  for (const y of [1, 2]) {
    message.handleMouse({
      type: "click",
      button: "left",
      x: 25,
      y,
      width: 32,
      height: rows.length,
    });
  }
  assert.deepEqual(clipboard, [source, code]);
});

test("resize, streaming, native fallback and unloading", () => {
  const { message } = render("First");
  const text = "New content that wraps across multiple rows.";
  message.updateContent({ content: [{ type: "text", text }] }, true);
  for (const width of [25, 80, 31]) {
    screen.previousScreen = message.render(width);
    assert.equal(select(), text);
  }
  assert.ok(!message.render(16).join("").includes("Assistant"));
  screen.previousScreen = ["  user", "  message"];
  assert.equal(select(0, 1), "  user\n  message");
  restore();
  const reload = install(screen, theme, assert.fail, assert.fail);
  assert.equal(
    message.render(32).filter((line) => line.includes("Assistant")).length,
    1,
  );
  reload();
  assert.equal(
    screen.getActiveSelectionText,
    tui.TuiAltScreen.prototype.getActiveSelectionText,
  );
  assert.equal(agent.AssistantMessageComponent.prototype.render, original);
  assert.ok(!message.render(32).join("").includes("Assistant"));
});
