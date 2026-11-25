---
title: "Monitor brightness control"
status: testing
priority: medium
tags: [gnome, monitors, brightness, ddc, nixos]
created: 2026-11-05
updated: 2026-11-25
---

## Goal

Explore convenient brightness control for the external monitors, then implement the selected approach in a new JJ change after explicit plan review.

## Read-only findings

- GNOME Wayland; connected displays identify as Dell U2723QE and Dell S2722QC.
- No devices under `/sys/class/backlight`; laptop-style brightness tools alone are not the appropriate hardware interface.
- `i2c-dev` is configured in `hosts/desktop/configuration.nix`, and user `miro` belongs to `i2c`, but current `/dev/i2c-*` nodes are root-only. Non-root DDC access needs appropriate NixOS-managed device permissions.
- Neither `ddcutil` nor `brightnessctl` is currently on PATH. Monitor DDC/CI support and transport have not been tested.
- Options: GNOME DDC brightness extension (verify GNOME 50 compatibility), standalone DDC GUI such as ddcui, or ddcutil plus custom shortcuts/presets. Software dimming is a fallback, not hardware brightness control, and must support GNOME Wayland.
- Existing GNOME preview work in `@` and tmux work in its child must be preserved. Do not create the requested JJ change until an exact implementation plan is approved.

## Selected direction

User selected a custom TypeScript GNOME extension with independent monitor controls in a new repository at `/home/miro/dev/gnome-monitor-brightness-control`, initialized as colocated JJ + Git. Use devenv conventions from their other repositories. Existing extension research is retained as context only. The exact implementation plan was approved and local implementation is complete; live UI/hardware validation remains pending.

## Extension research (2026-11-05)

Checked live extensions.gnome.org metadata, upstream READMEs, and released extension ZIP source in memory. These are advertised compatibility and source findings, not runtime verification.

- **Brightness control using ddcutil**, daitj: live v59 supports GNOME 50; pinned nixpkgs already provides v59 for 50 as `gnomeExtensions.brightness-control-using-ddcutil`. Released source builds named per-monitor sliders, calls `setvcp` with a specific bus, and supports either a panel menu or Quick Settings. Optional All slider can remain disabled. Direct ddcutil dependency; no extra daemon. Best first candidate. Upstream documents detection stalls on some hardware and dock/daisy-chain caveats. https://extensions.gnome.org/extension/2645/brightness-control-using-ddcutil/ ; https://github.com/daitj/gnome-display-brightness-ddcutil
- **Display Adjustment**: live v12 supports GNOME 46–51; pinned nixpkgs has v11 with 50 support as `gnomeExtensions.displays-adjustments`. Released code creates separate brightness and contrast Quick Settings sliders per display. Requires a session D-Bus `ddcutil-service`; pinned nixpkgs packages service v1.0.15, but its activation/integration must be checked. More integration work; upstream claims improved responsiveness over CLI invocation. https://extensions.gnome.org/extension/7308/displays-adjustments/ ; https://gitlab.com/w8jcik/display-adjustment
- **DDC Brightness Controller**, lucasoskorep: live v2 supports GNOME 50/51; pinned nixpkgs has v1 for 50 as `gnomeExtensions.ddc-brightness-controller`. Released code creates separate sliders in its own panel menu; linking can be disabled. README documents active-screen shortcuts; Quick Settings integration is a future feature. Direct ddcutil, newer/smaller track record. https://extensions.gnome.org/extension/10312/ddc-brightness-controller/ ; https://github.com/lucasoskorep/ddc-brightness-control
- **MonitorControl – Brightness and Volume**: live v3 supports GNOME 50 and matches pinned nixpkgs, despite README still claiming 45–49. Released code creates one shared brightness slider and applies writes across monitor buses. Does not meet the independent-slider requirement; also adds unrelated volume behavior. https://extensions.gnome.org/extension/9665/monitorcontrol-brightness-and-volume/
- Older **Control monitor brightness and volume with ddcutil** is only listed through GNOME 49 in pinned nixpkgs; **Monitor DDC Brightness/Contrast** only through 48. Not preferred for this GNOME 50 setup.

## Local trial follow-up (2026-11-25)

User selected local trial before permanent packaging. Follow-up plan `.plans/monitor-brightness-local-trial.md` approved at SHA-256 `39c40e3ae87ed0fe6713805cfaa7c217fb30863b799cb8d5da41ad641960b60e`. This explicitly permits limited host prerequisite changes in the current flake change; extension source remains in its separate repository.

