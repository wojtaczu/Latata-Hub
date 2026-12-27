# Changelog

All notable changes to **Latata.Hub** are documented in this file.

## [1.7.0] - 2026-12-27

### Added
- **Persistent `macmon --stream` NDJSON Sidecar**: Replaces 1s fork/exec spawning with a single live helper using PID metadata caching (`ri_proc_start_abstime`) and dynamic stdin port scanning (`ports:1`/`ports:0`). Shrinks telemetry payloads by ~14× (`~127 KB` → `~8.9 KB`) and `arm64`-only `macmon` binary from `240 KB` → `113 KB`.
- **Modular ES Frontend Architecture**: Split `app.js` into native ES modules (`js/utils.js` with auto-escaping `safeHtml`/`rawHtml`, `js/i18n.js`, `js/tooltips.js`), enabled `checkJs: true`, and added a backend error ring-buffer (`getDebugLog`).
- **Menu Bar Popover Mode**: Switch between persistent desktop widget and click-to-toggle menu bar popover (`hide` on blur) in `⚙️ Settings`.
- **Themes (`Auto` / `Dark` / `Light`) & UI Density (`Compact` / `Comfort`)**: Added full `prefers-color-scheme: light` palette and spacing density toggle.
- **6-Hour Telemetry History (`1m` / `15m` / `1h` / `6h`)**: Rolling 10s backend buffer (up to 2,160 samples) with range selector pills on CPU and Network charts.
- **Disk I/O Top 10 (`💿 I/O`) & Local LLM Detection**: Live per-process SSD read+write throughput tab plus automatic detection of `Ollama`, `LM Studio`, `vLLM`, and `llama.cpp` with unified memory usage.
- **SVG Disk Treemap & Smart Insights**: Clickable proportional stacked bar of top 5 folders in `Disk`, plus a single contextual Smart Insight bar on `Home` (low battery health, low SSD free space, local LLM, reclaimable junk, or sleep blockers).
- **Sleep Blockers (`pmset`), VPN Indicator & 1-Click `diag.txt` Export**: Shows active `pmset` sleep assertions (badge on `☕` + card in `Sensors`), active `VPN` badge (`utun*`/`ppp`/`ipsec`), and privacy-safe diagnostic export (`~/Downloads`).
- **Opt-In Update Check & Homebrew Cask Formula**: Disabled-by-default GitHub Releases checker in `⚙️ Settings` and ready-to-publish `packaging/homebrew/latata-hub.rb`.
- **CI Workflow & Regression Suite**: Added `.github/workflows/ci.yml` and expanded E2E tests (`204/204`) covering CSS variables, `I18N` PL/EN key parity (`349 == 349`), `>= 10px` typography floor, native `<button>` accessibility, `macmon --stream`, and sparkline isolation.

### Changed
- **UX, Readability & Accessibility Polish**: Single-row tab bar, non-redundant `Home` actions (`Flush DNS` / `Speedtest` / `Diag`), compact single-row support footer on `Home` only, `L`/`P`/`Etui` BT labels, `en0 (Wi-Fi)` display when RSSI is present, WCAG AA `--text-muted` contrast (`4.90:1`–`7.03:1`), `>= 10px` minimum font size, native `<button>` tiles/chips/pills, `:focus-visible`, ARIA landmarks, and drawer focus-trapping.
- **Smart Cleaner Safety**: Enabled *Skip running apps* (`--skip-running`) by default, single-pass `freedBytes` accounting, Finder reveal (`📂`) in preview `▾`, running-app badges, and consistent `dscacheutil` + `mDNSResponder` DNS flushing.

### Fixed
- **Undefined CSS Variables (`--accent`, `--text-primary`)**: Restored visibility of the TCC privacy settings button on hover.
- **Sparkline Duplication & Stray Tooltip Block**: Moved history pushes out of `renderTelemetry()` and removed copy-pasted reset logic inside `setTooltipsEnabled()`.
- **Stability & Build Hardening**: Added timeouts on all `tjs.spawn`/`osascript` calls, removed silent startup `osascript` Automation prompt, guarded `IOHIDEventSystemClientCreate` against `NULL`, raised `fdBufSize` to `512 KB` with `portsTruncated` reporting, added `truncated` flag at 180k disk entries, prevented silent overwrite in `exportIncidentLog`, fixed `scripts/build.sh` silent stale-bundle re-signing, added tooltip CSS `zoom` compensation, and handled partial speedtest downloads gracefully.

## [1.6.1] - 2026-12-27

### Added
- **Full-Day / 7-Day Notification & Incident History (`🕘`)**: Expanded from 20 events / 24h to **200 events / 7 days**, grouped by day (`Today` / `Yesterday` / date) with exact `HH:MM:SS` timestamps, severity filters (`All` / `Crit` / `Warn` / `OK`), summary counter, backend sync on restart, clickable culprit links, **Copy to clipboard**, **Export `.txt` to Downloads**, and 2-click `Clear` protection.
- **UI Text & Icon Scale (`A` / `A+` / `A++`)**: New readability selector in `⚙️ Settings` (`100%`, `115%`, `130%`) plus `⌘+` / `⌘-` / `⌘0` shortcuts. Scales fonts, icons, rings, and badges proportionally and automatically adjusts the widget window size so nothing clips.
- **Balanced Home & Clean Settings**: Moved creator support links (`PayPal.Me` / `LinkedIn`) back to the bottom of `Home` and added a compact live **`Top Processes (CPU)`** block above it. Kept `⚙️ Settings` strictly for controls.

