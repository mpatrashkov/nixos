---
title: "Add a global Pi image comparison picker"
status: testing
priority: medium
tags: [pi, images, kitty, dotfiles]
created: 2026-12-03
updated: 2026-12-03
---

Add a global agent-callable `compare_images` extension using Pi's existing Image component. Show two labeled local images, allow keyboard selection and cancellation, and return the selected path to the agent. Include a slash command for manual testing. Respect capability detection and image visibility settings; do not force graphics through tmux. Install through the existing Stow-managed global extensions directory, without NixOS activation.

## Implementation

- Installed `dotfiles/common/pi/.pi/agent/extensions/image-compare/index.ts` with a README and seven automated tests.
- Both images are stacked by default; Tab switches to a larger single preview. A/B, 1/2, or arrows highlight; Enter selects; Escape/Ctrl+C cancels.
- Uses Pi's Image component and existing non-PNG transcoder. Returns only the label and absolute path, not image bytes.
- Respects disabled images and unsupported terminal paths, including tmux's default detection. No terminal settings or NixOS configuration were changed.
- Passed strict TypeScript checking and all seven tests through Pi's real extension loader on Pi 1.5.0.
- Pending: `/reload` and an interactive visual smoke test directly in Kitty, including resize, Tab, selection, and cancellation.