- Added desktop `ddcutil` and `hardware.i2c.enable`, replacing redundant explicit `i2c-dev` loading with the standard module's group/seat access rules.
- Preserved the existing declared miro `i2c` membership; the current login still lacks this group and device nodes remain root-only until approved activation/session refresh.
- Added the trial UUID to GNOME's locked enabled-extension list, without installing it. Later approved installation can automatically load the extension on fresh login and issue DDC detection/reads.
- Trial instructions: `docs/monitor-brightness-local-trial.md`.
- Validation: Nix formatting and `git diff --check` passed. Desktop evaluation confirmed ddcutil, I²C enablement/group, miro membership, module loading, trial UUID, and the generated 0660 group/uaccess rule. Existing ZIP metadata/layout matches the UUID and GNOME 50; fresh hardware-free candidate tests remain required before installation. No activation, installation, real DDC command, or brightness write performed.
- User approved temporary NixOS test activation; `./scripts/nix-test` succeeded for source `9b461f5fec5ce3f421bef300f169c02e6c7c3a3d`, label `test-configuration-9b461f5fec5c`. `/run/current-system` points at the test; the persistent system profile remains the prior `nvim-changes` generation. No publication or boot-default change.
- After activation and relogin, existing device nodes still needed their new rule applied. User explicitly approved a targeted departure from the no-trigger plan and ran `sudo udevadm trigger --action=change --subsystem-match=i2c-dev` plus settle. Devices now have root:i2c 0660 permissions and a local-seat read/write ACL for miro; no manual chmod or sudo DDC commands used.
- With separate hardware-query approval, bounded normal-user discovery detected Dell U2723QE on bus 10 (card1-DP-8) and Dell S2722QC on bus 11 (card1-DP-9). Sequential `getvcp 10 --brief` reads both succeeded: raw current 75, maximum 100 (75%). Bus routes are current-session only. No brightness writes performed.
- User approved proceeding with validation/local installation after successful hardware reads. Fresh `devenv test` passed all 24 tests, strict type/lint/format checks, GJS fake-process tests, and ZIP packaging. No conflicting UUID installation or global user-extension disable policy was found. `gnome-extensions install` succeeded and installed metadata was verified; the running Shell's subsequent info query does not yet discover the new UUID. Awaiting fresh login for automatic loading via the declared enabled list and live UI inspection.
- After fresh login, the user saw both sliders at 75% and confirmed both independent controls work. This verifies the original local candidate's UI and hardware brightness writes; reconnect/lifecycle/error recovery remain untested.

## Nix package and diagnostics follow-up (2026-11-25)

User requested a Nix package supplying ddcutil plus runtime access validation, without a NixOS module or group assignment. Approved extension-local plan `.plans/nix-package-and-access-diagnostics.md`, SHA-256 `c40092f3444602aff3a44ce871d8f535de989f7b00f5d60a4c61628f3c5a2a24`.

- Implemented standalone flake/lock and callPackage expression, fixed-output pnpm dependencies, compiled runtime files, and absolute ddcutil store path. Portable ZIP keeps PATH lookup.
- Added asynchronous effective-access metadata diagnostics with ACL support, missing/all-blocked distinction, partial/unknown access fallback, cancellation, and refresh recovery. No group requirement or automatic permission changes.
- `devenv test` passes 33 unit tests plus GJS filesystem/subprocess fixtures, checks, and packaging. `nix build` and `nix flake check` pass, including installed-layout and runtime-closure checks: ddcutil present; Node/pnpm absent.
- This follow-up changed only extension project files and this tracking record. No host configuration changes, activation, replacement of the installed candidate, hardware commands, or publication. New package/diagnostics await separately approved runtime deployment. Source publication/license selection remain deferred.

## Sliders-only UI follow-up (2026-11-25)

User requested removing the submenu and agreed to sliders only, deduplicated setup/discovery notifications, and startup/topology discovery without polling. Approved extension-local `.plans/sliders-only-ui.md`, SHA-256 `fc9f6dcc0ce420671ff01e41dfa78f071cdb93264d7a84f762d9ce0917989d47`.

- Removed the tile/submenu/manual refresh; retained Pending/Failed/Unavailable labels and marked mock sliders explicitly.
- Added explicit discovery-error snapshots and tested per-session notification deduplication, successful reset, and stale-cancellation suppression.
- `devenv test` passes 40 unit tests plus hardware-free GJS checks, type/lint/format, packaging, and Nix formatting. Nix build and flake checks (including runtime closure) pass.
- The installed candidate remains unchanged; live rendering/notification validation requires separate deployment approval. No host changes, hardware commands, activation or publication in this follow-up.

## Original implementation checkpoint

Implementation plan: `.plans/custom-monitor-brightness-extension.md`, approved SHA-256 `95cf06e0f9d80e954d46e1067f429a60e4133104d4dadffb9b6792ca4170f27b`. Implementation completed in the new repository's JJ change `qltyyoou` (`Develop per-monitor GNOME brightness extension`). `devenv test` passes with 24 unit tests, GJS fake-child subprocess timeout/cancellation tests, strict type checking, lint/format checks, and ZIP packaging. Output: `/home/miro/dev/gnome-monitor-brightness-control/dist/monitor-brightness-control@miro.local.shell-extension.zip`. Project details are recorded in `README.md` and `IMPLEMENTATION.md`. No runtime install/enable, real DDC command, host permission change, NixOS activation, or publication occurred. Initial custom scope: independent named Quick Settings brightness sliders using asynchronous ddcutil; no volume, contrast, or linked controls. Hardware DDC/CI access remains unverified. Live extension installation, hardware brightness writes, NixOS integration/test/switch, and publication require separate explicit permission. Do not create a brightness change in the flake repository.
