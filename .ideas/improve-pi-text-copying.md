---
title: "Improve Pi text copying"
status: testing
priority: medium
tags: [pi, clipboard, terminal]
created: 2026-12-18
updated: 2026-12-18
---

Copy excerpts from Pi responses without terminal padding or visual line breaks, preserving meaningful newlines and code indentation.

Implemented `dotfiles/common/pi/.pi/agent/extensions/response-box/` for Pi 1.9.0 fullscreen. Uses private rendering and selection methods; rerun `node --experimental-transform-types ~/.pi/agent/extensions/response-box/test.mjs` after updates. Strict TypeScript checks and five integration tests passed. A pseudo-terminal smoke test verified drag selection, the code copy button, reload, and regular-mode fallback. Pending a user check in Kitty/tmux.
