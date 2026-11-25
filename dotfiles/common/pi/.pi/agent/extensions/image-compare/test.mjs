// Run with PI_PACKAGE_ROOT pointing at the installed pi-monorepo package.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, truncate } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = process.env.PI_PACKAGE_ROOT;
assert.ok(root, "Set PI_PACKAGE_ROOT to the installed pi-monorepo package directory");
const { loadExtensions } = await import(pathToFileURL(join(root, "dist/core/extensions/loader.js")));
const tui = await import(pathToFileURL(join(root, "node_modules/@earendil-works/pi-tui/dist/index.js")));
const { isImageLine } = await import(pathToFileURL(join(root, "node_modules/@earendil-works/pi-tui/dist/terminal-image.js")));
const loaded = await loadExtensions([fileURLToPath(new URL("index.ts", import.meta.url))], process.cwd());
assert.deepEqual(loaded.errors, []);
const extension = loaded.extensions[0];
const tool = extension.tools.get("compare_images").definition;
let settings = {};
loaded.runtime.getSettings = () => settings;

const directory = await mkdtemp(join(tmpdir(), "pi-image-compare-test-"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
await writeFile(join(directory, "a.png"), png);
await writeFile(join(directory, "b.png"), png);
const params = {
  question: "Which version?",
  options: [{ label: "Soft", path: "@a.png" }, { label: "Bold", path: "b.png" }],
};

function context(interact = (component) => component.handleInput("\r")) {
  return {
    mode: "tui",
    cwd: directory,
    ui: {
      async custom(factory, options) {
        assert.equal(options.blocked.kind, "question");
        let component;
        let resolveResult;
        const result = new Promise((resolve) => { resolveResult = resolve; });
        component = factory(
          { terminal: { rows: 40 }, requestRender() {} },
          { fg: (_color, text) => text },
          { matches: (data, action) => {
            const keys = {
              "tui.select.confirm": "\r",
              "tui.select.cancel": "\x1b",
              "tui.select.up": "\x1b[A",
              "tui.select.down": "\x1b[B",
            };
            return data === keys[action];
          } },
          resolveResult,
        );
        interact(component);
        try {
          return await result;
        } finally {
          component.dispose();
        }
      },
    },
  };
}

try {
  tui.setCapabilities({ images: "kitty", trueColor: true, hyperlinks: true });

  await test("loads through Pi's real extension loader", () => {
    assert.equal(tool.executionMode, "sequential");
    assert.equal(tool.exposure, "model-only");
    assert.ok(extension.commands.has("compare-images"));
  });

  await test("renders both images, resizes, toggles large view, and selects B", async () => {
    const result = await tool.execute("test", params, undefined, undefined, context((component) => {
      const both = component.render(80);
      assert.equal(both.filter(isImageLine).length, 2);
      assert.ok(both.length < 40);
      assert.ok(both.some((line) => line.includes("A — Soft")));
      component.handleInput("b");
      component.handleInput("\t");
      assert.equal(component.render(80).filter(isImageLine).length, 1);
      component.invalidate();
      const narrow = component.render(16);
      for (const line of narrow) {
        if (!isImageLine(line)) {
          assert.ok(tui.visibleWidth(line) <= 16);
        }
      }
      component.handleInput("\r");
    }));
    assert.deepEqual(result.details.selected, { label: "Bold", path: join(directory, "b.png") });
    assert.equal(result.details.cancelled, false);
    assert.ok(!JSON.stringify(result).includes(png.toString("base64")));
  });

  await test("arrows highlight and Enter confirms", async () => {
    const result = await tool.execute("test", params, undefined, undefined, context((component) => {
      component.handleInput("\x1b[B");
      component.handleInput("\r");
    }));
    assert.equal(result.details.selected.label, "Bold");
  });

  await test("Escape cancels without choosing the default", async () => {
    const result = await tool.execute("test", params, undefined, undefined, context((component) => {
      component.handleInput("\x1b");
    }));
    assert.equal(result.details.selected, null);
    assert.equal(result.details.cancelled, true);
  });

  await test("abort while picker is open closes it", async () => {
    const controller = new AbortController();
    const result = await tool.execute("test", params, controller.signal, undefined, context(() => controller.abort()));
    assert.equal(result.details.cancelled, true);
  });

  await test("rejects non-TUI modes and unsupported terminal paths", async () => {
    await assert.rejects(tool.execute("test", params, undefined, undefined, { mode: "rpc" }), /interactive/);
    tui.setCapabilities({ images: null, trueColor: true, hyperlinks: true });
    await assert.rejects(tool.execute("test", params, undefined, undefined, context()), /outside tmux/);
    tui.setCapabilities({ images: "kitty", trueColor: true, hyperlinks: true });
    settings = { terminal: { showImages: false } };
    await assert.rejects(tool.execute("test", params, undefined, undefined, context()), /disabled/);
    settings = {};
  });

  await test("rejects missing, invalid, oversized files and pre-aborted calls", async () => {
    const badParams = (path) => ({ ...params, options: [params.options[0], { label: "Bad", path }] });
    await assert.rejects(tool.execute("test", badParams("missing.png"), undefined, undefined, context()), /ENOENT/);
    await writeFile(join(directory, "invalid.png"), "not an image");
    await assert.rejects(tool.execute("test", badParams("invalid.png"), undefined, undefined, context()), /Unsupported/);
    await writeFile(join(directory, "huge.png"), "");
    await truncate(join(directory, "huge.png"), 21 * 1024 * 1024);
    await assert.rejects(tool.execute("test", badParams("huge.png"), undefined, undefined, context()), /20 MiB/);
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(tool.execute("test", params, controller.signal, undefined, context()), /abort/i);
  });
} finally {
  await rm(directory, { recursive: true, force: true });
}
