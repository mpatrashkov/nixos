{ pkgs, ... }:

{
  config = {
    environment.systemPackages = with pkgs; [
      (chromium.override {
        commandLineArgs = [
          "--enable-features=VaapiVideoDecoder,VaapiIgnoreDriverChecks,Vulkan,DefaultANGLEVulkan,VulkanFromANGLE,UseOzonePlatform"
          "--ozone-platform=wayland"
        ];
      })

      (google-chrome.override {
        commandLineArgs = [
          "--enable-features=Vulkan,DefaultANGLEVulkan,VulkanFromANGLE,UseOzonePlatform"
          "--hide-crash-restore-bubble"
          "--ozone-platform=wayland"
        ];
      })
    ];
  };
}
