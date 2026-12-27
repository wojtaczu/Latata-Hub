// Latata.Hub Backend — runs on txiki.js (QuickJS + libuv)
// Collects real-time hardware & network telemetry and pushes updates to the UI.

let prevCpus = null;
let prevNet = null;
let prevProcs = new Map();
let prevProcsAt = 0;
let sessionStartNet = null;
let macmonBinPath = null;
let latestPingMs = null;
let latestJitterMs = null;
const pingSamples = [];
let lastPingAt = 0;
let isPinging = false;
let isSpeedtesting = false;
let desktopWidgetMode = true; // true = 'normal' desktop widget, false = 'floating' (Always on Top)
let compactMode = true;       // true = 356x548 widget size, false = 356x760 expanded widget
const iconCache = new Map();
let caffeinateProc = null;
let caffeinateActive = false;
let caffeinatePid = 0;
let latestTelemetrySnapshot = null;
let latestJunkScan = null;
let lastJunkScanAt = 0;
let junkScanPromise = null;
let latestDiskUsage = null;
let lastDiskUsageAt = 0;
const diskUsageInFlight = new Map();
let diskScanSeq = 0;
let currentDiskUsagePath = '';
const VALID_JUNK_CATEGORIES = new Set(['caches', 'logs', 'trash', 'dev', 'temp']);
let tooltipsEnabled = true;
let appLang = 'pl';
let autostartEnabled = false;
let autostartRequiresApproval = false;
const sentIconsToUi = new Set();
let lastPushedJunk = null;
let lastPushedDiskUsage = null;
let uiVisible = true;
let isSystemSleeping = false;
let lastUiHeartbeatAt = Date.now();
let lastWebViewReloadAt = 0;
let isRecoveringWebView = false;
let lastMacmonOkAt = 0;
let lastPortsList = [];
let lastPortsScanAt = 0;
let activeUiTab = 'dashboard';
let activeUiProcsSub = 'top-cpu';
let alertThermalThresholdC = 85;
let alertThermalResolveC = 78;
let alertThermalEscalateC = 95;
let alertBatt80Enabled = true;
let trayDisplayMode = 'cpu-ram'; // 'cpu-ram' | 'cpu-temp' | 'icon-only'

function resetUiPushCache() {
  sentIconsToUi.clear();
  lastPushedJunk = null;
  lastPushedDiskUsage = null;
}

function buildPushSnapshot(snapshot) {
  if (!snapshot) return snapshot;
  const stripIconList = (list) => {
    if (!Array.isArray(list)) return [];
    return list.map((item) => {
      const key = item.iconKey || item.name || '';
      if (item.icon && key) {
        if (sentIconsToUi.has(key)) {
          return { ...item, icon: null };
        }
        sentIconsToUi.add(key);
      }
      return item;
    });
  };

  const includeJunk = snapshot.junk && snapshot.junk !== lastPushedJunk;
  if (includeJunk) lastPushedJunk = snapshot.junk;

  const includeDiskUsage = snapshot.diskUsage && snapshot.diskUsage !== lastPushedDiskUsage;
  if (includeDiskUsage) lastPushedDiskUsage = snapshot.diskUsage;

  return {
    ...snapshot,
    cpu: snapshot.cpu ? { ...snapshot.cpu, topProcesses: stripIconList(snapshot.cpu.topProcesses) } : snapshot.cpu,
    memory: snapshot.memory ? { ...snapshot.memory, topProcesses: stripIconList(snapshot.memory.topProcesses) } : snapshot.memory,
    dev: snapshot.dev ? { ...snapshot.dev, ports: stripIconList(snapshot.dev.ports) } : snapshot.dev,
    junk: includeJunk ? snapshot.junk : null,
    diskUsage: includeDiskUsage ? snapshot.diskUsage : null,
  };
}

export async function recoverWebView(app, reason = 'unknown') {
  const now = Date.now();
  if (isRecoveringWebView || now - lastWebViewReloadAt < 3000) {
    return { ok: false, skipped: true, reason };
  }
  isRecoveringWebView = true;
  lastWebViewReloadAt = now;
  lastUiHeartbeatAt = now;
  uiVisible = true;
  resetUiPushCache();
  try {
    if (typeof app?.reload === 'function') {
      await app.reload();
    }
    setTimeout(() => {
      try {
        app?.push?.('window-mode', { desktopWidgetMode, compactMode });
        app?.push?.('caffeinate-mode', { caffeinateActive });
        app?.push?.('tooltips-mode', { tooltipsEnabled });
        app?.push?.('autostart-mode', {
          autostartEnabled,
          requiresApproval: autostartRequiresApproval,
        });
        if (latestTelemetrySnapshot) {
          resetUiPushCache();
          app?.push?.('telemetry', buildPushSnapshot(latestTelemetrySnapshot));
        }
      } catch (_) {}
    }, 450);
  } catch (_) {
  } finally {
    isRecoveringWebView = false;
  }
  return { ok: true, reloaded: true, reason };
}

async function spawnTextWithTimeout(args, timeoutMs = 4000) {
  let proc = null;
  let timer = null;
  try {
    proc = tjs.spawn(args, { stdout: 'pipe', stderr: 'ignore' });
    const workPromise = (async () => {
      const text = proc.stdout ? await proc.stdout.text() : '';
      await proc.wait();
      return text;
    })();
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        try { proc?.kill?.(); } catch (_) {}
        reject(new Error('SPAWN_TIMEOUT'));
      }, timeoutMs);
    });
    return await Promise.race([workPromise, timeoutPromise]);
  } catch (_) {
    try { proc?.kill?.(); } catch (__) {}
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isAllowedUserPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return false;
  const std = String(rawPath).replace(/\\/g, '/').trim();
  if (!std || std.includes('\0') || std.split('/').includes('..')) {
    return false;
  }
  const home = tjs.env.HOME || '';
  return (
    std === '~' ||
    std.startsWith('~/') ||
    (Boolean(home) && (std === home || std.startsWith(home + '/'))) ||
    std === '/Applications' ||
    std.startsWith('/Applications/') ||
    std === '/Volumes' ||
    std.startsWith('/Volumes/')
  );
}

const SPEEDTEST_PING_TIMEOUT_MS = 5000;
const SPEEDTEST_DOWNLOAD_TIMEOUT_MS = 15000;
const SPEEDTEST_UPLOAD_TIMEOUT_MS = 15000;
let windowShown = true;

