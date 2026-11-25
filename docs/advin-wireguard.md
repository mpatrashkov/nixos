# Advin WireGuard VPN

## Server

- SSH: `ssh advin` (Ubuntu, root access).
- Endpoint: `207.241.172.104:51820/udp`.
- Service: `wg-quick@wg0`, enabled at boot.
- Server addresses: `10.77.0.1/24`, `fd84:ad71:6e01::1/64`.
- Desktop addresses: `10.77.0.2/24`, `fd84:ad71:6e01::2/64`.
- Keys and tunnel configuration: `/etc/wireguard/`, root-only.
- IPv4/IPv6 forwarding: `/etc/sysctl.d/90-wireguard-forwarding.conf`.
- Egress NAT: dedicated subnet-scoped MASQUERADE rules in `/etc/ufw/before.rules` and `/etc/ufw/before6.rules`.
- UFW permits UDP 51820 and forwarding from these tunnel subnets on `wg0` to `eth0`; existing SSH/web/service rules are preserved.
- Pre-change firewall backup: `/root/wireguard-setup-backup-20261211-182857/`.

An ipinfo country lookup returned `DE` during setup. Individual sites may classify the datacenter IP differently or block it.

## Desktop

`nixos-modules/services/advin-vpn.nix` declares the desktop-only NetworkManager profile **Advin Germany**, interface `wg-advin`. Autoconnect is disabled. Both IPv4 and IPv6 internet default routes go through the tunnel while connected. More-specific local LAN/container routes remain local.

The private key is in `/home/miro/.local/state/wireguard/advin.env` (mode 0600, directory 0700), outside the repository. NixOS loads it at runtime through `networking.networkmanager.ensureProfiles.environmentFiles`; the Nix configuration contains only a variable reference. Back up this secret securely if needed; a replacement key requires updating the server peer. Do not copy it into the repository or paste it into chat.

After approved NixOS activation:

```sh
nmcli connection up 'Advin Germany'
nmcli connection down 'Advin Germany'
```

The connection is also selectable through NetworkManager's GUI. Do not run Proton VPN simultaneously.

AdGuard Home and dnscrypt-proxy remain the DNS chain. Their outbound connections should follow the VPN's policy routing; verify this with the tunnel active. Strict reverse-path filtering is relaxed to loose mode for policy routing.

This is **not a kill switch**: disconnecting restores the regular internet connection. If the interface stays up but the peer becomes unreachable, traffic using the tunnel routes normally stalls. Losing/removing the connection can restore direct internet access.

## Validation

Completed before desktop activation:

- Server service active, IPv4/IPv6 NAT rules present, and fresh SSH connection successful.
- Server IPv6 internet connectivity confirmed.
- Nix formatting and configuration evaluation passed, with no failed NixOS assertions.
- NetworkManager offline keyfile parsing passed with a dummy key (no network changes).

Approved temporary activation succeeded with label `test-configuration-c1522df4d874`. Nothing was pushed and the boot default was not changed.

Live tests passed:

- Recent server handshake, confirming UDP reachability.
- Public IPv4 `207.241.172.104` and IPv6 `2602:fb54:1800::3b`.
- IPv4/IPv6 internet route lookups used `wg-advin`.
- DNS resolution worked with the existing localhost resolver configuration. Route lookups for `1.1.1.1` and `94.140.14.140` used `wg-advin`. This is a routing check, not an exhaustive packet-capture DNS leak audit.
- No failed system services.
- VPN disconnected after testing, restoring the regular route.

A rough single-connection 20 MB Cloudflare download measured ~519 Mbps direct and ~226 Mbps through WireGuard. Both requests used the same fixed CDN IP to exclude DNS latency. These sub-second samples are only indicative, not a sustained-throughput benchmark or speed guarantee.

The first direct download attempt encountered a DNS timeout after VPN disconnection. Resolution subsequently recovered; both resolver services remained active. Investigate if this recurs when toggling the VPN.

## Server stop / removal

To stop the server tunnel without touching SSH:

```sh
ssh advin 'systemctl disable --now wg-quick@wg0'
```

Full removal additionally requires deleting the dedicated UDP/forwarding UFW rules, the WireGuard NAT blocks in both UFW before-files, and the forwarding sysctl file. Revert forwarding values only after checking no other service now needs forwarding. Do not blindly restore the old firewall backup after subsequent firewall changes.
