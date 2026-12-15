{ pkgs, inputs, ... }:

let
  chatgptPkgs = import inputs.nixpkgs-chatgpt {
    inherit (pkgs.stdenv.hostPlatform) system;
    config.allowUnfree = true;
  };

  # Keep the Nixpkgs launcher and runtime while pinning OpenAI's newer Linux build.
  chatgpt = chatgptPkgs.chatgpt.overrideAttrs (old: {
    passthru = pkgs.lib.recursiveUpdate old.passthru {
      sources.x86_64-linux = rec {
        version = "26.1212.32238";
        src = {
          url = "https://persistent.oaistatic.com/codex-app-prod/linux/deb/pool/main/c/chatgpt/chatgpt_${version}_amd64.deb";
          hash = "sha256-iQ31Tcs4WJBr051w4V3yrzG3XsDw2RPO3DUMtPT40+s=";
        };
      };
    };
  });
in
{
  environment.systemPackages = [ chatgpt ];
}
