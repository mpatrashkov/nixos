# Findings

## 2026-10-09 — build v1.1.0

- Added `pi-src` flake input (`github:earendil-works/pi/v1.1.0`). `nix flake lock`
  locked it to rev `abe508e1b89912adde45528136c3221eb69acdd7`, narHash
  `sha256-lwjspkMGrW+8Fl/yBEDEFsHZJA57OKOhmVQmi6zfej4=` (matches the prefetched hash).
- Overriding nixpkgs' `pi-coding-agent` (1.0.3 recipe) with the new src, npmDeps,
  modelData and preConfigure built cleanly on the first try. No hash mismatches,
  and the upstream `postInstall` didn't need changes.
- The derivation's versionCheckHook passed, and `pi --version` → `1.1.0`.
- Output: `/nix/store/yjc1hn690iwr9rl6ij4ragvlxry6431h-pi-coding-agent-1.1.0`.

## 2026-10-09 — `./scripts/nix-test`

- The build succeeded and `pi-coding-agent 1.1.0` was added. After activation,
  `/run/current-system/sw/bin/pi --version` → `1.1.0`.
- Activation exited with status 4 because of two failures that have nothing to do with pi:
  - `libvirtd.service`: "TPM key integrity check failed" (status 243/CREDENTIALS).
    It also fails on the current boot (libvirt 12.4.0), so the problem predates this change.
  - `systemd-machined.socket`: "Socket service systemd-machined.service already
    active, refusing". This is a transient activation race during the systemd 261.1 → 261.3 bump.
- The large closure diff (systemd, qt, vscode, …) happened because the running system
  was built from an older lock than HEAD. It isn't caused by this change.

## 2026-12-14 — build v1.9.0

- Preserved the user's `flake.nix` v1.9.0 edit and updated only `pi-src` in the
  lockfile to `1a6ac0bd5f435e21e35f1f9314ac24765664820d`.
- Refreshed npm dependency and pi-ai model-data tarball hashes in `ai.nix`.
- Upstream now includes development app workspaces `apps/p2` and `apps/p4`.
  Extended the existing unused-workspace symlink cleanup to remove their dangling
  links; the runtime workspace copies remain unchanged.
- One build attempt reported corrupted npm cached tarballs; an unchanged retry
  succeeded. No permissions or Nix store contents were manually modified.
- Package build and version check passed. Explicit `pi --version` reports 1.9.0;
  CLI help and SDK imports for `createAgentSession`, `DefaultResourceLoader`, and
  `SessionManager` passed. Nix formatting and full NixOS system derivation
  evaluation passed (existing xorg/gemini-cli warnings remain).
- Output: `/nix/store/gf0kiyrnrdic9fb5hqvz0jidx4cspi74-pi-coding-agent-1.9.0`.
- No model calls, extension updates, publication, or activation performed.
  Interactive extension/subagent behavior remains untested. Awaiting separate
  NixOS Action approval.

## 2026-12-14 — v1.9.0 test activation

- User selected test; `./scripts/nix-test` completed successfully.
- Captured source: `8bcf0b0f2616ecc0e1d705eda628d8124e838a8f`.
- Active label: `test-configuration-8bcf0b0f2616`.
- `/run/current-system/sw/bin/pi --version` reports 1.9.0; no failed systemd units.
- Closure comparison shows Pi 1.5.0 → 1.9.0 (+87.1 MiB), with no other package
  version changes. Nothing pushed or made the boot default.
- Restart Pi to use the upgraded executable; interactive extension/subagent
  behavior remains untested.
