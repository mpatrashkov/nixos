---
title: "Update Pi to 1.9.0"
status: testing
priority: medium
tags: [pi, ai, packages, nixos]
created: 2026-12-14
updated: 2026-12-14
---

Updated the existing Pi harness override from 1.5.0 to 1.9.0, preserving the user's source pin edit. Refreshed only `pi-src` and the matching npm/model-data hashes. Removed dangling development-app workspace links introduced upstream.

Package build, `pi --version` (1.9.0), CLI help, SDK export imports, and NixOS system derivation evaluation passed. See `.experiments/install-pi-coding-agent/findings.md` for details. User approved test activation. `./scripts/nix-test` succeeded for source `8bcf0b0f2616ecc0e1d705eda628d8124e838a8f`, label `test-configuration-8bcf0b0f2616`. Active system Pi reports 1.9.0 and no systemd units are failed. Nothing published or made the boot default. Interactive extension/subagent behavior has not been tested.
