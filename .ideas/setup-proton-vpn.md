---
title: "Set up Proton VPN"
status: testing
priority: medium
tags: [networking, privacy, vpn]
created: 2026-12-11
updated: 2026-12-11
---

# Set up Proton VPN

Install the Proton VPN GUI persistently on the desktop for use with a free Proton account.

- Use an opt-in NixOS program module and enable it only on the desktop.
- Preserve the existing AdGuard Home / dnscrypt-proxy configuration.
- Request separate approval before testing or switching the configuration.
- After activation, sign in through the GUI and verify connectivity, public IP, and DNS routing with the VPN connected. Existing NetworkManager DNS management is disabled, so do not assume Proton's DNS settings take effect.
- Keep credentials and session state out of the repository.

## Test result

`./scripts/nix-test` successfully built and temporarily activated source `333663f67cbb4b3328b3ef3b1bf0ca813dcf2d03`, label `test-configuration-333663f67cbb`. Proton VPN 4.16.5 is available in the active system profile; no failed system units were reported. Nothing was pushed and the boot default was not changed. GUI login, VPN connectivity, and DNS routing checks are pending.
