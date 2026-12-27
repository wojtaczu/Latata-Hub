# Changelog

All notable changes to **Latata.Hub** are documented in this file.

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
