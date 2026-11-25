{ ... }:

let
  serverPublicKey = "jGi2iUEgGINoKgNu1Hm2UYT1yWytEd+lEgohW6gC2Sk=";
in
{
  # NetworkManager uses policy routing for WireGuard default routes.
  networking.firewall.checkReversePath = "loose";

  networking.networkmanager.ensureProfiles = {
    # Runtime-only secret: never copy this file into the Nix store.
    environmentFiles = [ "/home/miro/.local/state/wireguard/advin.env" ];

    profiles.advin-germany = {
      connection = {
        id = "Advin Germany";
        type = "wireguard";
        interface-name = "wg-advin";
        autoconnect = false;
      };

      wireguard = {
        private-key = "$ADVIN_WG_PRIVATE_KEY";
        private-key-flags = 0;
        mtu = 1420;
        peer-routes = true;
      };

      "wireguard-peer.${serverPublicKey}" = {
        endpoint = "207.241.172.104:51820";
        allowed-ips = "0.0.0.0/0;::/0;";
        persistent-keepalive = 25;
      };

      # Preserve AdGuard Home / dnscrypt-proxy; their egress follows the VPN.
      ipv4 = {
        method = "manual";
        address1 = "10.77.0.2/24";
        ignore-auto-dns = true;
      };

      ipv6 = {
        method = "manual";
        address1 = "fd84:ad71:6e01::2/64";
        ignore-auto-dns = true;
      };
    };
  };
}