### Fixed
- **Disk Analyzer TCC Display**: Show all found largest folders and files even when macOS blocks a single protected subfolder inside `~/Library` (`EPERM`). The full blocking TCC box now appears only when zero results are returned; otherwise a subtle 1-line note (`Protected system subfolders were skipped (TCC)`) is shown above the list.
- **Disk Scope Pills Row**: Kept `Domowy`, `Aplikacje`, `Pobrane`, `Biurko`, and the refresh button (`🔄`) on a single clean horizontal row without wrapping.
- **Targeted Privacy Settings Link**: Clicking the TCC settings button from `Downloads` / `Desktop` opens `Privacy_FilesAndFolders` directly instead of generic `Privacy_AllFiles`.

## [1.6.0] - 2026-12-27

### Added
- **Live Smart Alerts Lifecycle (`LIVE` + Hysteresis + Auto-Resolve)**:
  - Real-time temperature, memory pressure, critical battery, and network outage alerts now display a pulsing `LIVE` badge, exact start time (`since HH:MM`), elapsed duration, current reading vs peak, and sensor name (`SoC Max Die`, `CPU`, `GPU`).
  - Automatic hysteresis prevents flickering (thermal alert triggers ≥ 85°C for 30s, resolves < 78°C for 15s) and transitions to a brief resolved confirmation before hiding automatically.
  - Culprit process tracking directly in the alert banner (top CPU/RAM process). Clicking the culprit jumps to `Processes` and pre-fills the search filter.
  - Episode snoozing via `✕` (`dismissAlert`) — silences the current incident unless severity escalates (≥ 95°C & +6°C).
  - Consistent `Thermals` card badge that reflects real die temperature alongside macOS `thermalState`.
- **Collapsible Settings Drawer (`⚙️`)**:
  - Consolidated Language (`PL/EN`), Tooltips (`ON/OFF`), Launch at Login, Thermal alert profile (`92°` Quiet / `85°` Standard / `80°` Early), `80%` battery charge alert toggle, Menu bar (Tray) mode selector (`CPU·RAM` / `CPU·°C` / `Icon`), keyboard shortcut hint, and creator support links.
- **24h Incident Log (`🕘`)**:
  - Dedicated drawer recording up to 20 recent alert transitions (timestamp, severity, culprit) stored locally in `localStorage`.
- **Daily Peak Temperature (`Max dziś` / `peak`)**:
  - Displays the highest `SoC Max Die` reading of the day with timestamp, resetting automatically at midnight.
- **Smart Cleaner Folder Preview (`▾`)**:
  - Expandable top-5 subfolder/target preview inside `App Caches` and `Developer Cache`, plus accurate description covering `~/Library/Caches` and `Application Support` (Brave, Chrome, Discord, VS Code, Spotify).
- **Top Energy Draw Block**:
  - Compact top-3 active CPU process readout inside the `Battery & Power` card.
- **Speedtest Network Context & Delta**:
  - Saves Wi-Fi `SSID` and band (`2.4/5/6 GHz`) in speedtest history and shows `%` delta vs the previous test.
- **Dynamic Menu Bar Warning**:
  - Switches the macOS tray icon to `exclamationmark.triangle.fill` with a `⚠` prefix during active critical alerts.
- **Keyboard Shortcuts & Accessibility**:
  - `⌘1–6` tab switching, `⌘F` / `/` search filter focus, `R` refresh scan (Disk/Cleaner), `Esc` close drawer/filter/alert.
  - Added `prefers-reduced-motion` support and improved minimum typography readability.

### Changed
- **Cleaner Home Dashboard**:
  - Removed duplicate Battery, Tooltips, and Autostart readouts from `Home`.
  - Empty Bluetooth ring slots collapse automatically when no BT accessories are connected, freeing vertical space.
- **Honest DNS Flush Labels**:
  - Renamed `"Clean RAM & DNS"` to **`Flush DNS`** / **`Odśwież DNS`** to accurately reflect that `dscacheutil` refreshes DNS cache while macOS manages RAM automatically.
- **On-Demand TCP Port Scanning (`macmon --no-ports`)**:
  - Skips expensive `PROC_PIDLISTFDS` socket scans when not viewing `TCP Ports` (refreshes every 5s in background, 1s when active on Ports tab).
- **Persistent Tab Selection**:
  - Remembers the last active tab and `Processes` sub-tab across restarts.
- **Expanded PL / EN Translations**:
  - Completed missing translations for Disk headers, RAM legend, cleaner status, settings drawer, and incident log.

### Fixed
- **Startup Race Condition**: Moved `tiny.api.on('speedtest-progress', ...)` inside `boot()` so it waits for `window.tiny`.
- **`scanDiskUsage` Timeouts & Blocked Clicks**: Added a 10s graceful wall-clock deadline in `macmon.m` returning partial results (`timedOut: true`) instead of being killed empty, and allowed switching scope pills mid-scan.
- **Real `liveDot` Status**: Reflects actual `macmon` freshness (`ok` green, `stale` amber >5s, `error` red >15s).
- **Accidental Process Kill Protection**: Added 2-step inline confirmation (`Sure?` / `Tak?`) for critical macOS system processes and processes ≥ 500 MB RAM.
- **iCloud Desktop Codesigning**: Added `scripts/build.sh` to strip extended attributes and codesign/verify inside `/tmp` before copying to `dist/`.

## [1.5.0] - 2026-12-20
- 3-mode Cloudflare Speedtest (`Quick`, `Standard`, `15s Stress Test`) with Download + Upload and recent history.
- Quiet in-app alert banners, global show/hide hotkey (`⌘⇧L`), and window placement memory.
- Targeted IORegistry queries for lower idle CPU usage and Wi-Fi SSID/gateway/DNS telemetry.

## [1.4.0] - 2026-12-18
- Bundled separate EN and PL installation guides in the release zip package.
- Disk space analyzer (`↑ Up` navigation), Smart Cleaner, and WKWebView self-healing.
