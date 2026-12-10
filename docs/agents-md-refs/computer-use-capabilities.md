# Computer-use capabilities

Source audit: 2026-12-06. Comparison: [Claude Code CLI computer use](https://code.claude.com/docs/en/computer-use.md), located through [the documentation index](https://code.claude.com/docs/llms.txt). The inventory describes source support, not a successful runtime test on every platform. Installed Orca and this checkout can differ; load `orca skills get computer-use` from the executable selected for the session.

## Capability inventory

| Capability                     | Status                          | Scope and limits                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native app discovery           | Supported                       | `list-apps`; select an exact name, bundle ID where available, or `pid:N`. macOS accessory apps appear while they have a window.                                                                                                                                                                                                  |
| Native app launch              | Partial                         | `launch-app` on macOS and Windows requests background launch and leaves running apps alone. Apps may activate themselves; inspect `delivery`. Linux rejects launch with `unsupported_capability` rather than implicitly taking focus.                                                                                            |
| Window discovery and targeting | Partial                         | `list-windows`, `--window-id` or `--window-index` where supported. Windows lists the main window; Linux uses indexes, not IDs.                                                                                                                                                                                                   |
| Accessibility observation      | Supported                       | `get-app-state`, query/max-elements filtering, subtree reads, disabled-state metadata, action-result tree diffs. Use fresh indexes; element counts are not index ranges.                                                                                                                                                         |
| Clicks and secondary actions   | Supported with platform limits  | Element or window-local coordinate clicks, button/count/modifier options, and advertised secondary actions. Prefer semantic actions. An accepted accessibility call can still be unverified.                                                                                                                                     |
| Text and values                | Supported with platform limits  | `set-value`, element-targeted `type-text`, focused typing, `press-key`, cross-platform `hotkey`, and `paste-text`. Prefer `CmdOrCtrl` chords and stdin flags for sensitive payloads.                                                                                                                                             |
| Scroll and drag                | Partial                         | Semantic scrolling where available; coordinate scrolling and dragging depend on provider and foreground requirements. Native Wayland synthetic pointer/key input is unsupported.                                                                                                                                                 |
| Wait for UI state              | Supported                       | `wait --text`, `--enabled`, or `--window-title`; default 10 seconds, maximum 120 seconds. Reads only; does not raise windows. On Windows use text for dialogs not listed as windows.                                                                                                                                             |
| Visual/layout debugging        | Partial                         | Window screenshots plus trees support inspection. There is no native move/resize command; all three providers advertise `windows.moveResize: false`. Use a reproducible viewport through a target app's own API/test harness when available.                                                                                     |
| GUI end-to-end flows           | Partial / runtime untested here | Existing primitives can drive accessible flows, but app-specific behavior and background restrictions apply. Orca's own UI must be validated through hidden CDP, not computer use.                                                                                                                                               |
| Simulator flows                | Untested                        | A simulator may be controlled as a desktop app where its controls/input transport work. This is not a dedicated simulator lifecycle or XCTest integration; no simulator flow was run in this audit. Prefer platform simulator CLIs for build/install/launch.                                                                     |
| macOS permission setup         | Supported in source             | Settings and `computer permissions` provide Accessibility and Screen Recording setup/status/reset flows. OS permission grants remain the user's action. Other platforms do not use macOS privacy setup.                                                                                                                          |
| Organization policy            | Supported                       | `computerUse: false` rejects sidecar operations. Policy is checked at admission and immediately before queued dispatch; this does not cancel an already-running operation.                                                                                                                                                       |
| Local runtime enable/disable   | Supported                       | `computer settings`, `enable`, and `disable` persist a host-root switch across profiles. Only the host owner may change it. Missing settings preserve existing enabled behavior; invalid settings fail closed. Disable blocks new and queued dispatch, not already-running operations.                                           |
| Caller authorization           | Supported                       | Observation/actions require RPC `desktop-control`; capabilities/status use `workspace`. Paired callers need the desktop grant. This does not mean arbitrary mobile callers receive desktop access.                                                                                                                               |
| Platform/remote reporting      | Partial                         | `capabilities` returns the provider, platform, protocol and feature flags. Remote execution requires the target host's helper and graphical desktop/session dependencies; SSH/WSL alone do not create a usable desktop. A missing sidecar reports an update/reprovision diagnostic. Remote runtime behavior was not tested here. |

Command definitions: `src/cli/specs/computer.ts`. Public types: `src/shared/computer/computer-use-runtime-types.ts`. RPC boundaries: `src/main/runtime/rpc/methods/computer/computer.ts`. Provider implementations: `native/computer-use-{macos,windows,linux}` and `src/main/computer`.

The bundled [computer-use guide](../../skill-guides/orca-computer-use.md) is the detailed command/action reference, including existing screenshot encoding options and verification metadata. A supported capability is not a guarantee that every app implements the required accessibility pattern.

## Platform operating limits

- **macOS:** Accessibility and Screen Recording grants are separate. Semantic actions can operate on some minimized/hidden/off-Space windows where pixels and synthetic input cannot. Background actions that would open disruptive menus/dialogs are refused. Chromium/Electron drags and hardware-pointer consumers may need foreground input.
- **Windows:** UI Automation and selected native window messages support semantic operations without synthetic keys or pointer motion. Some target apps activate themselves; inspect `action.delivery`. Keyboard/paste and real-pointer actions require an appropriate foreground target. Elevated targets have an integrity-level boundary. No live desktop action was tested here because the installed helper was security-blocked.
- **Linux:** Requires Python, PyGObject/AT-SPI and an accessible graphical session. Semantic operations can work in the background; synthetic actions depend on X11 and supporting utilities. Native Wayland pointer/key synthesis is refused. Background app launch is intentionally unsupported.
- **Remote hosts:** Inspect capabilities on the intended host, not a different local installation. Ensure that host has its platform helper and an active graphical session. Do not treat a missing display, D-Bus/AT-SPI access, or privacy grant as an instruction to take over the user's local desktop.

Prefer shell, APIs and existing automation tools. Never add `--restore-window` or `--activate` merely to recover from a failure; obtain explicit foreground consent first. Do not run visible-window or native-focus tests on an active user display. Keep `ORCA_BACKGROUND_LAUNCH=1` for tests and agent-launched apps.

Paste uses the **system clipboard**, not an app-private clipboard. macOS guards restoration against intervening clipboard changes; Windows/Linux restoration has remaining concurrency limitations, and Linux preserves text rather than all rich formats. Prefer direct value or element-targeted text operations. Clipboard preservation is not claimed universally.

## Windows security-block troubleshooting

The installed Orca 1.4.291 capability probe was reported blocked with `ScriptContainedMaliciousContent` for `resources/computer-use-windows/runtime.ps1`. This is a security-software denial, not proof of a missing Accessibility grant or a confirmed false positive.

The source now distinguishes antivirus/application-control denials from execution-policy startup failures. Recognized blocks become `permission_denied` with `windows_security_blocked:` diagnostics. The persistent host does not automatically replay that request or fall back to the one-shot bridge for this error; the one-shot path does not retry it under the fallback execution policy. Generic execution-policy handling otherwise remains unchanged.

Safe investigation/remediation:

1. Stop helper retries and review Windows Security Protection History or the managed security console with the security administrator. Preserve the exact detection, timestamp, Orca version and helper path locally.
2. Verify installer provenance, release integrity and signatures through trusted release material. The packaging configuration copies `native/computer-use-windows/runtime.ps1` as a separate resource (`config/electron-builder.config.cjs`); an executable signature does not itself establish that script's trust or explain a detection.
3. Have the maintainer/security administrator assess the detection and, if appropriate, use the security vendor's review process. Do not submit private logs or files externally without authorization.
4. Retry only after an approved resolution or reviewed release. A source diagnostic fix does not unblock or update the installed application.

Do not disable antivirus, add exclusions, weaken organization controls, obfuscate the script, or repackage a blocked helper to evade scanning. A compiled/signed provider would be a separate reviewed packaging/architecture project, not a workaround to run the blocked payload.

## Checks

Read-only provider discovery (do not loop if security software blocks it):

```text
orca skills get computer-use
orca computer capabilities --json
```

Focused source regression checks, from this repository, with `ORCA_BACKGROUND_LAUNCH=1` in the environment:

```text
pnpm test src/main/computer/desktop-script/runtime-host/windows-powershell-execution-policy.test.ts src/main/computer/sidecar-transport/sidecar-team-policy.test.ts --maxWorkers=2
pnpm check:changed
```

Run checks in the foreground under `timeout 900` where available. Use the repository-pinned package-manager version; `corepack pnpm@12.18.0` was available when bare `pnpm` was absent in this environment. Do not change package-manager pins to make a local command run.

Native GUI, macOS permissions, Linux desktop, simulator and remote-host flows require platform-appropriate isolated-display/CI validation. They remain **UNTESTED** in this audit. No Claude-specific subscription, authentication or interactive-session eligibility restrictions are being copied into Orca.

Per the narrowed request, per-session app approvals/permission tiers, exclusive ownership/crash recovery, global emergency-stop/activity notifications, screenshot privacy/automatic downscaling, and app hiding/restoration are not parity additions in this work. Existing safeguards remain in place.
