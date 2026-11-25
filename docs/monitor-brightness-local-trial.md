# Monitor brightness: local trial

The candidate extension lives in `/home/miro/dev/gnome-monitor-brightness-control`. It provides independent Quick Settings sliders through DDC/CI. Permanent NixOS packaging and extension publication are deferred.

Plan: `.plans/monitor-brightness-local-trial.md`. Automated checks do not establish hardware compatibility.

## Approval checkpoints

Each checkpoint requires separate explicit approval; the implementation plan does not authorize these actions:

1. **NixOS Action:** switch, test, or do nothing. Use the repository wrappers and activation workflow, not manual rebuild commands. Switch publishes the flake; test does not publish or change the boot default.
2. **Hardware detection/reads:** normal-user DDC commands, without brightness changes.
3. **Local installation/loading:** install the candidate and allow discovery/reads during enable or fresh login.
4. **Brightness writes:** user-directed slider changes and optional reconnect/lifecycle tests.

No sudo DDC commands, manual chmod, forced dconf writes, automatic logout, nested Shell launch, or Wayland Shell restart.

## Host prerequisites

Desktop configuration supplies `ddcutil` and enables `hardware.i2c`. The standard NixOS module loads `i2c-dev`, creates the `i2c` group, and grants group/local-seat access with mode 0660. Access is to I²C devices generally, not exclusively monitor buses. Miro's group membership is already declared.

Before activation, verify UUID `monitor-brightness-control@miro.local` is not installed in any user/system extension location. Stop if it exists: the configured enabled list could cause it to load.

After approved activation, log out/in when convenient to refresh group membership and the GNOME environment. Save work first. Check:

```sh
id
command -v ddcutil
ls -l /dev/i2c-*
```

A test activation is temporary, but logout/login is still required if the running session has stale groups or PATH. Do not assume activation itself refreshes Shell.

## Hardware discovery — only after query approval

Run sequentially, with bounded timeouts, as the normal user:

```sh
timeout 60s ddcutil detect --brief
# Substitute a freshly detected numeric bus; do not copy a stale bus ID.
timeout 30s ddcutil getvcp 10 --brief --bus <bus>
```

Repeat the read for each detected monitor. Record model/serial, current bus, raw current brightness, and raw maximum before writes. Do not assume maximum 100. Bus IDs are session-local. These commands communicate with hardware but do not request brightness changes.

If discovery fails, check DDC/CI in the monitor OSD and connection/dock support. Do not use exhaustive I²C scans, power/input commands, sudo, or broaden permissions as a workaround.

## Validate and install — only after installation/loading approval

Before installation, rerun the candidate's hardware-free checks in its documented development environment:

```sh
cd /home/miro/dev/gnome-monitor-brightness-control
devenv test
```

The existing suite includes tests, type/lint/format checks, subprocess fixtures, build, and ZIP packaging; it must not install, enable, or access monitors. Do not change direnv trust. Stop on failures; source fixes require a focused follow-up scope.

Inspect the fresh ZIP metadata/layout and check there is no conflicting user or system installation of the UUID. Do not overwrite one. With explicit installation permission:

```sh
cd /home/miro/dev/gnome-monitor-brightness-control
gnome-extensions install dist/monitor-brightness-control@miro.local.shell-extension.zip
```

**The NixOS-locked enabled-extension list already includes this UUID.** Installing it and logging in again can automatically load it and immediately run DDC discovery/reads. Installation/fresh-login approval must cover that behavior. No hardware writes should occur until slider interaction.

If Shell has not discovered the extension, log out/in at a convenient time. Do not use Alt+F2 → r on Wayland. Check:

```sh
gnome-extensions info monitor-brightness-control@miro.local
```

If necessary and permitted by policy, enable it:

```sh
gnome-extensions enable monitor-brightness-control@miro.local
```

Do not force changes if the CLI reports a dconf lock. It may already be enabled declaratively. If GNOME globally disables user extensions, report the policy rather than silently changing it.

## User-directed acceptance — only after write approval

1. Open Quick Settings and check two distinguishable Dell monitor labels and plausible baseline percentages.
2. Move one slider a small, comfortable amount, avoiding zero. Confirm only that physical monitor changes, including its OSD brightness value.
3. Repeat with the other monitor. Restore initial values through the sliders if desired, scaling against each monitor's reported maximum.
4. Drag repeatedly and confirm Shell remains responsive and the final requested value is confirmed.
5. If agreed, unplug/replug one display and check stale controls disappear and fresh routing is detected.
6. If policy permits, disable/re-enable and check for duplicate controls or lingering commands. Do not bypass a locked enabled list.
7. Record targeted extension errors and outcomes without dumping unrelated session logs.

Do not call the candidate hardware-verified until real UI and independent-monitor checks pass. Source fixes require a scoped follow-up; permanent packaging is a separate decision.

## Recovery

The monitor's physical OSD controls remain the fallback for restoring brightness. With approval to disable/remove the trial:

```sh
gnome-extensions disable monitor-brightness-control@miro.local
# Only after confirming this is the trial's user-local installation:
gnome-extensions uninstall monitor-brightness-control@miro.local
```

The locked enabled list may block disabling. If so, uninstall only the confirmed user-local trial and log out/in when ready; removal does not guarantee immediate unloading from the current Shell. Do not delete system extensions or restart Shell automatically. If uninstall also fails, stop and inspect rather than forcing deletion.

Removing the UUID or reverting host prerequisites is a separate NixOS change requiring activation approval. Uninstalling the trial does not automatically revert I²C permissions or remove ddcutil.
