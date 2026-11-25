# Image comparison for Pi

Global extension exposing the agent-callable `compare_images` tool and the manual
`/compare-images` command. No extra dependencies or core Pi patches required.

## Enable

Run `/reload` in Pi, or start a new session. This directory is already inside the
Stow-managed `~/.pi/agent/extensions/` directory.

Run Pi directly in Kitty for reliable previews. Pi intentionally disables automatic
image detection inside tmux; this extension respects that decision and does not
change settings or emit its own graphics escape sequences. Forcing a graphics
protocol is not enough to make an unsupported multiplexer path work.

Pi's default `terminal.showImages: true` and `terminal.images: "auto"` are sufficient
in directly connected Kitty. If display was disabled, enable it in `/settings` or
Pi's settings JSON. The picker reports a clear error if images are unavailable.

## Agent use

Ask, for example:

> Render both lighting variants and let me choose using compare_images.

The agent must generate or capture the image files first. The tool takes:

```json
{
  "question": "Which lighting do you prefer?",
  "options": [
    { "label": "Softer lighting", "path": "renders/a.png" },
    { "label": "Stronger contrast", "path": "renders/b.png" }
  ]
}
```

Exactly two options are supported. Files can be PNG, JPEG, GIF, or WebP, up to
20 MiB each. Pi's built-in renderer transcodes non-PNG formats for Kitty.
Relative paths resolve against the session working directory; absolute paths,
`~/` paths, spaces, and a leading `@` are supported.

The tool returns only the selected label and absolute path, or explicit
cancellation. Image bytes stay out of tool results and model context. It does not
create images, modify the chosen file, or interpret cancellation as approval.

## Manual use

Pass a JSON array, including the brackets and quotes:

```text
/compare-images ["renders/a.png", "renders/b.png"]
```

This opens the same picker without a model call and reports the selection in a
notification. It does not send that manual selection to the agent.

## Controls

- Both images are initially shown vertically, sized to the terminal height.
- **A/B**, **1/2**, or **arrows** highlight an option.
- **Tab** toggles both-image view and a larger view of the highlighted image.
- **Enter** confirms the highlighted option.
- **Escape** or **Ctrl+C** cancels.
- Pi's configured selection up/down, confirm, and cancel bindings also work.

This version intentionally uses stacked previews rather than side-by-side
terminal graphics. Each image is rendered through Pi's existing `Image` component,
so Pi retains control over graphics placement and cleanup.

## Tests

With Node available, point `PI_PACKAGE_ROOT` at the installed `pi-monorepo` package:

```sh
PI_PACKAGE_ROOT=/path/to/pi-monorepo node --test ~/.pi/agent/extensions/image-compare/test.mjs
```

The tests load the extension through Pi's own loader and simulate the picker without
writing escape sequences to your terminal. Actual terminal graphics still need a
manual smoke test in Kitty after `/reload`, including Tab, resizing, and cancellation.
