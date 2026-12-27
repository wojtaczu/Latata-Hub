# Latata.Hub ⚡

> **A native, ultra-lightweight macOS desktop system monitor & control widget.**  
> Built with [TinyJS](https://tinyjs.app) (txiki.js QuickJS engine + native WebKit WKWebView) and an Objective-C hardware helper. Zero Electron bloat.

---

**English** • [🇵🇱 Polska wersja językowa (README.pl.md)](README.pl.md) • [🌐 Official Website (latacz.online/hub)](https://latacz.online/hub/)

---

<p align="center">
  <img src="assets/screenshot-desktop-en.jpg" width="100%" alt="Latata.Hub on macOS Desktop" />
</p>

<p align="center">
  <em>Latata.Hub running natively on the macOS desktop alongside native widgets.</em>
</p>

<p align="center">
  <img src="assets/screenshot-en.png" width="48%" alt="Latata.Hub English Interface" />
  &nbsp;
  <img src="assets/screenshot-pl.png" width="48%" alt="Latata.Hub Polish Interface" />
</p>

<p align="center">
  <em>Full bilingual support: English (left) and Polish (right) with instant one-click titlebar switching.</em>
</p>

---

## 📦 Download & Quick Install

Pre-compiled standalone builds for **Apple Silicon (macOS 12 Monterey or newer, M1/M2/M3/M4)** are available on GitHub Releases:

[![Download Latata.Hub](https://img.shields.io/badge/Download-Latata.Hub_v1.7.0_(arm64)-0284c7?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/wojtaczu/Latata-Hub/releases/latest/download/Latata.Hub-macos-arm64.zip)

1. Download [`Latata.Hub-macos-arm64.zip`](https://github.com/wojtaczu/Latata-Hub/releases/latest/download/Latata.Hub-macos-arm64.zip).
2. Unpack and drag `Latata.Hub.app` into your `/Applications` folder.
3. *(First launch only)* Because this is an unsigned open-source binary, if macOS Gatekeeper blocks opening it, remove the quarantine flag via Terminal:
   ```bash
   xattr -cr /Applications/Latata.Hub.app
   ```

---

## ⚡ Performance Highlights

- **RAM Footprint**: **~35 MB** total memory consumption (vs 250–400 MB in typical Electron-based apps).
- **Idle CPU Usage**: **< 0.5%** on Apple Silicon M-series chips.
- **Hardware Telemetry Latency**: **~70 ms** warm sampling pass (targeted HID IORegistry queries) with zero background disk thrashing.
- **Executable Bundle Size**: **~4 MB** compressed standalone `.app`.

---

## ✨ Features

- **Apple-Style Status Rings**: Real-time circular gauges for CPU, RAM, GPU, and Wi-Fi signal.
- **Live Smart Alerts, 24h Incident Log & Menu Bar Warnings**: Real-time `LIVE` alerts with hysteresis, elapsed duration, peak reading, daily max temperature, culprit process tracking (1-click jump & filter), auto-resolve, snooze, and dynamic warning tray icon (`⚠`).
- **Settings Drawer & Shortcuts (`⌘1–6`, `⌘F`, `Esc`, `R`)**: Unified `⚙️` panel with language (`PL/EN`), tooltips, Launch at Login, thermal profiles (`80°/85°/92°`), `80%` battery alert toggle, and customizable tray mode (`CPU·RAM`, `CPU·°C`, `Icon`).
- **Smart Cleaner with Preview & Honest DNS Flush**: Safely clean app caches (with expandable top-5 folder preview covering `~/Library/Caches` & `Application Support`), dev caches, logs, stale (>24h) temp files, Trash (with confirmation), and `Flush DNS` (`dscacheutil`).
- **Network & Wi-Fi Diagnostics**: 3-mode Cloudflare Speedtest (`Quick`, `Standard`, `15s Stress Test`) measuring **Download + Upload**, history with **SSID/band context & `%` delta**, Ping & Jitter (`±ms`), Wi-Fi standard (`Wi-Fi 6`), RSSI/Noise/SNR, Gateway IP, DNS server, and session traffic counters.
- **Top 10 Processes, Safe Kill & Port Inspector**: Live search filter, native macOS app icons, 2-step confirmation for critical/high-RAM processes (plus `⌥ Option`-click force kill), on-demand TCP port scanning (`macmon --no-ports` for lower CPU), Docker status, and 1-click browser launch (`🌐`).
- **Battery, Energy Draw & Adaptive Bluetooth**: Live MacBook battery health, top-3 active CPU energy draw list, and adaptive Bluetooth accessory ring slots that collapse automatically when no BT devices are connected.
- **Global Shortcut (`⌘⇧L`) & Window Memory**: Persistent window placement, active tab memory, real `liveDot` freshness indicator, and instant show/hide hotkey.
- **Changelog**: See [CHANGELOG.md](CHANGELOG.md) for full release notes.
- **Interactive Tooltip Engine**: Informative floating dark-glass tooltips with a quick titlebar `[ 💡 ON / OFF ]` toggle.
- **Bilingual Interface**: Seamless one-click switching between English (`[ 🇬🇧 EN ]`) and Polish (`[ 🇵🇱 PL ]`) with persistent language selection.
- **Window Management & Pinning**:
  - **Always on Top (`Pin` / `Pinned`)**: Pin the widget above all windows or keep it in the normal desktop layer.
  - **Compact / Expand (`Expand` / `Collapse`)**: Toggle between compact (356×548) and full expanded (356×760) view.
  - **Caffeinate Mode (`☕`)**: Prevent system sleep with PID-bound auto-termination (`caffeinate -w <PID>`).
- **Privacy-First Architecture (TCC Compliant)**: Safely inspects system metrics without probing personal directories (`Desktop`, `Documents`, `Photos`).

---

## 🏗 Architecture

```
                    ┌────────────────────────┐
                    │      WebKit UI         │
                    │   (HTML5, CSS, JS)     │
                    └───────────┬────────────┘
                                │ JSON RPC (WebKit messageHandlers)
                    ┌───────────▼────────────┐
                    │     txiki.js Engine    │
                    │  (QuickJS + libuv)     │
                    └───────────┬────────────┘
                                │ JSON stream over stdout (libuv spawn)
                    ┌───────────▼────────────┐
                    │  Native Helper (Obj-C) │
                    │ (libproc, IOKit, WLAN) │
                    └────────────────────────┘
```

1. **Frontend**: Pure HTML5, modern CSS3 (macOS vibrancy glass, custom scrollbars, SVG gauge animations), and vanilla JavaScript.
2. **Backend**: `src/backend/main.js` running on `txiki.js`, handling IPC dispatch, telemetry aggregation, smart alerts, and system tray.
3. **Native Sidecar (`macmon`)**: Objective-C binary compiled with Cocoa, IOKit, and CoreWLAN for direct kernel and hardware telemetry.

---

## 🚀 Getting Started

### Prerequisites

- macOS 12 Monterey or newer on Apple Silicon (M1/M2/M3/M4).
- [TinyJS CLI](https://tinyjs.app) (version >= 0.70.3):
  ```bash
  curl -fsSL https://tinyjs.app/install | bash
  ```
- Command Line Tools for compilation (`xcode-select --install`).

### Development

To start the live development widget:
```bash
git clone https://github.com/wojtaczu/Latata-Hub.git
cd Latata-Hub
tinyjs dev
```

### Running Tests

Latata.Hub includes an automated End-to-End test suite covering native contracts, backend IPC, and frontend WebKit interactions:

```bash
# Run backend & native telemetry tests in Terminal
./test/run-e2e.sh

# Run live UI test runner inside a WebKit window
./test/run-e2e.sh --ui
```

### Building Application Bundle

To build a standalone `.app` bundle:
```bash
tinyjs build
```
The compiled application will be generated in `dist/Latata.Hub.app`.

### Compiling Native Helper

If you modify `src/native/macmon.m`, recompile the binary helper with:
```bash
npm run build:native
```

---

## 🛡 Privacy & Security

Latata.Hub is designed with strict respect for macOS Transparency, Consent, and Control (TCC):
- **Zero Tracking**: No telemetry, analytics, or third-party trackers.
- **Network Traffic**: The only outbound requests are optional ping/DNS latency tests to Cloudflare `1.1.1.1` and user-initiated speed tests.
- **Safe Icon Extraction**: Icons are strictly resolved from `/Applications/` and `/System/`. User home directories are never inspected by `NSWorkspace`.
- **Safe Cleaning**: The Smart Cleaner strictly targets user caches (`~/Library/Caches`), user logs, and Trash. System files (`com.apple.*`) and temporary files of other active apps are untouched. Operates entirely without root (`sudo`) privileges.

---

## 💡 Troubleshooting (macOS Gatekeeper)

Because Latata.Hub is an open-source hobby project distributed without an Apple Developer subscription certificate, macOS Gatekeeper may display a prompt on first launch.

To open the app:
- **Option 1**: Right-click `Latata.Hub.app` in Finder and select **Open**, then click **Open** in the dialog.
- **Option 2**: In Terminal, remove the quarantine attribute:
  ```bash
  xattr -cr /Applications/Latata.Hub.app
  ```

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
