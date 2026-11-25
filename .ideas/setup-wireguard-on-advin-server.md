---
title: "Set up WireGuard on Advin server"
status: testing
priority: medium
tags: [networking, privacy, vpn, wireguard]
created: 2026-12-11
updated: 2026-12-11
---

# Set up WireGuard on Advin server

Use the user's Germany-based Advin server as a VPN exit for the NixOS desktop, prioritizing throughput and a German public IP.

## Setup progress

- Connected using `ssh advin`: root on Ubuntu 26.04.1 LTS, UFW active.
- Installed WireGuard tools and enabled `wg-quick@wg0` at boot on UDP 51820.
- Added persistent IPv4/IPv6 forwarding, subnet-scoped NAT and UFW forwarding rules; preserved existing SSH/service rules and backed up UFW files.
- Server IPv6 internet connectivity and a fresh SSH connection passed. IP-country lookup returned Germany (`DE`).
- Generated the desktop private key locally outside the repository with restrictive permissions.
- Prepared an opt-in NixOS NetworkManager profile, enabled only on the desktop with autoconnect disabled. Nix evaluation/assertions, formatting, and offline NetworkManager parsing passed.
- Approved `./scripts/nix-test` built and temporarily activated label `test-configuration-c1522df4d874`; no push or boot-default change.
- Live handshake passed. Public IPv4 was `207.241.172.104`, IPv6 was `2602:fb54:1800::3b`; internet routes and checked DNS upstream routes used `wg-advin`. DNS resolution succeeded and no failed services were reported.
- Rough single-connection 20 MB Cloudflare download: direct ~519 Mbps, VPN ~226 Mbps. Too short to establish sustained throughput. First direct attempt had a transient DNS timeout after disconnect; resolution subsequently recovered. Comparison used a fixed CDN IP to exclude DNS latency.
- VPN disconnected after tests; profile remains available in the temporary configuration. Permanent switch not approved.
- Operational details: `docs/advin-wireguard.md`.
- Actual WireGuard handshake confirms UDP reachability through provider-side filtering.

## Requirements

- Inspect the server before making changes; preserve SSH access and existing services.
- Keep private keys and credentials outside the repository and chat.
- Configure server forwarding, VPN access, and appropriate egress NAT after inspecting its networking.
- Make desktop connection selectable rather than always-on unless requested otherwise.
- Account for existing AdGuard Home / dnscrypt-proxy DNS and IPv6 when verifying tunnel routing.
- Follow separate NixOS test/switch approval for any NixOS configuration changes.