function withStageTimeout(workFn, timeoutMs, timeoutMessage = 'TIMEOUT') {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { controller?.abort(); } catch (_) {}
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });
  return Promise.race([
    Promise.resolve().then(() => workFn(controller ? controller.signal : undefined)),
    timeoutPromise,
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function getActualAppBundlePath() {
  const exe = tjs.exePath || '';
  const idx = exe.indexOf('.app');
  if (idx !== -1) {
    return exe.slice(0, idx + 4);
  }
  // If not running directly from a .app bundle, check standard locations
  const appInApplications = '/Applications/Latata.Hub.app';
  if (await tjs.stat(appInApplications).then(() => true).catch(() => false)) {
    return appInApplications;
  }
  const homeApp = `${tjs.env.HOME || ''}/Applications/Latata.Hub.app`;
  if (await tjs.stat(homeApp).then(() => true).catch(() => false)) {
    return homeApp;
  }
  const cwd = typeof tjs.cwd === 'function' ? tjs.cwd() : (tjs.cwd || '');
  const cwdDist = `${cwd}/dist/Latata.Hub.app`;
  if (await tjs.stat(cwdDist).then(() => true).catch(() => false)) {
    return cwdDist;
  }
  return appInApplications;
}

async function getLaunchAtLogin(app) {
  try {
    if (app?.launchAtLogin?.get) {
      const st = await app.launchAtLogin.get();
      if (st === 'enabled') {
        autostartEnabled = true;
        autostartRequiresApproval = false;
        return { enabled: true, requiresApproval: false, status: 'enabled' };
      }
      if (st === 'requires-approval') {
        autostartEnabled = false;
        autostartRequiresApproval = true;
        return { enabled: false, requiresApproval: true, status: 'requires-approval' };
      }
      if (st === 'disabled') {
        autostartEnabled = false;
        autostartRequiresApproval = false;
        return { enabled: false, requiresApproval: false, status: 'disabled' };
      }
    }
  } catch (_) {}

  // Check System Events login item as fallback
  try {
    const sc = `tell application "System Events" to return (exists (first login item whose name is "Latata.Hub"))`;
    const proc = tjs.spawn(['/usr/bin/osascript', '-e', sc], { stdout: 'pipe', stderr: 'ignore' });
    const text = proc.stdout ? (await proc.stdout.text()).trim() : '';
    await proc.wait();
    if (text === 'true') {
      autostartEnabled = true;
      autostartRequiresApproval = false;
      return { enabled: true, requiresApproval: false, status: 'enabled' };
    }
    if (text === 'false') {
      autostartEnabled = false;
      autostartRequiresApproval = false;
      return { enabled: false, requiresApproval: false, status: 'disabled' };
    }
  } catch (_) {}

  try {
    const val = await app?.store?.get('autostart_enabled');
    if (typeof val === 'boolean') {
      autostartEnabled = val;
      autostartRequiresApproval = false;
      return { enabled: val, requiresApproval: false, status: val ? 'enabled' : 'disabled' };
    }
  } catch (_) {}
  return {
    enabled: autostartEnabled,
    requiresApproval: autostartRequiresApproval,
    status: autostartRequiresApproval ? 'requires-approval' : (autostartEnabled ? 'enabled' : 'disabled'),
  };
}

async function setLaunchAtLogin(app, enabled) {
  const target = Boolean(enabled);
  let statusSet = false;
  let requiresApproval = false;
  let resolvedEnabled = autostartEnabled;

  // 1. Native SMAppService (works when app is packaged and installed in /Applications)
  try {
    if (app?.launchAtLogin?.set) {
      const st = await app.launchAtLogin.set(target);
      if (st === 'enabled') {
        resolvedEnabled = true;
        requiresApproval = false;
        statusSet = true;
      } else if (st === 'requires-approval') {
        resolvedEnabled = false;
        requiresApproval = true;
        statusSet = true;
      } else if (st === 'disabled') {
        resolvedEnabled = false;
        requiresApproval = false;
        statusSet = true;
      }
    }
  } catch (_) {}

  // 2. AppleScript / System Events Login Item (fallback when SMAppService is unavailable or failed)
  if (!statusSet && !app?.launchAtLogin?.disableFallback) {
    try {
      const appPath = await getActualAppBundlePath();
      const safeAppPath = String(appPath).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      if (target) {
        const sc = `tell application "System Events"
          try
            delete (every login item whose name is "Latata.Hub")
          end try
          make login item at end with properties {path:"${safeAppPath}", hidden:false, name:"Latata.Hub"}
        end tell`;
        const proc = tjs.spawn(['/usr/bin/osascript', '-e', sc], { stdout: 'ignore', stderr: 'ignore' });
        const st = await proc.wait();
        if (st?.exit_status === 0) {
          statusSet = true;
          resolvedEnabled = true;
        }
      } else {
        const sc = `tell application "System Events"
          try
            delete (every login item whose name is "Latata.Hub")
          end try
        end tell`;
        const proc = tjs.spawn(['/usr/bin/osascript', '-e', sc], { stdout: 'ignore', stderr: 'ignore' });
        const st = await proc.wait();
        if (st?.exit_status === 0) {
          statusSet = true;
          resolvedEnabled = false;
        }
      }
    } catch (_) {}
  }

  if (!statusSet) {
    return {
      ok: false,
      enabled: autostartEnabled,
      requiresApproval: autostartRequiresApproval,
      status: autostartRequiresApproval ? 'requires-approval' : (autostartEnabled ? 'enabled' : 'disabled'),
      error: 'AUTOSTART_FAILED',
    };
  }

  autostartEnabled = resolvedEnabled;
  autostartRequiresApproval = requiresApproval;
  try {
    await app?.store?.set('autostart_enabled', autostartEnabled);
  } catch (_) {}
  return {
    ok: true,
    enabled: autostartEnabled,
    requiresApproval: autostartRequiresApproval,
    status: autostartRequiresApproval ? 'requires-approval' : (autostartEnabled ? 'enabled' : 'disabled'),
  };
}
const caseBatteryCache = new Map();

// Smart Alerts state (live lifecycle with hysteresis, timestamps & culprit tracking)
const ALERT_TEMP_TRIGGER_MS = 30_000;
const ALERT_TEMP_RESOLVE_MS = 15_000;
const ALERT_TEMP_ESCALATE_DELTA_C = 6;
const ALERT_PRESSURE_RESOLVE_MS = 15_000;

const alertCooldowns = new Map();
const activeAlerts = new Map();    // id -> current live alert payload
const dismissedAlerts = new Map(); // id -> { dismissedAt, value }

let highTempSince = 0;
let highTempCoolSince = 0;
let highTempPeak = 0;
let highTempPeakSensor = 'SoC Max Die';
let highTempTopCulprit = null;
let highTempActive = false;

let memPressureSince = 0;
let memPressureCoolSince = 0;
let memPressureActive = false;

let batt10Since = 0;
let batt10Active = false;

let pingFailStreak = 0;
let wasOffline = false;
let offlineSince = 0;
let prevBattPct = null;
let alertedBatt15 = false;
let alertedBatt10 = false;
let alertedBatt80 = false;

function readCpuUsage(cpuMeta) {
  const cpus = tjs.system.cpus || [];
  let totalUser = 0;
  let totalSys = 0;
  let totalIdle = 0;
  let totalAll = 0;

  const coreLoads = cpus.map((cpu, i) => {
    const t = cpu.times;
    const user = (t.user || 0) + (t.nice || 0);
    const sys = (t.sys || 0) + (t.irq || 0);
    const idle = t.idle || 0;
    const total = user + sys + idle;

    let dUser = user;
    let dSys = sys;
    let dIdle = idle;
    let dTotal = total;

    if (prevCpus && prevCpus[i]) {
      const p = prevCpus[i];
      dUser = Math.max(0, user - p.user);
      dSys = Math.max(0, sys - p.sys);
      dIdle = Math.max(0, idle - p.idle);
      dTotal = dUser + dSys + dIdle;
    }

    totalUser += dUser;
    totalSys += dSys;
    totalIdle += dIdle;
    totalAll += dTotal;

    const pct = dTotal > 0 ? Math.min(100, Math.max(0, Math.round(((dUser + dSys) / dTotal) * 100))) : 0;
    const eCores = cpuMeta?.eCores || 0;
    const pCores = cpuMeta?.pCores || 0;
    let label = `C${i + 1}`;
    let coreType = 'C';
    if (eCores > 0 && pCores > 0 && eCores + pCores === cpus.length) {
      if (i < eCores) {
        coreType = 'E';
        label = `E${i + 1}`;
      } else {
        coreType = 'P';
        label = `P${i - eCores + 1}`;
      }
    }
    return { index: i, label, type: coreType, percent: pct };
  });

  prevCpus = cpus.map((cpu) => {
    const t = cpu.times;
    return {
      user: (t.user || 0) + (t.nice || 0),
      sys: (t.sys || 0) + (t.irq || 0),
      idle: t.idle || 0,
    };
  });

  const totalPct = totalAll > 0 ? Math.min(100, Math.max(0, Math.round(((totalUser + totalSys) / totalAll) * 1000) / 10)) : 0;
  const userPct = totalAll > 0 ? Math.min(100, Math.max(0, Math.round((totalUser / totalAll) * 1000) / 10)) : 0;
  const sysPct = totalAll > 0 ? Math.min(100, Math.max(0, Math.round((totalSys / totalAll) * 1000) / 10)) : 0;

  return {
    model: cpuMeta?.brand || (cpus[0] ? cpus[0].model : 'Apple Silicon'),
    hwModel: cpuMeta?.hwModel || 'Mac',
    coreCount: cpus.length,
    pCores: cpuMeta?.pCores || 0,
    eCores: cpuMeta?.eCores || 0,
    totalPercent: totalPct,
    userPercent: userPct,
    sysPercent: sysPct,
    idlePercent: Math.max(0, Math.round((100 - totalPct) * 10) / 10),
    loadAvg: tjs.system.loadAvg || [0, 0, 0],
    uptime: Math.floor(tjs.system.uptime || 0),
    cores: coreLoads,
  };
}

async function resolveMacmonPath(app) {
  if (macmonBinPath) return macmonBinPath;
  try {
    const paths = typeof app?.paths === 'function' ? await app.paths() : null;
    if (paths && paths.executables) {
      const candidate = paths.executables + '/macmon';
      try {
        await tjs.stat(candidate);
        macmonBinPath = candidate;
        return macmonBinPath;
      } catch (_) {}
    }
  } catch (_) {}

  const cwd = typeof tjs.cwd === 'function' ? tjs.cwd() : (tjs.cwd || '');
  const devCandidate = cwd + '/executables/macmon';
  try {
    await tjs.stat(devCandidate);
    macmonBinPath = devCandidate;
    return macmonBinPath;
  } catch (_) {}

  return null;
}

async function runMacmon(app, includePorts = true) {
  const bin = await resolveMacmonPath(app);
  if (!bin) return null;
  try {
    const args = includePorts ? [bin] : [bin, '--no-ports'];
    const text = await spawnTextWithTimeout(args, 3500);
    if (!text) return null;
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

async function runJunkScanOnce(app) {
  if (junkScanPromise) return junkScanPromise;
  junkScanPromise = (async () => {
    try {
      const bin = await resolveMacmonPath(app);
      if (!bin) return latestJunkScan;
      const text = await spawnTextWithTimeout([bin, '--scan-junk'], 10000);
      if (text) {
        latestJunkScan = JSON.parse(text);
        lastJunkScanAt = Date.now();
      }
    } catch (_) {}
    return latestJunkScan;
  })().finally(() => {
    junkScanPromise = null;
  });
  return junkScanPromise;
}

async function runDiskUsageScanOnce(app, targetPath = '', force = false) {
  const key = String(targetPath || '');
  if (diskUsageInFlight.has(key)) {
    return diskUsageInFlight.get(key);
  }
  if (diskUsageInFlight.size > 0 && !force) {
    return latestDiskUsage;
  }
  const seq = ++diskScanSeq;
  const p = (async () => {
    let parsed = null;
    try {
      const bin = await resolveMacmonPath(app);
      if (!bin) return latestDiskUsage;
      const args = key ? [bin, '--scan-disk', key] : [bin, '--scan-disk'];
      const text = await spawnTextWithTimeout(args, 15000);
      if (text) {
        parsed = JSON.parse(text);
        if (seq === diskScanSeq) {
          latestDiskUsage = parsed;
          lastDiskUsageAt = Date.now();
        }
      }
    } catch (_) {}
    return parsed || latestDiskUsage;
  })().finally(() => {
    diskUsageInFlight.delete(key);
  });
  diskUsageInFlight.set(key, p);
  return p;
}

async function resolveMissingIcons(paths, app) {
  const missing = [];
  const seen = new Set();
  for (const p of paths) {
    if (p && !iconCache.has(p) && !seen.has(p)) {
      const std = String(p).replace(/\\/g, '/');
      if (std.includes('\0') || std.split('/').includes('..') || (!std.startsWith('/Applications/') && !std.startsWith('/System/') && std !== '/Applications' && std !== '/System')) {
        iconCache.set(p, null);
        continue;
      }
      seen.add(p);
      missing.push(p);
      if (missing.length >= 16) break;
    }
  }
  if (missing.length === 0) return;

  const bin = await resolveMacmonPath(app);
  if (!bin) return;
  try {
    const text = await spawnTextWithTimeout([bin, '--icons', ...missing], 4000);
    if (text) {
      const parsed = JSON.parse(text);
      for (const m of missing) {
        iconCache.set(m, parsed?.[m] || null);
      }
    }
  } catch (_) {
    for (const m of missing) {
      if (!iconCache.has(m)) iconCache.set(m, null);
    }
  }
}

function isKnownDevPort(port) {
  if (port >= 3000 && port <= 9999) return true;
  const known = new Set([80, 443, 1433, 3306, 4000, 4200, 5000, 5173, 5174, 5432, 6379, 8000, 8080, 8443, 8888, 9000, 11434, 27017]);
  return known.has(port);
}

function recordPingSample(ms) {
  latestPingMs = ms;
  pingSamples.push(ms);
  if (pingSamples.length > 8) pingSamples.shift();
  if (pingSamples.length >= 2) {
    let diffSum = 0;
    for (let i = 1; i < pingSamples.length; i++) {
      diffSum += Math.abs(pingSamples[i] - pingSamples[i - 1]);
    }
    latestJitterMs = Math.round((diffSum / (pingSamples.length - 1)) * 10) / 10;
  } else {
    latestJitterMs = 0;
  }
}

async function measurePingOnce() {
  if (isPinging) return;
  isPinging = true;
  let tcpTimer = null;
  try {
    const t0 = Date.now();
    const sock = await Promise.race([
      tjs.connect('tcp', '1.1.1.1', 53),
      new Promise((_, reject) => {
        tcpTimer = setTimeout(() => reject(new Error('TCP_PING_TIMEOUT')), 2000);
      }),
    ]);
    const rtt = Date.now() - t0;
    try { sock.close(); } catch (_) {}
    if (rtt >= 1 && rtt < 5000) {
      recordPingSample(rtt);
      pingFailStreak = 0;
    }
  } catch (_) {
    try {
      const out = (await spawnTextWithTimeout(['/sbin/ping', '-c', '1', '-W', '1000', '1.1.1.1'], 2200)) || '';
      const m = out.match(/time=([0-9.]+)\s*ms/);
      if (m) {
        recordPingSample(Math.round(parseFloat(m[1]) * 10) / 10);
        pingFailStreak = 0;
      } else {
        pingFailStreak++;
        if (pingFailStreak >= 2) latestPingMs = null;
      }
    } catch (__) {
      pingFailStreak++;
      if (pingFailStreak >= 2) latestPingMs = null;
    }
  } finally {
    if (tcpTimer) clearTimeout(tcpTimer);
    lastPingAt = Date.now();
    isPinging = false;
  }
}

function computeWifiQuality(rssi, noise) {
  if (typeof rssi !== 'number' || rssi === 0 || rssi < -110) {
    return { qualityPercent: 0, bars: 0, qualityCode: 'none', label: 'Brak sygnału' };
  }
  const qualityPercent = Math.max(0, Math.min(100, Math.round(2 * (rssi + 100))));
  let bars = 1;
  let label = 'Słaba';
  let qualityCode = 'poor';
  if (rssi >= -55) {
    bars = 5;
    label = 'Doskonała';
    qualityCode = 'excellent';
  } else if (rssi >= -65) {
    bars = 4;
    label = 'Bardzo dobra';
    qualityCode = 'very_good';
  } else if (rssi >= -72) {
    bars = 3;
    label = 'Dobra';
    qualityCode = 'good';
  } else if (rssi >= -80) {
    bars = 2;
    label = 'Średnia';
    qualityCode = 'fair';
  }
  return { qualityPercent, bars, qualityCode, label };
}

async function collectTelemetry(app) {
  const now = Date.now();
  if (now - lastPingAt > 4000 && !isPinging) {
    measurePingOnce();
  }

  const needPorts =
    lastPortsScanAt === 0 ||
    (activeUiTab === 'procs' && activeUiProcsSub === 'dev') ||
    (now - lastPortsScanAt >= 5000);

  const [nativeData, sysBatt, sysWifi] = await Promise.all([
    runMacmon(app, needPorts),
    app.system.battery().catch(() => null),
    app.system.wifi().catch(() => null),
  ]);

  const macmonOk = Boolean(nativeData && typeof nativeData === 'object');
  if (macmonOk) {
    lastMacmonOkAt = now;
    if (needPorts && Array.isArray(nativeData.ports)) {
      lastPortsList = nativeData.ports;
      lastPortsScanAt = now;
    }
  }
  const macmonAgeMs = lastMacmonOkAt > 0 ? Math.max(0, now - lastMacmonOkAt) : null;

  const cpu = readCpuUsage(nativeData?.cpuMeta);

  // Memory
  const memRaw = nativeData?.memory || {
    total: 8589934592,
    used: 0,
    app: 0,
    wired: 0,
    compressed: 0,
    cached: 0,
    free: 8589934592,
    swapTotal: 0,
    swapUsed: 0,
    pressureLevel: 1,
  };
  const memPercent = memRaw.total > 0 ? Math.min(100, Math.round((memRaw.used / memRaw.total) * 1000) / 10) : 0;
  const memory = {
    ...memRaw,
    percent: memPercent,
    topProcesses: [],
  };

  // Top 10 Processes by CPU & RAM (from libproc rusage_info_v4)
  const rawProcs = Array.isArray(nativeData?.processes) ? nativeData.processes : [];
  const nextProcsMap = new Map();
  const dtProcsMs = prevProcsAt > 0 ? Math.max(100, now - prevProcsAt) : 0;
  const dtProcsNs = dtProcsMs * 1_000_000;
  const enrichedProcs = [];

  for (const p of rawProcs) {
    if (!p || !p.pid) continue;
    const cpuNs = Number(p.cpuNs) || 0;
    const memBytes = Number(p.mem) || 0;
    nextProcsMap.set(p.pid, cpuNs);

    let cpuPct = 0;
    if (dtProcsNs > 0 && prevProcs.has(p.pid)) {
      const prevNs = prevProcs.get(p.pid);
      const deltaNs = Math.max(0, cpuNs - prevNs);
      cpuPct = Math.round(((deltaNs / dtProcsNs) * 100) * 10) / 10;
    }

    const memPct = memRaw.total > 0 ? Math.round(((memBytes / memRaw.total) * 100) * 10) / 10 : 0;
    const iconPath = p.appPath || p.binPath || '';
    enrichedProcs.push({
      pid: p.pid,
      name: p.name || `pid-${p.pid}`,
      appPath: p.appPath || '',
      iconPath,
      memBytes,
      memPercent: memPct,
      cpuPercent: cpuPct,
      cpuNs,
    });
  }
  prevProcs = nextProcsMap;
  prevProcsAt = now;

  const topCpuRaw = [...enrichedProcs]
    .sort((a, b) => (b.cpuPercent - a.cpuPercent) || (b.cpuNs - a.cpuNs) || (b.memBytes - a.memBytes))
    .slice(0, 10);

  const topRamRaw = [...enrichedProcs]
    .sort((a, b) => (b.memBytes - a.memBytes) || (b.cpuPercent - a.cpuPercent))
    .slice(0, 10);

  const rawPorts = (needPorts && Array.isArray(nativeData?.ports)) ? nativeData.ports : lastPortsList;
  const sortedPorts = [...rawPorts]
    .map((pt) => {
      const portNum = Number(pt.port) || 0;
      const isDevPort = isKnownDevPort(portNum);
      return {
        port: portNum,
        pid: Number(pt.pid) || 0,
        name: pt.name || 'proces',
        appPath: pt.appPath || '',
        iconPath: pt.appPath || '',
        address: pt.address || '*',
        memBytes: Number(pt.mem) || 0,
        isDevPort,
      };
    })
    .sort((a, b) => (Number(b.isDevPort) - Number(a.isDevPort)) || (a.port - b.port));

  // Batch-resolve any missing native macOS icons for visible top processes & ports
  const iconPathsToResolve = [
    ...topCpuRaw.map((p) => p.iconPath),
    ...topRamRaw.map((p) => p.iconPath),
    ...sortedPorts.map((p) => p.iconPath),
  ];
  await resolveMissingIcons(iconPathsToResolve, app);

  cpu.topProcesses = topCpuRaw.map((p, idx) => ({
    rank: idx + 1,
    pid: p.pid,
    name: p.name,
    iconKey: p.iconPath || p.name,
    icon: iconCache.get(p.iconPath) || null,
    cpuPercent: p.cpuPercent,
    memBytes: p.memBytes,
    memPercent: p.memPercent,
  }));

  memory.topProcesses = topRamRaw.map((p, idx) => ({
    rank: idx + 1,
    pid: p.pid,
    name: p.name,
    iconKey: p.iconPath || p.name,
    icon: iconCache.get(p.iconPath) || null,
    memBytes: p.memBytes,
    memPercent: p.memPercent,
    cpuPercent: p.cpuPercent,
  }));

  const dev = {
    ports: sortedPorts.map((pt) => ({
      port: pt.port,
      pid: pt.pid,
      name: pt.name,
      address: pt.address,
      memBytes: pt.memBytes,
      isDevPort: pt.isDevPort,
      iconKey: pt.iconPath || pt.name,
      icon: iconCache.get(pt.iconPath) || null,
    })),
    docker: {
      running: Boolean(nativeData?.docker?.running),
      memoryBytes: Number(nativeData?.docker?.memoryBytes || 0),
      engine: nativeData?.docker?.engine || 'Docker',
    },
  };

  // Network throughput
  const netRaw = nativeData?.network || { rxBytes: 0, txBytes: 0, interface: 'en0', ip: '—' };
  let rxBps = 0;
  let txBps = 0;
  if (!sessionStartNet && netRaw.rxBytes > 0) {
    sessionStartNet = { rxBytes: netRaw.rxBytes, txBytes: netRaw.txBytes };
  }
  if (prevNet && now > prevNet.time) {
    const dtSec = (now - prevNet.time) / 1000;
    if (dtSec > 0.1) {
      const dRx = netRaw.rxBytes >= prevNet.rxBytes ? netRaw.rxBytes - prevNet.rxBytes : 0;
      const dTx = netRaw.txBytes >= prevNet.txBytes ? netRaw.txBytes - prevNet.txBytes : 0;
      rxBps = Math.round(dRx / dtSec);
      txBps = Math.round(dTx / dtSec);
    }
  }
  prevNet = {
    rxBytes: netRaw.rxBytes,
    txBytes: netRaw.txBytes,
    time: now,
  };

  const network = {
    interface: netRaw.interface || 'en0',
    ip: netRaw.ip || '—',
    router: netRaw.router || '—',
    dns: netRaw.dns || '—',
    rxBytesPerSec: rxBps,
    txBytesPerSec: txBps,
    rxMbps: Math.round(((rxBps * 8) / 1_000_000) * 100) / 100,
    txMbps: Math.round(((txBps * 8) / 1_000_000) * 100) / 100,
    totalRxBytes: netRaw.rxBytes,
    totalTxBytes: netRaw.txBytes,
    sessionRxBytes: sessionStartNet ? Math.max(0, netRaw.rxBytes - sessionStartNet.rxBytes) : 0,
    sessionTxBytes: sessionStartNet ? Math.max(0, netRaw.txBytes - sessionStartNet.txBytes) : 0,
    pingMs: latestPingMs,
    jitterMs: latestJitterMs,
  };

  // Wi-Fi
  const wExtra = nativeData?.wifiExtra || {};
  const rssi = typeof sysWifi?.rssi === 'number' && sysWifi.rssi !== 0 ? sysWifi.rssi : (wExtra.rssi ?? 0);
  const noise = typeof sysWifi?.noise === 'number' && sysWifi.noise !== 0 ? sysWifi.noise : (wExtra.noise ?? -95);
  const txRate = typeof sysWifi?.txRate === 'number' && sysWifi.txRate > 0 ? sysWifi.txRate : (wExtra.txRate ?? 0);
  const ssid = sysWifi?.ssid || wExtra.ssid || null;
  const snr = rssi !== 0 ? rssi - noise : 0;
  const { qualityPercent, bars, qualityCode, label } = computeWifiQuality(rssi, noise);

  const wifi = {
    ssid,
    phyMode: wExtra.phyMode || '',
    bssid: sysWifi?.bssid || null,
    interface: wExtra.interface || netRaw.interface || 'en0',
    rssi,
    noise,
    snr,
    txRate,
    channel: wExtra.channel || 0,
    band: wExtra.band || '—',
    widthMHz: wExtra.widthMHz || 0,
    powerOn: wExtra.powerOn !== false,
    qualityPercent,
    bars,
    qualityCode,
    label,
  };

  // Battery
  const bExtra = nativeData?.batteryExtra || {};
  const battery = {
    percent: sysBatt?.percent ?? 100,
    charging: sysBatt?.charging ?? false,
    plugged: sysBatt?.plugged ?? false,
    minutesRemaining: sysBatt?.minutesRemaining ?? null,
    cycleCount: bExtra.cycleCount ?? 0,
    healthPercent: bExtra.healthPercent ?? 100,
    designCapacity: bExtra.designCapacity ?? 0,
    nominalCapacity: bExtra.nominalCapacity ?? 0,
    voltageV: bExtra.voltageV ?? 0,
    amperageA: bExtra.amperageA ?? 0,
    systemLoadWatts: bExtra.systemLoadWatts ?? 0,
    powerInWatts: bExtra.powerInWatts ?? 0,
    adapterWatts: bExtra.adapterWatts ?? 0,
  };

  // GPU & Temps
  const gpu = nativeData?.gpu || {
    deviceUtilization: 0,
    rendererUtilization: 0,
    tilerUtilization: 0,
    vramUsed: 0,
    vramAlloc: 0,
    model: cpu.model,
  };

  const temps = nativeData?.temps || {
    cpu: 0,
    pCore: 0,
    eCore: 0,
    gpu: 0,
    soc: 0,
    maxDie: 0,
    ssd: 0,
    battery: 0,
    thermalState: 0,
  };

  // Disk
  let disk = nativeData?.disk || null;
  if (!disk) {
    try {
      const st = await tjs.statFs('/');
      const total = st.blocks * st.bsize;
      const free = st.bavail * st.bsize;
      disk = {
        name: 'Macintosh HD',
        total,
        free,
        freeStrict: free,
        used: Math.max(0, total - free),
      };
    } catch (_) {
      disk = { name: 'Macintosh HD', total: 0, free: 0, freeStrict: 0, used: 0 };
    }
  }
  disk.percent = disk.total > 0 ? Math.min(100, Math.round((disk.used / disk.total) * 1000) / 10) : 0;

  // Caffeinate (only treat our own managed process as active so toggle always works;
  // report external caffeinate separately without hijacking the UI button)
  const externalCaffeinate = Boolean(
    nativeData?.caffeinate?.active &&
    (!caffeinateProc || (Number(nativeData.caffeinate.pid) || 0) !== caffeinatePid)
  );
  caffeinateActive = Boolean(caffeinateProc);

  const rawBt = Array.isArray(nativeData?.bluetooth) ? nativeData.bluetooth : [];
  const connectedBases = new Map();
  const hasCaseForBase = new Set();
  for (const item of rawBt) {
    const base = item.baseName || item.name;
    if (!base) continue;
    if (item.part === 'case') {
      hasCaseForBase.add(base);
      caseBatteryCache.set(base, { ...item, cachedAt: now });
    } else if (item.part === 'left' || item.part === 'right') {
      connectedBases.set(base, item);
    }
  }
  const bluetooth = [...rawBt];
  for (const [base] of connectedBases.entries()) {
    if (!hasCaseForBase.has(base)) {
      const cachedCase = caseBatteryCache.get(base);
      if (cachedCase && now - (cachedCase.cachedAt || 0) < 30 * 60 * 1000) {
        bluetooth.push({ ...cachedCase, connected: true });
      }
    }
  }

  if (!latestJunkScan || now - lastJunkScanAt > 20 * 60 * 1000) {
    runJunkScanOnce(app).catch(() => {});
  }

  const snapshot = {
    timestamp: now,
    macmonOk,
    macmonAgeMs,
    host: tjs.hostName || 'Mac',
    user: tjs.system.userInfo?.userName || 'user',
    desktopWidgetMode,
    compactMode,
    caffeinateActive,
    caffeinateExternal: externalCaffeinate,
    autostart: autostartEnabled,
    autostartRequiresApproval,
    cpu,
    memory,
    network,
    wifi,
    gpu,
    temps,
    battery,
    bluetooth,
    disk,
    junk: latestJunkScan,
    diskUsage: latestDiskUsage,
    dev,
  };
  latestTelemetrySnapshot = snapshot;
  return snapshot;
}

function canSendAlert(key, cooldownMs = 300_000, now = Date.now()) {
  const prev = alertCooldowns.get(key) || 0;
  if (now - prev >= cooldownMs) {
    if (alertCooldowns.size > 64) {
      const oldestKey = alertCooldowns.keys().next().value;
      if (oldestKey !== undefined) alertCooldowns.delete(oldestKey);
    }
    alertCooldowns.set(key, now);
    return true;
  }
  return false;
}

function formatClockTime(ts) {
  const d = new Date(ts || Date.now());
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatAlertDuration(ms, isEn = false) {
  const totalSec = Math.max(1, Math.floor((Number(ms) || 0) / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 60) {
    return remSec > 0 ? `${totalMin}m ${remSec}s` : `${totalMin}m`;
  }
  const hrs = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

function pickThermalSource(temps, isEn = false) {
  const candidates = [
    { value: Number(temps?.maxDie) || 0, sensor: 'SoC Max Die' },
    { value: Number(temps?.cpu) || 0, sensor: 'CPU' },
    { value: Number(temps?.gpu) || 0, sensor: 'GPU' },
    { value: Number(temps?.soc) || 0, sensor: isEn ? 'SoC' : 'SoC' },
  ];
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].value > best.value) best = candidates[i];
  }
  return best;
}

function pickCpuCulprit(snapshot) {
  const top = snapshot?.cpu?.topProcesses?.[0];
  if (top && top.name && (Number(top.cpuPercent) || 0) >= 5) {
    return {
      name: top.name,
      pid: Number(top.pid) || 0,
      metric: `${Math.round(Number(top.cpuPercent) || 0)}% CPU`,
    };
  }
  const gpuUtil = Number(snapshot?.gpu?.deviceUtilization) || 0;
  if (gpuUtil >= 50) {
    return {
      name: 'GPU',
      pid: 0,
      metric: `${Math.round(gpuUtil)}% GPU`,
    };
  }
  if (top && top.name) {
    return {
      name: top.name,
      pid: Number(top.pid) || 0,
      metric: `${Math.round(Number(top.cpuPercent) || 0)}% CPU`,
    };
  }
  return null;
}

function pickRamCulprit(snapshot) {
  const top = snapshot?.memory?.topProcesses?.[0];
  if (top && top.name && (Number(top.memBytes) || 0) > 0) {
    const gb = (Number(top.memBytes) / (1024 ** 3)).toFixed(1);
    return {
      name: top.name,
      pid: Number(top.pid) || 0,
      metric: `${gb} GB RAM`,
    };
  }
  return null;
}

function getTopVisibleActiveAlert() {
  let best = null;
  for (const [id, alert] of activeAlerts.entries()) {
    if (dismissedAlerts.has(id)) continue;
    if (!best || (alert.priority || 0) > (best.priority || 0)) {
      best = alert;
    }
  }
  return best;
}

function pushSmartAlert(app, payload) {
  try {
    app?.push?.('smart-alert', payload);
  } catch (_) {}
}

function pushSmartAlertClear(app, id = null) {
  try {
    app?.push?.('smart-alert-clear', { id });
  } catch (_) {}
}

function syncActiveAlertToUi(app) {
  const top = getTopVisibleActiveAlert();
  if (top) {
    pushSmartAlert(app, top);
    return true;
  }
  return false;
}

export function resetSmartAlertsState() {
  alertCooldowns.clear();
  activeAlerts.clear();
  dismissedAlerts.clear();
  highTempSince = 0;
  highTempCoolSince = 0;
  highTempPeak = 0;
  highTempPeakSensor = 'SoC Max Die';
  highTempTopCulprit = null;
  highTempActive = false;
  memPressureSince = 0;
  memPressureCoolSince = 0;
  memPressureActive = false;
  batt10Since = 0;
  batt10Active = false;
  pingFailStreak = 0;
  wasOffline = false;
  offlineSince = 0;
  prevBattPct = null;
  alertedBatt15 = false;
  alertedBatt10 = false;
  alertedBatt80 = false;
}

export function checkSmartAlerts(snapshot, app) {
  if (!snapshot) return;
  const now = Number(snapshot.timestamp) || Date.now();
  const isEn = appLang === 'en';
  let resolvedToShow = null;
  let infoToShow = null;

  // 1. High CPU / GPU / SoC Temperature (>= 85°C for >= 30s, resolves < 78°C for >= 15s)
  const { value: maxTemp, sensor: hotSensor } = pickThermalSource(snapshot.temps, isEn);
  const currentCpuCulprit = pickCpuCulprit(snapshot);

  if (maxTemp >= alertThermalThresholdC) {
    highTempCoolSince = 0;
    if (!highTempSince) {
      highTempSince = now;
      highTempPeak = maxTemp;
      highTempPeakSensor = hotSensor;
      highTempTopCulprit = currentCpuCulprit;
    } else {
      if (maxTemp >= highTempPeak) {
        highTempPeak = maxTemp;
        highTempPeakSensor = hotSensor;
      }
      if (currentCpuCulprit) {
        highTempTopCulprit = currentCpuCulprit;
      }
    }

    if (!highTempActive && now - highTempSince >= ALERT_TEMP_TRIGGER_MS) {
      highTempActive = true;
      dismissedAlerts.delete('high-temp');
    }

    if (highTempActive) {
      const snooze = dismissedAlerts.get('high-temp');
      if (
        snooze &&
        maxTemp >= alertThermalEscalateC &&
        maxTemp >= (Number(snooze.value) || 0) + ALERT_TEMP_ESCALATE_DELTA_C
      ) {
        dismissedAlerts.delete('high-temp');
      }

      const elapsed = now - highTempSince;
      const culprit = currentCpuCulprit || highTempTopCulprit;
      const sensorLabel = hotSensor || highTempPeakSensor;
      const peakPart = highTempPeak > maxTemp + 0.4
        ? (isEn ? ` (peak ${highTempPeak.toFixed(1)}°C)` : ` (szczyt ${highTempPeak.toFixed(1)}°C)`)
        : '';
      activeAlerts.set('high-temp', {
        id: 'high-temp',
        status: 'active',
        level: 'crit',
        priority: 100,
        title: isEn ? '🔥 High System Temperature' : '🔥 Wysoka temperatura układu',
        body: isEn
          ? `Now ${maxTemp.toFixed(1)}°C${peakPart} · ${sensorLabel}`
          : `Teraz ${maxTemp.toFixed(1)}°C${peakPart} · ${sensorLabel}`,
        meta: isEn
          ? `since ${formatClockTime(highTempSince)} · ${formatAlertDuration(elapsed, true)}`
          : `od ${formatClockTime(highTempSince)} · trwa ${formatAlertDuration(elapsed, false)}`,
        culprit,
        action: { tab: 'top-cpu', label: isEn ? 'Processes →' : 'Procesy →' },
        startedAt: highTempSince,
        updatedAt: now,
        resolvedAt: null,
        sensor: sensorLabel,
        currentValue: maxTemp,
        peakValue: highTempPeak,
        autoHideMs: null,
        timestamp: now,
      });
    }
  } else if (highTempActive) {
    // Active thermal episode is cooling down — use hysteresis (< 78°C for 15s)
    if (maxTemp < alertThermalResolveC) {
      if (!highTempCoolSince) highTempCoolSince = now;
      if (now - highTempCoolSince >= ALERT_TEMP_RESOLVE_MS) {
        const wasDismissed = dismissedAlerts.has('high-temp');
        const started = highTempSince;
        const peak = highTempPeak;
        const culprit = highTempTopCulprit;
        const duration = now - started;

        highTempActive = false;
        highTempSince = 0;
        highTempCoolSince = 0;
        highTempPeak = 0;
        highTempTopCulprit = null;
        activeAlerts.delete('high-temp');
        dismissedAlerts.delete('high-temp');

        if (!wasDismissed) {
          resolvedToShow = {
            id: 'high-temp',
            status: 'resolved',
            level: 'good',
            priority: 100,
            title: isEn ? '✓ Temperature Back to Normal' : '✓ Temperatura wróciła do normy',
            body: isEn
              ? `Now ${maxTemp.toFixed(1)}°C · peak ${peak.toFixed(1)}°C at ${formatClockTime(started)} (${formatAlertDuration(duration, true)})`
              : `Teraz ${maxTemp.toFixed(1)}°C · szczyt ${peak.toFixed(1)}°C o ${formatClockTime(started)} (${formatAlertDuration(duration, false)})`,
            meta: isEn ? `cooled ${formatClockTime(now)}` : `schłodzono ${formatClockTime(now)}`,
            culprit,
            action: { tab: 'top-cpu', label: isEn ? 'Processes →' : 'Procesy →' },
            startedAt: started,
            updatedAt: now,
            resolvedAt: now,
            sensor: highTempPeakSensor,
            currentValue: maxTemp,
            peakValue: peak,
            autoHideMs: 15_000,
            timestamp: now,
          };
        }
      } else {
        // Cooling in progress — update banner live so user sees temperature dropping immediately
        const elapsed = now - highTempSince;
        activeAlerts.set('high-temp', {
          id: 'high-temp',
          status: 'active',
          level: 'warn',
          priority: 100,
          title: isEn ? '🌡 Cooling Down' : '🌡 Temperatura spada',
          body: isEn
            ? `Now ${maxTemp.toFixed(1)}°C (peak ${highTempPeak.toFixed(1)}°C) · stabilizing...`
            : `Teraz ${maxTemp.toFixed(1)}°C (szczyt ${highTempPeak.toFixed(1)}°C) · stabilizacja...`,
          meta: isEn
            ? `since ${formatClockTime(highTempSince)} · ${formatAlertDuration(elapsed, true)}`
            : `od ${formatClockTime(highTempSince)} · trwa ${formatAlertDuration(elapsed, false)}`,
          culprit: currentCpuCulprit || highTempTopCulprit,
          action: { tab: 'top-cpu', label: isEn ? 'Processes →' : 'Procesy →' },
          startedAt: highTempSince,
          updatedAt: now,
          resolvedAt: null,
          sensor: highTempPeakSensor,
          currentValue: maxTemp,
          peakValue: highTempPeak,
          autoHideMs: null,
          timestamp: now,
        });
      }
    } else {
      // Hysteresis band (78°C - 84.9°C): stay active without flickering
      highTempCoolSince = 0;
      const elapsed = now - highTempSince;
      activeAlerts.set('high-temp', {
        id: 'high-temp',
        status: 'active',
        level: 'crit',
        priority: 100,
        title: isEn ? '🔥 High System Temperature' : '🔥 Wysoka temperatura układu',
        body: isEn
          ? `Now ${maxTemp.toFixed(1)}°C (peak ${highTempPeak.toFixed(1)}°C) · ${highTempPeakSensor}`
          : `Teraz ${maxTemp.toFixed(1)}°C (szczyt ${highTempPeak.toFixed(1)}°C) · ${highTempPeakSensor}`,
        meta: isEn
          ? `since ${formatClockTime(highTempSince)} · ${formatAlertDuration(elapsed, true)}`
          : `od ${formatClockTime(highTempSince)} · trwa ${formatAlertDuration(elapsed, false)}`,
        culprit: currentCpuCulprit || highTempTopCulprit,
        action: { tab: 'top-cpu', label: isEn ? 'Processes →' : 'Procesy →' },
        startedAt: highTempSince,
        updatedAt: now,
        resolvedAt: null,
        sensor: highTempPeakSensor,
        currentValue: maxTemp,
        peakValue: highTempPeak,
        autoHideMs: null,
        timestamp: now,
      });
    }
  } else {
    highTempSince = 0;
    highTempCoolSince = 0;
    highTempPeak = 0;
    highTempTopCulprit = null;
  }

  // 2. Memory Pressure (LIVE with auto-resolve) / Single-process Memory Leak
  const pressure = snapshot.memory?.pressureLevel || 1;
  const ramCulprit = pickRamCulprit(snapshot);
  const topRamProc = snapshot.memory?.topProcesses?.[0];
  const fiveGB = 5 * 1024 * 1024 * 1024;
  if (pressure >= 4) {
    memPressureCoolSince = 0;
    if (!memPressureActive) {
      memPressureActive = true;
      memPressureSince = now;
      dismissedAlerts.delete('mem-pressure');
    }
    const elapsed = now - memPressureSince;
    const swapGb = ((snapshot.memory?.swapUsed || 0) / 1e9).toFixed(1);
    const ramPct = Math.round(snapshot.memory?.percent || 0);
    activeAlerts.set('mem-pressure', {
      id: 'mem-pressure',
      status: 'active',
      level: 'crit',
      priority: 80,
      title: isEn ? '⚠️ Critical Memory Pressure' : '⚠️ Krytyczne obciążenie RAM',
      body: isEn
        ? `RAM ${ramPct}% · Swap ${swapGb} GB`
        : `RAM ${ramPct}% · Swap ${swapGb} GB`,
      meta: isEn
        ? `since ${formatClockTime(memPressureSince)} · ${formatAlertDuration(elapsed, true)}`
        : `od ${formatClockTime(memPressureSince)} · trwa ${formatAlertDuration(elapsed, false)}`,
      culprit: ramCulprit,
      action: { tab: 'top-ram', label: 'RAM →' },
      startedAt: memPressureSince,
      updatedAt: now,
      resolvedAt: null,
      currentValue: ramPct,
      autoHideMs: null,
      timestamp: now,
    });
  } else if (memPressureActive && pressure <= 2) {
    if (!memPressureCoolSince) memPressureCoolSince = now;
    if (now - memPressureCoolSince >= ALERT_PRESSURE_RESOLVE_MS) {
      const wasDismissed = dismissedAlerts.has('mem-pressure');
      const started = memPressureSince;
      memPressureActive = false;
      memPressureSince = 0;
      memPressureCoolSince = 0;
      activeAlerts.delete('mem-pressure');
      dismissedAlerts.delete('mem-pressure');
      if (!wasDismissed && !resolvedToShow) {
        resolvedToShow = {
          id: 'mem-pressure',
          status: 'resolved',
          level: 'good',
          priority: 80,
          title: isEn ? '✓ Memory Pressure Normalized' : '✓ Obciążenie RAM wróciło do normy',
          body: isEn
            ? `RAM ${Math.round(snapshot.memory?.percent || 0)}% · pressure is nominal again.`
            : `RAM ${Math.round(snapshot.memory?.percent || 0)}% · ciśnienie pamięci znów w normie.`,
          meta: formatClockTime(now),
          culprit: null,
          action: { tab: 'top-ram', label: 'RAM →' },
          startedAt: started,
          updatedAt: now,
          resolvedAt: now,
          autoHideMs: 12_000,
          timestamp: now,
        };
      }
    }
  } else if (memPressureActive) {
    memPressureCoolSince = 0;
    const elapsed = now - memPressureSince;
    const swapGb = ((snapshot.memory?.swapUsed || 0) / 1e9).toFixed(1);
    const ramPct = Math.round(snapshot.memory?.percent || 0);
    activeAlerts.set('mem-pressure', {
      id: 'mem-pressure',
      status: 'active',
      level: 'crit',
      priority: 80,
      title: isEn ? '⚠️ Critical Memory Pressure' : '⚠️ Krytyczne obciążenie RAM',
      body: `RAM ${ramPct}% · Swap ${swapGb} GB`,
      meta: isEn
        ? `since ${formatClockTime(memPressureSince)} · ${formatAlertDuration(elapsed, true)}`
        : `od ${formatClockTime(memPressureSince)} · trwa ${formatAlertDuration(elapsed, false)}`,
      culprit: ramCulprit,
      action: { tab: 'top-ram', label: 'RAM →' },
      startedAt: memPressureSince,
      updatedAt: now,
      resolvedAt: null,
      currentValue: ramPct,
      autoHideMs: null,
      timestamp: now,
    });
  } else {
    memPressureCoolSince = 0;
    if (
      topRamProc &&
      topRamProc.memBytes >= fiveGB &&
      (snapshot.memory?.percent || 0) >= 85 &&
      canSendAlert(`mem-leak-${topRamProc.pid}`, 600_000, now)
    ) {
      infoToShow = {
        id: `mem-leak-${topRamProc.pid}`,
        status: 'info',
        level: 'warn',
        priority: 40,
        title: isEn ? `⚠️ High RAM Usage: ${topRamProc.name}` : `⚠️ Wysokie zużycie RAM: ${topRamProc.name}`,
        body: isEn
          ? `PID ${topRamProc.pid} is using ${(topRamProc.memBytes / (1024 ** 3)).toFixed(1)} GB RAM (${Math.round(snapshot.memory?.percent || 0)}% total).`
          : `PID ${topRamProc.pid} zajmuje ${(topRamProc.memBytes / (1024 ** 3)).toFixed(1)} GB RAM (łącznie ${Math.round(snapshot.memory?.percent || 0)}%).`,
        meta: formatClockTime(now),
        culprit: ramCulprit,
        action: { tab: 'top-ram', label: 'RAM →' },
        startedAt: now,
        updatedAt: now,
        autoHideMs: 15_000,
        timestamp: now,
      };
    }
  }

  // 3. Battery thresholds (batt-10 LIVE with auto-resolve on charge, batt-15 & batt-80 timed info)
  const bPct = snapshot.battery?.percent ?? 100;
  const charging = Boolean(snapshot.battery?.charging || snapshot.battery?.plugged);
  if (!charging) {
    alertedBatt80 = false;
    if (bPct <= 10) {
      if (!batt10Active) {
        batt10Active = true;
        batt10Since = now;
        alertedBatt10 = true;
        alertedBatt15 = true;
        dismissedAlerts.delete('batt-10');
      }
      activeAlerts.set('batt-10', {
        id: 'batt-10',
        status: 'active',
        level: 'crit',
        priority: 90,
        title: isEn ? '🚨 Critical Battery (≤ 10%)' : '🚨 Krytyczna bateria (≤ 10%)',
        body: isEn
          ? `Only ${bPct}% remaining — connect power adapter.`
          : `Pozostało tylko ${bPct}% — podłącz zasilacz.`,
        meta: isEn ? `since ${formatClockTime(batt10Since)}` : `od ${formatClockTime(batt10Since)}`,
        culprit: null,
        action: { tab: 'power', label: isEn ? 'Battery →' : 'Bateria →' },
        startedAt: batt10Since,
        updatedAt: now,
        resolvedAt: null,
        currentValue: bPct,
        autoHideMs: null,
        timestamp: now,
      });
    } else if (bPct <= 15 && bPct > 10 && !alertedBatt15) {
      alertedBatt15 = true;
      infoToShow = infoToShow || {
        id: 'batt-15',
        status: 'info',
        level: 'warn',
        priority: 45,
        title: isEn ? '🔋 Low Battery Warning (15%)' : '🔋 Niski poziom baterii (15%)',
        body: isEn
          ? `Battery dropped to ${bPct}%. Consider connecting charger.`
          : `Poziom baterii spadł do ${bPct}%. Warto podłączyć zasilacz.`,
        meta: formatClockTime(now),
        culprit: null,
        action: { tab: 'power', label: isEn ? 'Battery →' : 'Bateria →' },
        startedAt: now,
        updatedAt: now,
        autoHideMs: 15_000,
        timestamp: now,
      };
    }
  } else {
    if (batt10Active) {
      const wasDismissed = dismissedAlerts.has('batt-10');
      const started = batt10Since;
      batt10Active = false;
      batt10Since = 0;
      activeAlerts.delete('batt-10');
      dismissedAlerts.delete('batt-10');
      if (!wasDismissed && !resolvedToShow) {
        resolvedToShow = {
          id: 'batt-10',
          status: 'resolved',
          level: 'good',
          priority: 90,
          title: isEn ? '⚡ Charger Connected' : '⚡ Podłączono zasilacz',
          body: isEn
            ? `Battery is now charging (${bPct}%).`
            : `Bateria ładuje się (${bPct}%).`,
          meta: formatClockTime(now),
          culprit: null,
          action: { tab: 'power', label: isEn ? 'Battery →' : 'Bateria →' },
          startedAt: started,
          updatedAt: now,
          resolvedAt: now,
          autoHideMs: 10_000,
          timestamp: now,
        };
      }
    }
    if (bPct > 15) alertedBatt15 = false;
    if (bPct > 10) alertedBatt10 = false;
    if (alertBatt80Enabled && prevBattPct !== null && prevBattPct < 80 && bPct >= 80 && !alertedBatt80) {
      alertedBatt80 = true;
      infoToShow = infoToShow || {
        id: 'batt-80',
        status: 'info',
        level: 'good',
        priority: 20,
        title: isEn ? '⚡ Battery Charged to 80%' : '⚡ Bateria naładowana w 80%',
        body: isEn
          ? 'Reached 80% — optimal level for battery longevity.'
          : 'Osiągnięto 80% — optymalny poziom dla żywotności ogniwa.',
        meta: formatClockTime(now),
        culprit: null,
        action: null,
        startedAt: now,
        updatedAt: now,
        autoHideMs: 12_000,
        timestamp: now,
      };
    }
  }
  prevBattPct = bPct;

  // 4. Internet connectivity (LIVE with auto-resolve on reconnect)
  const wifiOff = (snapshot.wifi?.bars || 0) === 0 && (!snapshot.network?.ip || snapshot.network.ip === '—');
  if (wifiOff || pingFailStreak >= 3) {
    if (!wasOffline) {
      wasOffline = true;
      offlineSince = now;
      dismissedAlerts.delete('net-lost');
    }
    const elapsed = now - offlineSince;
    activeAlerts.set('net-lost', {
      id: 'net-lost',
      status: 'active',
      level: 'crit',
      priority: 70,
      title: isEn ? '📡 Internet Connection Lost' : '📡 Brak połączenia z internetem',
      body: isEn
        ? 'No network response (Ping / Wi-Fi unavailable).'
        : 'Brak odpowiedzi z sieci (Ping / Wi-Fi niedostępne).',
      meta: isEn
        ? `since ${formatClockTime(offlineSince)} · ${formatAlertDuration(elapsed, true)}`
        : `od ${formatClockTime(offlineSince)} · trwa ${formatAlertDuration(elapsed, false)}`,
      culprit: null,
      action: { tab: 'network', label: isEn ? 'Network →' : 'Sieć →' },
      startedAt: offlineSince,
      updatedAt: now,
      resolvedAt: null,
      autoHideMs: null,
      timestamp: now,
    });
  } else if (!wifiOff && pingFailStreak === 0 && latestPingMs !== null && wasOffline) {
    const wasDismissed = dismissedAlerts.has('net-lost');
    const started = offlineSince;
    const duration = now - started;
    wasOffline = false;
    offlineSince = 0;
    activeAlerts.delete('net-lost');
    dismissedAlerts.delete('net-lost');
    if (!wasDismissed && !resolvedToShow) {
      resolvedToShow = {
        id: 'net-lost',
        status: 'resolved',
        level: 'good',
        priority: 70,
        title: isEn ? '✅ Internet Restored' : '✅ Internet przywrócony',
        body: isEn
          ? `Online again (Ping ${latestPingMs} ms · outage ${formatAlertDuration(duration, true)}).`
          : `Sieć znów odpowiada (Ping ${latestPingMs} ms · przerwa ${formatAlertDuration(duration, false)}).`,
        meta: formatClockTime(now),
        culprit: null,
        action: { tab: 'network', label: isEn ? 'Network →' : 'Sieć →' },
        startedAt: started,
        updatedAt: now,
        resolvedAt: now,
        autoHideMs: 10_000,
        timestamp: now,
      };
    }
  }

  // Push highest-priority active live alert, or a newly resolved / info alert if no higher-priority live alert is shown
  const topActive = getTopVisibleActiveAlert();
  if (topActive) {
    pushSmartAlert(app, topActive);
  } else if (resolvedToShow) {
    pushSmartAlert(app, resolvedToShow);
  } else if (infoToShow) {
    pushSmartAlert(app, infoToShow);
  }
}

function updateTrayMenu(app, snapshot) {
  try {
    const isEn = appLang === 'en';
    const cpuPct = Math.round(snapshot?.cpu?.totalPercent || 0);
    const ramPct = Math.round(snapshot?.memory?.percent || 0);
    const maxTemp = Math.round(
      Math.max(
        snapshot?.temps?.maxDie || 0,
        snapshot?.temps?.cpu || 0,
        snapshot?.temps?.gpu || 0
      )
    );
    const activeAlert = getTopVisibleActiveAlert();
    const hasCritAlert = Boolean(activeAlert && activeAlert.level === 'crit');
    // U+2007 (FIGURE SPACE) has the exact same pixel width as digits (0-9) in macOS SF font.
    // Fixed 2-digit padding prevents menu bar width jumping/jittering every second.
    const cpuStr = String(Math.min(99, Math.max(0, cpuPct))).padStart(2, '\u2007');
    const ramStr = String(Math.min(99, Math.max(0, ramPct))).padStart(2, '\u2007');
    const tempStr = maxTemp > 0 ? `${maxTemp}°` : '--°';
    const alertPrefix = hasCritAlert ? '⚠ ' : '';

    let trayTitle = `${alertPrefix}CPU ${cpuStr}% · RAM ${ramStr}%`;
    if (trayDisplayMode === 'cpu-temp') {
      trayTitle = `${alertPrefix}CPU ${cpuStr}% · ${tempStr}`;
    } else if (trayDisplayMode === 'icon-only') {
      trayTitle = hasCritAlert ? '⚠' : '';
    }

    app.tray.set({
      title: trayTitle,
      icon: hasCritAlert ? 'sf:exclamationmark.triangle.fill' : 'sf:gauge.with.dots.needle.67percent',
      tooltip: hasCritAlert && activeAlert?.title
        ? `Latata.Hub — ${activeAlert.title}`
        : 'Latata.Hub — macOS System Monitor',
      menu: [
        { id: 'show', label: isEn ? 'Show / Focus Latata.Hub (⌘⇧L)' : 'Pokaż Latata.Hub (⌘⇧L)' },
        {
          id: 'toggle-layer',
          label: isEn ? 'Always on Top (Pin)' : 'Zawsze na wierzchu (Przypnij)',
          checked: !desktopWidgetMode,
        },
        {
          id: 'toggle-compact',
          label: isEn ? 'Widget Size (356×548)' : 'Rozmiar widżetu (356×548)',
          checked: compactMode,
        },
        {
          id: 'toggle-tooltips',
          label: tooltipsEnabled
            ? (isEn ? 'Tooltips: ON' : 'Wskazówki (Tooltipy): ON')
            : (isEn ? 'Tooltips: OFF' : 'Wskazówki (Tooltipy): OFF'),
          checked: tooltipsEnabled,
        },
        {
          id: 'toggle-autostart',
          label: isEn ? 'Launch at Login' : 'Uruchamiaj przy starcie (Autostart)',
          checked: autostartEnabled,
        },
        { separator: true },
        { id: 'quit', label: isEn ? 'Quit Latata.Hub' : 'Zakończ Latata.Hub' },
      ],
    });
  } catch (_) {}
}

export const api = {
  async uiHello({ visible = true } = {}, app) {
    lastUiHeartbeatAt = Date.now();
    uiVisible = Boolean(visible);
    resetUiPushCache();
    syncActiveAlertToUi(app);
    return {
      ok: true,
      desktopWidgetMode,
      compactMode,
      caffeinateActive,
      tooltipsEnabled,
      autostartEnabled,
      autostartRequiresApproval,
      activeAlert: getTopVisibleActiveAlert(),
    };
  },

  async dismissAlert({ id = '' } = {}, app) {
    const key = String(id || '').trim();
    if (key) {
      const existing = activeAlerts.get(key);
      dismissedAlerts.set(key, {
        dismissedAt: Date.now(),
        value: existing?.currentValue || 0,
      });
    }
    if (!syncActiveAlertToUi(app)) {
      pushSmartAlertClear(app, key || null);
    }
    return { ok: true, dismissedId: key || null };
  },

  async setActiveView({ tab = 'dashboard', sub = 'top-cpu' } = {}, _app) {
    activeUiTab = String(tab || 'dashboard');
    activeUiProcsSub = String(sub || 'top-cpu');
    if (activeUiTab === 'procs' && activeUiProcsSub === 'dev') {
      lastPortsScanAt = 0; // force fresh TCP socket scan on next tick
    }
    return { ok: true, tab: activeUiTab, sub: activeUiProcsSub };
  },

  async setAlertConfig({ thermalProfile, batt80Enabled, trayMode } = {}, app) {
    if (thermalProfile === 'quiet') {
      alertThermalThresholdC = 92;
      alertThermalResolveC = 84;
      alertThermalEscalateC = 99;
    } else if (thermalProfile === 'aggressive') {
      alertThermalThresholdC = 80;
      alertThermalResolveC = 73;
      alertThermalEscalateC = 90;
    } else if (thermalProfile === 'standard') {
      alertThermalThresholdC = 85;
      alertThermalResolveC = 78;
      alertThermalEscalateC = 95;
    }
    if (typeof batt80Enabled === 'boolean') {
      alertBatt80Enabled = batt80Enabled;
    }
    if (trayMode === 'cpu-ram' || trayMode === 'cpu-temp' || trayMode === 'icon-only') {
      trayDisplayMode = trayMode;
      if (latestTelemetrySnapshot) {
        updateTrayMenu(app, latestTelemetrySnapshot);
      }
    }
    return {
      ok: true,
      thermalThresholdC: alertThermalThresholdC,
      thermalResolveC: alertThermalResolveC,
      batt80Enabled: alertBatt80Enabled,
      trayMode: trayDisplayMode,
    };
  },

  async uiHeartbeat({ visible } = {}, _app) {
    lastUiHeartbeatAt = Date.now();
    if (typeof visible === 'boolean') {
      uiVisible = visible;
    }
    return { ok: true };
  },

  async setUiVisibility({ visible = true } = {}, app) {
    lastUiHeartbeatAt = Date.now();
    const prev = uiVisible;
    uiVisible = Boolean(visible);
    if (uiVisible && !prev && latestTelemetrySnapshot) {
      try {
        app?.push?.('telemetry', buildPushSnapshot(latestTelemetrySnapshot));
      } catch (_) {}
    }
    return { ok: true, visible: uiVisible };
  },

  async setLanguage({ lang } = {}, app) {
    lastUiHeartbeatAt = Date.now();
    appLang = lang === 'en' ? 'en' : 'pl';
    try {
      if (latestTelemetrySnapshot) {
        updateTrayMenu(app, latestTelemetrySnapshot);
        if (activeAlerts.size > 0) {
          checkSmartAlerts(latestTelemetrySnapshot, app);
        }
      } else {
        const snap = await collectTelemetry(app);
        updateTrayMenu(app, snap);
      }
    } catch (_) {}
    return { ok: true, lang: appLang };
  },

  async getSnapshot(_params, app) {
    return await collectTelemetry(app);
  },

  async toggleWidgetLayer({ value } = {}, app) {
    desktopWidgetMode = typeof value === 'boolean' ? value : !desktopWidgetMode;
    if (desktopWidgetMode) {
      await app.win.setAlwaysOnTop(false);
      await app.win.setLevel('normal');
    } else {
      await app.win.setLevel('floating');
      await app.win.setAlwaysOnTop(true);
    }
    return { desktopWidgetMode };
  },

  async toggleCompactMode({ value } = {}, app) {
    compactMode = typeof value === 'boolean' ? value : !compactMode;
    if (compactMode) {
      await app.win.setSize(356, 548);
    } else {
      await app.win.setSize(356, 760);
    }
    return { compactMode };
  },

  async setTooltipsState({ enabled } = {}, app) {
    tooltipsEnabled = typeof enabled === 'boolean' ? enabled : !tooltipsEnabled;
    return { tooltipsEnabled };
  },

  async getAutostartState(_params, app) {
    const state = await getLaunchAtLogin(app);
    return { ok: true, ...state };
  },

  async toggleAutostart({ value } = {}, app) {
    const target = typeof value === 'boolean' ? value : !autostartEnabled;
    const res = await setLaunchAtLogin(app, target);
    if (latestTelemetrySnapshot) {
      latestTelemetrySnapshot.autostart = res.enabled;
      latestTelemetrySnapshot.autostartRequiresApproval = Boolean(res.requiresApproval);
      updateTrayMenu(app, latestTelemetrySnapshot);
    }
    try {
      app.push('autostart-mode', {
        autostartEnabled: res.enabled,
        requiresApproval: Boolean(res.requiresApproval),
      });
    } catch (_) {}
    return res;
  },

  async snapLeft(_params, app) {
    await app.win.setPosition(16, 220);
    return { ok: true };
  },

  async openExternal({ url = '' } = {}, app) {
    if (!url) return { ok: false };
    const str = String(url);
    if (!str.startsWith('https://') && !str.startsWith('http://') && !str.startsWith('mailto:')) {
      return { ok: false, error: 'INVALID_URL' };
    }
    try {
      if (typeof app.openURL === 'function') {
        await app.openURL(str);
      } else {
        const proc = tjs.spawn(['/usr/bin/open', str], { stdout: 'ignore', stderr: 'ignore' });
        await proc.wait();
      }
      return { ok: true };
    } catch (_) {
      return { ok: false };
    }
  },

  async toggleCaffeinate({ value } = {}, app) {
    const target = typeof value === 'boolean' ? value : !caffeinateActive;
    if (target) {
      if (!caffeinateActive) {
        try {
          const myPid = tjs.pid || 0;
          const args = myPid > 1 ? ['-dis', '-w', String(myPid)] : ['-dis'];
          const proc = tjs.spawn(['/usr/bin/caffeinate', ...args], {
            stdout: 'ignore',
            stderr: 'ignore',
          });
          caffeinateProc = proc;
          caffeinatePid = proc.pid || 0;
          caffeinateActive = true;
          if (proc?.wait) {
            proc.wait().then(() => {
              if (caffeinateProc !== proc) return;
              caffeinateActive = false;
              caffeinatePid = 0;
              caffeinateProc = null;
              try {
                app.push('caffeinate-state', { caffeinateActive: false });
                app.push('caffeinate-mode', { caffeinateActive: false });
              } catch (_) {}
            }).catch(() => {});
          }
        } catch (_) {}
      }
    } else {
      try {
        if (caffeinateProc) {
          caffeinateProc.kill();
          caffeinateProc = null;
        }
      } catch (_) {}
      caffeinateActive = false;
      caffeinatePid = 0;
    }
    try {
      app.push('caffeinate-state', { caffeinateActive });
      app.push('caffeinate-mode', { caffeinateActive });
    } catch (_) {}
    return { caffeinateActive };
  },

  async cleanRamAndDns(_params, app) {
    const bin = await resolveMacmonPath(app);
    if (bin) {
      try {
        const proc = tjs.spawn([bin, '--flush-cache'], {
          stdout: 'pipe',
          stderr: 'ignore',
        });
        await proc.wait();
      } catch (_) {}
    }

    const afterSnap = await collectTelemetry(app);
    latestTelemetrySnapshot = afterSnap;
    app.push('telemetry', buildPushSnapshot(afterSnap));
    return {
      ok: true,
      freeBytes: afterSnap?.memory?.free || 0,
      cachedBytes: afterSnap?.memory?.cached || 0,
    };
  },

  async scanSystemJunk(_params, app) {
    const scan = await runJunkScanOnce(app);
    return scan || { totalBytes: 0, categories: [] };
  },

  async scanDiskUsage({ path = '' } = {}, app) {
    const rawPath = path ? String(path).replace(/\\/g, '/').trim() : '';
    if (rawPath.includes('\0') || rawPath.split('/').includes('..')) {
      return { ok: false, error: 'INVALID_PATH', topDirs: [], topFiles: [] };
    }
    if (rawPath && !isAllowedUserPath(rawPath)) {
      return { ok: false, error: 'INVALID_PATH', topDirs: [], topFiles: [] };
    }
    currentDiskUsagePath = rawPath;
    const scan = await runDiskUsageScanOnce(app, currentDiskUsagePath, true);
    return scan || { ok: false, topDirs: [], topFiles: [] };
  },

  async revealInFinder({ path = '' } = {}, app) {
    if (!path) return { ok: false, error: 'EMPTY_PATH' };
    const std = String(path).replace(/\\/g, '/').trim();
    if (!isAllowedUserPath(std)) {
      return { ok: false, error: 'INVALID_PATH' };
    }
    const bin = await resolveMacmonPath(app);
    if (!bin) return { ok: false, error: 'NO_MACMON' };
    try {
      const proc = tjs.spawn([bin, '--reveal', std], {
        stdout: 'pipe',
        stderr: 'ignore',
      });
      const text = proc.stdout ? await proc.stdout.text() : '';
      await proc.wait();
      return text ? JSON.parse(text) : { ok: true };
    } catch (_) {
      return { ok: false, error: 'SPAWN_FAILED' };
    }
  },

  async openPrivacySettings(_params, app) {
    try {
      await tjs.spawn(['/usr/bin/open', 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'], { stdout: 'ignore', stderr: 'ignore' }).wait().catch(() => {});
    } catch (_) {}
    return { ok: true };
  },

  async cleanSystemJunk({ categories } = {}, app) {
    if (!Array.isArray(categories) || categories.length === 0) {
      return { ok: false, error: 'EMPTY_CATEGORIES' };
    }
    const cats = categories.map((c) => String(c)).filter((c) => VALID_JUNK_CATEGORIES.has(c));
    if (cats.length === 0 || cats.length !== categories.length) {
      return { ok: false, error: 'INVALID_CATEGORIES' };
    }
    const bin = await resolveMacmonPath(app);
    if (!bin) {
      return { ok: false, error: 'NO_MACMON' };
    }
    try {
      const proc = tjs.spawn([bin, '--clean-junk', ...cats], {
        stdout: 'pipe',
        stderr: 'ignore',
      });
      const text = proc.stdout ? await proc.stdout.text() : '';
      await proc.wait();
      const parsed = text ? JSON.parse(text) : { ok: false };
      if (parsed?.scan) {
        latestJunkScan = parsed.scan;
        lastJunkScanAt = Date.now();
      }
      const afterSnap = await collectTelemetry(app);
      latestTelemetrySnapshot = afterSnap;
      app.push('telemetry', afterSnap);
      return parsed;
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  },

  async killProcess({ pid, force = false, name = '' } = {}, app) {
    const targetPid = Number(pid) || 0;
    if (targetPid <= 1) {
      return { ok: false, error: 'INVALID_PID' };
    }
    const bin = await resolveMacmonPath(app);
    if (!bin) {
      return { ok: false, error: 'NO_MACMON' };
    }
    try {
      const sig = force ? '9' : '15';
      const args = name ? [bin, '--kill', String(targetPid), sig, String(name)] : [bin, '--kill', String(targetPid), sig];
      const proc = tjs.spawn(args, {
        stdout: 'pipe',
        stderr: 'ignore',
      });
      const out = proc.stdout ? await proc.stdout.text() : '';
      await proc.wait();
      const parsed = out ? JSON.parse(out) : { ok: false };
      setTimeout(async () => {
        try {
          const snap = await collectTelemetry(app);
          latestTelemetrySnapshot = snap;
          app.push('telemetry', buildPushSnapshot(snap));
        } catch (_) {}
      }, 180);
      return parsed;
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  },

  async runSpeedtest({ mode = 'standard', pingTimeoutMs, downloadTimeoutMs, uploadTimeoutMs } = {}, app) {
    if (isSpeedtesting) {
      return { busy: true };
    }
    isSpeedtesting = true;
    const resolvedMode = mode === 'quick' || mode === 'long' ? mode : 'standard';
    const defaultDlTimeout = resolvedMode === 'long' ? 25000 : (resolvedMode === 'standard' ? 20000 : SPEEDTEST_DOWNLOAD_TIMEOUT_MS);
    const pingLimit = Number(pingTimeoutMs) > 0 ? Number(pingTimeoutMs) : SPEEDTEST_PING_TIMEOUT_MS;
    const downloadLimit = Number(downloadTimeoutMs) > 0 ? Number(downloadTimeoutMs) : defaultDlTimeout;
    const uploadLimit = Number(uploadTimeoutMs) > 0 ? Number(uploadTimeoutMs) : SPEEDTEST_UPLOAD_TIMEOUT_MS;
    try {
      app.push('speedtest-progress', { phase: 'ping', progress: 10, mode: resolvedMode });
      const { latencyMs, jitterMs } = await withStageTimeout(
        async (pingSignal) => {
          const samples = [];
          const tPing0 = Date.now();
          const pingResp = await fetch('https://speed.cloudflare.com/__down?bytes=0', {
            cache: 'no-store',
            ...(pingSignal ? { signal: pingSignal } : {}),
          });
          if (!pingResp.ok) {
            throw new Error('HTTP ' + pingResp.status);
          }
          samples.push(Math.max(1, Date.now() - tPing0));

          if (!pingTimeoutMs) {
            for (let i = 0; i < 2; i++) {
              try {
                const t0 = Date.now();
                const r = await fetch('https://speed.cloudflare.com/__down?bytes=0', {
                  cache: 'no-store',
                  ...(pingSignal ? { signal: pingSignal } : {}),
                });
                if (r.ok) {
                  samples.push(Math.max(1, Date.now() - t0));
                }
              } catch (_) {}
            }
          }

          const minPing = Math.min(...samples);
          let jit = latestJitterMs || 0;
          if (samples.length >= 2) {
            let diff = 0;
            for (let i = 1; i < samples.length; i++) {
              diff += Math.abs(samples[i] - samples[i - 1]);
            }
            jit = Math.round((diff / (samples.length - 1)) * 10) / 10;
          }
          recordPingSample(minPing);
          return { latencyMs: minPing, jitterMs: jit };
        },
        pingLimit,
        'PING_TIMEOUT'
      );

      app.push('speedtest-progress', {
        phase: 'download',
        progress: 20,
        latencyMs,
        jitterMs,
        mode: resolvedMode,
      });

      const isLongMode = resolvedMode === 'long';
      const targetDurationMs = 15_000;
      const targetBytes = resolvedMode === 'quick' ? 15_000_000 : (isLongMode ? 100_000_000 : 50_000_000);

      const { received, totalSec, peakMbps } = await withStageTimeout(
        async (dlSignal) => {
          const tStart = Date.now();
          let bytesReceived = 0;
          let maxMbps = 0;
          let lastPush = Date.now();

          while (true) {
            const resp = await fetch(`https://speed.cloudflare.com/__down?bytes=${targetBytes}`, {
              cache: 'no-store',
              ...(dlSignal ? { signal: dlSignal } : {}),
            });
            if (!resp.ok || !resp.body) {
              throw new Error('HTTP ' + resp.status);
            }

            const reader = resp.body.getReader();
            let stopTimeReached = false;

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                bytesReceived += value.byteLength;
                const now = Date.now();
                const elapsedMs = now - tStart;
                if (now - lastPush > 130) {
                  const elapsedSec = Math.max(0.05, elapsedMs / 1000);
                  const currentMbps = Math.round(((bytesReceived * 8) / elapsedSec / 1_000_000) * 10) / 10;
                  if (currentMbps > maxMbps) maxMbps = currentMbps;
                  const ratio = isLongMode
                    ? Math.min(1, elapsedMs / targetDurationMs)
                    : Math.min(1, bytesReceived / targetBytes);
                  const pct = Math.min(68, Math.round(18 + ratio * 50));
                  const remainingSec = isLongMode ? Math.max(0, Math.ceil((targetDurationMs - elapsedMs) / 1000)) : null;
                  app.push('speedtest-progress', {
                    phase: 'download',
                    progress: pct,
                    downloadMbps: currentMbps,
                    peakMbps: maxMbps,
                    latencyMs,
                    jitterMs,
                    mode: resolvedMode,
                    remainingSec,
                  });
                  lastPush = now;
                }
                if (isLongMode && elapsedMs >= targetDurationMs) {
                  stopTimeReached = true;
                  try { await reader.cancel(); } catch (_) {}
                  break;
                }
              }
            }

            if (!isLongMode || stopTimeReached || (Date.now() - tStart) >= targetDurationMs) {
              break;
            }
          }

          return {
            received: bytesReceived,
            totalSec: Math.max(0.05, (Date.now() - tStart) / 1000),
            peakMbps: maxMbps,
          };
        },
        downloadLimit,
        'DOWNLOAD_TIMEOUT'
      );

      const finalMbps = Math.round(((received * 8) / totalSec / 1_000_000) * 10) / 10;
      const finalMBps = Math.round((received / totalSec / 1_000_000) * 100) / 100;

      // Upload stage (Cloudflare __up) — graceful fallback if upload is blocked or times out
      let uploadMbps = null;
      let uploadMBps = null;
      try {
        app.push('speedtest-progress', {
          phase: 'upload',
          progress: 74,
          downloadMbps: finalMbps,
          peakMbps: Math.max(finalMbps, peakMbps),
          latencyMs,
          jitterMs,
          mode: resolvedMode,
        });
        const uploadBytes = resolvedMode === 'quick' ? 3_000_000 : (resolvedMode === 'long' ? 12_000_000 : 6_000_000);
        const upPayload = new Uint8Array(uploadBytes);
        for (let i = 0; i < Math.min(4096, uploadBytes); i++) {
          upPayload[i] = (i * 31) & 0xff;
        }
        const upRes = await withStageTimeout(
          async (upSignal) => {
            const tUp0 = Date.now();
            const upResp = await fetch('https://speed.cloudflare.com/__up', {
              method: 'POST',
              body: upPayload,
              cache: 'no-store',
              ...(upSignal ? { signal: upSignal } : {}),
            });
            if (!upResp.ok) {
              throw new Error('HTTP ' + upResp.status);
            }
            const upSec = Math.max(0.05, (Date.now() - tUp0) / 1000);
            return {
              mbps: Math.round(((uploadBytes * 8) / upSec / 1_000_000) * 10) / 10,
              mBps: Math.round((uploadBytes / upSec / 1_000_000) * 100) / 100,
            };
          },
          uploadLimit,
          'UPLOAD_TIMEOUT'
        );
        uploadMbps = upRes.mbps;
        uploadMBps = upRes.mBps;
      } catch (_) {
        uploadMbps = null;
        uploadMBps = null;
      }

      const result = {
        ok: true,
        mode: resolvedMode,
        downloadMbps: finalMbps,
        downloadMBps: finalMBps,
        uploadMbps,
        uploadMBps,
        peakMbps: Math.max(finalMbps, peakMbps),
        latencyMs,
        jitterMs,
        bytes: received,
        durationSec: Math.round(totalSec * 10) / 10,
      };
      app.push('speedtest-progress', {
        phase: 'done',
        progress: 100,
        ...result,
      });
      return result;
    } catch (err) {
      const msg = String(err?.message || err);
      app.push('speedtest-progress', {
        phase: 'error',
        progress: 0,
        error: msg,
      });
      return { ok: false, error: msg };
    } finally {
      isSpeedtesting = false;
    }
  },
};

export async function init(app) {
  try {
    await app.win.setMinSize(356, 315);
    await app.win.setSize(356, 548);
    await app.win.setAlwaysOnTop(false);
    await app.win.setLevel('normal');
    await app.win.setAllSpaces(true);
  } catch (_) {}

  // Global shortcut: Cmd+Shift+L to quickly show/hide Latata.Hub
  try {
    if (app?.hotkey?.register) {
      await app.hotkey.register('toggle-window', 'cmd+shift+l');
    }
  } catch (_) {}

  // Ensure application Dock & system icon is set
  try {
    const paths = typeof app.paths === 'function' ? await app.paths() : null;
    const candidates = [
      paths?.resources ? `${paths.resources}/icon.png` : null,
      'assets/icon.png',
    ].filter(Boolean);
    for (const c of candidates) {
      if (await tjs.stat(c).then(() => true).catch(() => false)) {
        if (typeof app.icon === 'function') {
          app.icon(c);
        }
        break;
      }
    }
  } catch (_) {}

  await runJunkScanOnce(app).catch(() => {});
  try {
    const st = await getLaunchAtLogin(app);
    autostartEnabled = Boolean(st?.enabled);
    autostartRequiresApproval = Boolean(st?.requiresApproval);
  } catch (_) {}

  let tickCount = 0;
  let isTicking = false;
  lastUiHeartbeatAt = Date.now();
  const runTick = async () => {
    if (isTicking || isSystemSleeping) return;
    isTicking = true;
    try {
      const now = Date.now();
      // Self-healing watchdog: if WKWebView WebContent died or stopped responding
      // for > 20 seconds while awake, automatically reload the WebView.
      if (now - lastUiHeartbeatAt > 20_000) {
        await recoverWebView(app, 'heartbeat-timeout');
      }

      // When the desktop widget is covered by other windows (uiVisible === false),
      // throttle telemetry collection & IPC pushes to once every 4 seconds to prevent
      // WebKit background Jetsam memory termination.
      if (!uiVisible && tickCount % 4 !== 0) {
        tickCount++;
        return;
      }

      const snapshot = await collectTelemetry(app);
      app.push('telemetry', buildPushSnapshot(snapshot));
      checkSmartAlerts(snapshot, app);
      if (tickCount % 2 === 0) {
        updateTrayMenu(app, snapshot);
      }
      tickCount++;
    } catch (_) {
    } finally {
      isTicking = false;
    }
  };

  await runTick();
  setInterval(runTick, 1000);
}

export async function onNavigate(info, app) {
  if (!info) return;
  if (info.kind === 'crash' || info.kind === 'fail') {
    await recoverWebView(app, `nav-${info.kind}`);
  } else if (info.kind === 'finish') {
    lastUiHeartbeatAt = Date.now();
    resetUiPushCache();
  }
}

export async function onSystem(kind, _value, app) {
  if (kind === 'sleep') {
    isSystemSleeping = true;
  } else if (kind === 'wake') {
    isSystemSleeping = false;
    const wakeAt = Date.now();
    lastUiHeartbeatAt = wakeAt;
    uiVisible = true;
    resetUiPushCache();
    setTimeout(async () => {
      try {
        const snap = await collectTelemetry(app);
        app?.push?.('telemetry', buildPushSnapshot(snap));
      } catch (_) {}
    }, 400);
    setTimeout(async () => {
      // If UI didn't send any heartbeat after wake push, reload WebView
      if (lastUiHeartbeatAt <= wakeAt) {
        await recoverWebView(app, 'wake-unresponsive');
      }
    }, 4500);
  }
}

export async function onWindowState(info, app) {
  if (info && (info.focused || info.minimized === false)) {
    uiVisible = true;
    windowShown = true;
    if (latestTelemetrySnapshot) {
      try {
        app?.push?.('telemetry', buildPushSnapshot(latestTelemetrySnapshot));
      } catch (_) {}
    }
  }
}

export async function onHotkey(id, app) {
  if (id !== 'toggle-window') return;
  try {
    if (windowShown && typeof app?.win?.hide === 'function') {
      await app.win.hide();
      windowShown = false;
      uiVisible = false;
    } else if (typeof app?.win?.show === 'function') {
      await app.win.show();
      windowShown = true;
      uiVisible = true;
      if (latestTelemetrySnapshot) {
        app?.push?.('telemetry', buildPushSnapshot(latestTelemetrySnapshot));
      }
    }
  } catch (_) {}
}

export async function onTray(id, app) {
  if (!id || id === 'show') {
    await app.win.show();
    windowShown = true;
    uiVisible = true;
  } else if (id === 'toggle-layer') {
    desktopWidgetMode = !desktopWidgetMode;
    if (desktopWidgetMode) {
      await app.win.setAlwaysOnTop(false);
      await app.win.setLevel('normal');
    } else {
      await app.win.setLevel('floating');
      await app.win.setAlwaysOnTop(true);
    }
    app.push('window-mode', { desktopWidgetMode, compactMode });
  } else if (id === 'toggle-compact') {
    compactMode = !compactMode;
    if (compactMode) {
      await app.win.setSize(356, 548);
    } else {
      await app.win.setSize(356, 760);
    }
    app.push('window-mode', { desktopWidgetMode, compactMode });
  } else if (id === 'toggle-tooltips') {
    tooltipsEnabled = !tooltipsEnabled;
    app.push('tooltips-mode', { tooltipsEnabled });
  } else if (id === 'toggle-autostart') {
    const res = await setLaunchAtLogin(app, !autostartEnabled);
    if (latestTelemetrySnapshot) {
      latestTelemetrySnapshot.autostart = res.enabled;
      latestTelemetrySnapshot.autostartRequiresApproval = Boolean(res.requiresApproval);
      updateTrayMenu(app, latestTelemetrySnapshot);
    }
    try {
      app.push('autostart-mode', {
        autostartEnabled: res.enabled,
        requiresApproval: Boolean(res.requiresApproval),
      });
    } catch (_) {}
  } else if (id === 'quit') {
    app.quit();
  }
}
