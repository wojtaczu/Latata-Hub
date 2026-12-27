// Latata.Hub — Level 1: Backend & Native Telemetry E2E Tests
// Run with: /tmp/.tinyjs/.tinyjs/bin/tjs run test/e2e-backend.js

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message) {
  if (!condition) {
    failed++;
    failures.push(message);
    console.error(`  ❌ FAIL: ${message}`);
  } else {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  }
}

async function runMacmonNativeTest() {
  console.log('\n[E2E Suite 1: Native macmon Sidecar & Telemetry Data Contract]');
  const t0 = Date.now();
  const bin = (tjs.cwd || '.') + '/executables/macmon';
  const proc = tjs.spawn([bin], { stdout: 'pipe', stderr: 'ignore' });
  const rawText = await proc.stdout.text();
  const exitStatus = await proc.wait();
  const elapsed = Date.now() - t0;

  assert(exitStatus.exit_status === 0, `macmon exited cleanly with status 0 (took ${elapsed}ms)`);
  assert(rawText.length > 50, `macmon emitted stdout data (${rawText.length} bytes)`);

  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    assert(false, `macmon stdout is valid JSON: ${err.message}`);
    return;
  }
  assert(data !== null && typeof data === 'object', 'macmon output parsed as valid object');

  // Memory validation
  assert(typeof data.memory?.total === 'number' && data.memory.total > 0, `Memory total is valid (${(data.memory?.total / 1e9).toFixed(1)} GB)`);
  assert(typeof data.memory?.used === 'number' && data.memory.used > 0, `Memory used is valid (${(data.memory?.used / 1e9).toFixed(1)} GB)`);
  assert(typeof data.memory?.app === 'number', 'Memory App bytes present');
  assert(typeof data.memory?.wired === 'number', 'Memory Wired bytes present');
  assert(typeof data.memory?.compressed === 'number', 'Memory Compressed bytes present');

  // Disk validation
  assert(typeof data.disk?.total === 'number' && data.disk.total > 0, `Disk total is valid (${(data.disk?.total / 1e9).toFixed(1)} GB)`);
  assert(typeof data.disk?.free === 'number' && data.disk.free > 0, `Disk free is valid (${(data.disk?.free / 1e9).toFixed(1)} GB)`);
  assert(typeof data.disk?.name === 'string', `Disk volume name present (${data.disk?.name})`);

  // Temperatures & GPU validation
  assert(data.temps !== undefined, 'Temperatures object present');
  assert(data.gpu !== undefined, 'GPU object present');
  assert(typeof data.gpu?.deviceUtilization === 'number', `GPU deviceUtilization present (${data.gpu?.deviceUtilization}%)`);

  // Processes validation (libproc)
  const procs = data.processes;
  assert(Array.isArray(procs), `Processes list returned as Array (count: ${procs?.length})`);
  assert(procs?.length > 10, `At least 10 active processes detected (found ${procs?.length})`);

  if (procs?.length > 0) {
    const p1 = procs[0];
    assert(typeof p1.pid === 'number' && p1.pid > 0, `Process item has valid PID (${p1.pid})`);
    assert(typeof p1.name === 'string' && p1.name.length > 0, `Process item has non-empty name (${p1.name})`);
    assert(typeof p1.mem === 'number' && p1.mem >= 0, `Process item has memory counter (${p1.mem} bytes)`);
    assert(typeof p1.cpuNs === 'number', `Process item has cpuNs counter (${p1.cpuNs} ns)`);
    assert(typeof p1.diskReadBytes === 'number' && typeof p1.diskWriteBytes === 'number', 'Process item includes disk I/O counters (diskReadBytes/diskWriteBytes)');
  }
  assert(typeof data.network?.vpnActive === 'boolean', `Network includes vpnActive flag (${data.network?.vpnActive})`);

  // Sleep blockers contract (--sleep-blockers)
  const sbProc = tjs.spawn([bin, '--sleep-blockers'], { stdout: 'pipe', stderr: 'ignore' });
  const sbOut = await sbProc.stdout.text();
  const sbStatus = await sbProc.wait();
  const sbData = JSON.parse(sbOut || '{}');
  assert(sbStatus.exit_status === 0 && Array.isArray(sbData.blockers), `Native macmon --sleep-blockers returned valid blockers array (${sbData.blockers?.length ?? 'err'})`);

  // Bluetooth & Caffeinate validation
  assert(Array.isArray(data.bluetooth), `Bluetooth batteries array returned (count: ${data.bluetooth?.length})`);
  assert(typeof data.caffeinate?.active === 'boolean', `Caffeinate state returned (active: ${data.caffeinate?.active})`);
}

async function runBackendApiTest() {
  console.log('\n[E2E Suite 2: Backend API & Telemetry Aggregation Contract]');
  const mainMod = await import('../src/backend/main.js');
  assert(mainMod.api !== undefined, 'main.js exports api object');
  assert(typeof mainMod.api.getSnapshot === 'function', 'api.getSnapshot is exported function');
  assert(typeof mainMod.api.toggleWidgetLayer === 'function', 'api.toggleWidgetLayer is exported function');
  assert(typeof mainMod.api.toggleCompactMode === 'function', 'api.toggleCompactMode is exported function');
  assert(typeof mainMod.api.snapLeft === 'function', 'api.snapLeft is exported function');

  // Mock app surface to test collectTelemetry via getSnapshot
  const mockApp = {
    system: {
      battery: async () => ({
        percent: 85,
        charging: false,
        plugged: true,
        minutesRemaining: 180,
        cycleCount: 42,
        healthPercent: 98,
        nominalCapacity: 5100,
        adapterWatts: 67,
        powerInWatts: 24.5,
        systemLoadWatts: 12.3,
        voltageV: 12.1,
        amperageA: 1.01,
      }),
      wifi: async () => ({
        interface: 'en0',
        ssid: 'Latata_WiFi_5G',
        rssi: -52,
        noise: -90,
        snr: 38,
        txRate: 600,
        band: '5 GHz',
        channel: 36,
        widthMHz: 80,
      }),
    },
    paths: async () => ({
      executables: (tjs.cwd || '.') + '/executables',
      resources: (tjs.cwd || '.') + '/resources',
    }),
    win: {
      setLevel: async () => true,
      setAlwaysOnTop: async () => true,
      setSize: async () => true,
      setPosition: async () => true,
    },
    tray: {
      set: () => true,
    },
    launchAtLogin: {
      get: async () => (mockApp._autostart ? 'enabled' : 'disabled'),
      set: async (val) => {
        mockApp._autostart = Boolean(val);
        return mockApp._autostart ? 'enabled' : 'disabled';
      },
    },
    push: () => true,
  };

  // Test getSnapshot telemetry aggregation
  const snapshot = await mainMod.api.getSnapshot({}, mockApp);
  assert(snapshot !== null && typeof snapshot === 'object', 'Snapshot is valid object');

  // Verify CPU & Cores
  assert(typeof snapshot.cpu?.totalPercent === 'number', `CPU totalPercent is numeric (${snapshot.cpu?.totalPercent}%)`);
  assert(Array.isArray(snapshot.cpu?.cores), `Per-core stats array present (core count: ${snapshot.cpu?.cores?.length})`);
  assert(Array.isArray(snapshot.cpu?.topProcesses), `Top CPU processes array present`);
  assert(snapshot.cpu?.topProcesses?.length <= 10, `Top CPU processes limited to top 10 (count: ${snapshot.cpu?.topProcesses?.length})`);

  if (snapshot.cpu?.topProcesses?.length >= 2) {
    const [tp1, tp2] = snapshot.cpu.topProcesses;
    assert(tp1.rank === 1 && tp2.rank === 2, 'Top CPU processes correctly indexed with #1, #2');
    assert(tp1.cpuPercent !== undefined && tp1.memBytes !== undefined, 'Top CPU process has cpuPercent and memBytes');
  }

  // Verify RAM & Top RAM processes
  assert(typeof snapshot.memory?.percent === 'number', `RAM usage percentage present (${snapshot.memory?.percent}%)`);
  assert(Array.isArray(snapshot.memory?.topProcesses), 'Top RAM processes array present');
  assert(snapshot.memory?.topProcesses?.length <= 10, `Top RAM processes limited to top 10 (count: ${snapshot.memory?.topProcesses?.length})`);

  if (snapshot.memory?.topProcesses?.length >= 2) {
    const [rm1, rm2] = snapshot.memory.topProcesses;
    assert(rm1.rank === 1 && rm2.rank === 2, 'Top RAM processes correctly indexed with #1, #2');
    assert(rm1.memBytes >= rm2.memBytes, 'Top RAM processes sorted descending by memory usage');
  }

  // Verify Network & Wi-Fi
  assert(snapshot.network !== undefined, 'Network telemetry present');
  assert(typeof snapshot.network?.router === 'string', `Network router IP resolved (${snapshot.network?.router})`);
  assert(typeof snapshot.network?.dns === 'string', `Network DNS server resolved (${snapshot.network?.dns})`);
  assert(snapshot.wifi?.ssid === 'Latata_WiFi_5G', `Wi-Fi SSID correctly resolved (${snapshot.wifi?.ssid})`);
  assert(snapshot.wifi?.bars >= 1 && snapshot.wifi?.bars <= 5, `Wi-Fi signal bars calculated (${snapshot.wifi?.bars}/5)`);

  // Verify Developer & Port Inspector + Process Icons + Kill API
  assert(snapshot.dev !== undefined, 'Developer & Port Inspector object present');
  assert(Array.isArray(snapshot.dev?.ports), `Listening TCP ports list returned (count: ${snapshot.dev?.ports?.length})`);
  assert(typeof snapshot.dev?.docker?.running === 'boolean', `Docker engine status detected (running: ${snapshot.dev?.docker?.running})`);
  const hasAnyIcon = snapshot.cpu.topProcesses.some((p) => typeof p.icon === 'string' && p.icon.startsWith('data:image/png;base64,'));
  assert(hasAnyIcon, 'Native macOS app icons extracted as base64 PNG data URLs');
  assert(typeof mainMod.api.killProcess === 'function', 'api.killProcess is exported function');
  assert(Array.isArray(snapshot.bluetooth), `Snapshot includes Bluetooth device batteries (count: ${snapshot.bluetooth?.length})`);
  assert(typeof snapshot.caffeinateActive === 'boolean', `Snapshot includes caffeinateActive (${snapshot.caffeinateActive})`);
  assert(typeof mainMod.api.toggleCaffeinate === 'function', 'api.toggleCaffeinate is exported function');
  assert(typeof mainMod.api.cleanRamAndDns === 'function', 'api.cleanRamAndDns is exported function');

  const resClean = await mainMod.api.cleanRamAndDns({}, mockApp);
  assert(resClean?.ok === true, 'cleanRamAndDns executed DNS cache flush & memory refresh');

  assert(Array.isArray(snapshot.disk?.volumes) && snapshot.disk.volumes.length >= 1, `Disk volumes list returned (count: ${snapshot.disk?.volumes?.length})`);
  assert(typeof mainMod.api.scanSystemJunk === 'function', 'api.scanSystemJunk is exported function');
  assert(typeof mainMod.api.cleanSystemJunk === 'function', 'api.cleanSystemJunk is exported function');

  const junkScan = await mainMod.api.scanSystemJunk({}, mockApp);
  assert(Array.isArray(junkScan?.categories) && junkScan.categories.length === 5, `scanSystemJunk returned 5 CCleaner categories (total: ${(junkScan?.totalBytes / 1e6).toFixed(1)} MB)`);

  assert(typeof mainMod.api.scanDiskUsage === 'function', 'api.scanDiskUsage is exported function');
  assert(typeof mainMod.api.revealInFinder === 'function', 'api.revealInFinder is exported function');
  const diskScan = await mainMod.api.scanDiskUsage({ path: '' }, mockApp);
  assert(diskScan?.ok === true && Array.isArray(diskScan.topDirs) && Array.isArray(diskScan.topFiles), `scanDiskUsage returned topDirs (${diskScan?.topDirs?.length}) and topFiles (${diskScan?.topFiles?.length})`);

  // Verify Window State Toggles
  const resLayer = await mainMod.api.toggleWidgetLayer({}, mockApp);
  assert(typeof resLayer.desktopWidgetMode === 'boolean', `toggleWidgetLayer toggled mode to: ${resLayer.desktopWidgetMode}`);

  const resCompact = await mainMod.api.toggleCompactMode({}, mockApp);
  assert(typeof resCompact.compactMode === 'boolean', `toggleCompactMode toggled mode to: ${resCompact.compactMode}`);

  const resSnap = await mainMod.api.snapLeft({}, mockApp);
  assert(resSnap.ok === true, 'snapLeft positioned window successfully');

  // Verify Tooltips State API (Variant A)
  assert(typeof mainMod.api.setTooltipsState === 'function', 'api.setTooltipsState is exported function');
  const resTipOff = await mainMod.api.setTooltipsState({ enabled: false }, mockApp);
  assert(resTipOff?.tooltipsEnabled === false, 'setTooltipsState disabled tooltips');
  const resTipOn = await mainMod.api.setTooltipsState({ enabled: true }, mockApp);
  assert(resTipOn?.tooltipsEnabled === true, 'setTooltipsState enabled tooltips');

  // Verify Autostart / Launch at Login API
  assert(typeof mainMod.api.toggleAutostart === 'function', 'api.toggleAutostart is exported function');
  assert(typeof mainMod.api.getAutostartState === 'function', 'api.getAutostartState is exported function');
  const resAutoOn = await mainMod.api.toggleAutostart({ value: true }, mockApp);
  assert(resAutoOn?.ok === true && resAutoOn?.enabled === true && resAutoOn?.requiresApproval === false, 'toggleAutostart enabled autostart');
  const resAutoOff = await mainMod.api.toggleAutostart({ value: false }, mockApp);
  assert(resAutoOff?.ok === true && resAutoOff?.enabled === false && resAutoOff?.requiresApproval === false, 'toggleAutostart disabled autostart');

  // Verify Autostart requires-approval & failure states
  const origLaunchAtLogin = mockApp.launchAtLogin;
  mockApp.launchAtLogin = {
    get: async () => 'requires-approval',
    set: async () => 'requires-approval',
  };
  const resAutoApproval = await mainMod.api.toggleAutostart({ value: true }, mockApp);
  assert(
    resAutoApproval?.ok === true && resAutoApproval?.enabled === false && resAutoApproval?.requiresApproval === true && resAutoApproval?.status === 'requires-approval',
    'toggleAutostart distinguishes requires-approval from enabled'
  );
  const resGetApproval = await mainMod.api.getAutostartState({}, mockApp);
  assert(
    resGetApproval?.ok === true && resGetApproval?.enabled === false && resGetApproval?.requiresApproval === true,
    'getAutostartState reports requiresApproval: true and enabled: false'
  );

  mockApp.launchAtLogin = {
    get: async () => { throw new Error('SMAppService error'); },
    set: async () => { throw new Error('SMAppService error'); },
    disableFallback: true,
  };
  try {
    const resAutoFail = await mainMod.api.toggleAutostart({ value: true }, mockApp);
    assert(resAutoFail?.ok === false && resAutoFail?.error === 'AUTOSTART_FAILED', 'toggleAutostart returns ok: false and AUTOSTART_FAILED when configuration fails');
  } finally {
    mockApp.launchAtLogin = origLaunchAtLogin;
  }

  // Verify Security & Path Traversal Guards
  const resBadDisk = await mainMod.api.scanDiskUsage({ path: '/Applications/../Users' }, mockApp);
  assert(resBadDisk?.ok === false && resBadDisk?.error === 'INVALID_PATH', 'scanDiskUsage rejects path traversal attempts');

  const resBadReveal = await mainMod.api.revealInFinder({ path: '../../etc/passwd' }, mockApp);
  assert(resBadReveal?.ok === false && resBadReveal?.error === 'INVALID_PATH', 'revealInFinder rejects path traversal attempts');

  const resOutReveal = await mainMod.api.revealInFinder({ path: '/etc/hosts' }, mockApp);
  assert(resOutReveal?.ok === false && resOutReveal?.error === 'INVALID_PATH', 'revealInFinder rejects out-of-scope system paths (/etc/hosts)');

  assert(typeof mainMod.api.openExternal === 'function', 'api.openExternal is exported function');
  assert(typeof mainMod.api.openPrivacySettings === 'function', 'api.openPrivacySettings is exported function');
  const resBadUrl = await mainMod.api.openExternal({ url: 'javascript:alert(1)' }, mockApp);
  assert(resBadUrl?.ok === false && resBadUrl?.error === 'INVALID_URL', 'openExternal safely rejects invalid schemes');

  const resBadKill = await mainMod.api.killProcess({ pid: 1 }, mockApp);
  assert(resBadKill?.ok === false && resBadKill?.error === 'INVALID_PID', 'killProcess safely rejects PID <= 1');

  const resEmptyClean = await mainMod.api.cleanSystemJunk({}, mockApp);
  assert(resEmptyClean?.ok === false && resEmptyClean?.error === 'EMPTY_CATEGORIES', 'cleanSystemJunk rejects empty categories (no default wipe-all)');

  const resInvalidClean = await mainMod.api.cleanSystemJunk({ categories: ['unknown_cat'] }, mockApp);
  assert(resInvalidClean?.ok === false && resInvalidClean?.error === 'INVALID_CATEGORIES', 'cleanSystemJunk rejects unknown categories');

  const resOutDisk = await mainMod.api.scanDiskUsage({ path: '/etc' }, mockApp);
  assert(resOutDisk?.ok === false && resOutDisk?.error === 'INVALID_PATH', 'scanDiskUsage rejects out-of-scope system paths (/etc)');

  // Verify Speedtest HTTP error & stage timeout handling
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    const resSpeedHttp = await mainMod.api.runSpeedtest({}, mockApp);
    assert(resSpeedHttp?.ok === false && String(resSpeedHttp?.error).includes('503'), 'runSpeedtest handles HTTP error status on ping');

    globalThis.fetch = () => new Promise(() => {});
    const resSpeedTimeout = await mainMod.api.runSpeedtest({ pingTimeoutMs: 40 }, mockApp);
    assert(resSpeedTimeout?.ok === false && resSpeedTimeout?.error === 'PING_TIMEOUT', 'runSpeedtest aborts and returns PING_TIMEOUT when ping hangs');
  } finally {
    globalThis.fetch = origFetch;
  }

  const [concScanA, concScanB] = await Promise.all([
    mainMod.api.scanDiskUsage({ path: '/Applications' }, mockApp),
    mainMod.api.scanDiskUsage({ path: '/Applications' }, mockApp),
  ]);
  assert(concScanA !== null && concScanA === concScanB, 'scanDiskUsage deduplicates concurrent in-flight scans for the same path');

  const noArgCleanProc = tjs.spawn([(tjs.cwd || '.') + '/executables/macmon', '--clean-junk'], { stdout: 'pipe', stderr: 'ignore' });
  const noArgCleanOut = await noArgCleanProc.stdout.text();
  await noArgCleanProc.wait();
  const noArgCleanData = JSON.parse(noArgCleanOut || '{}');
  assert(noArgCleanData?.ok === false && noArgCleanData?.error === 'INVALID_CATEGORIES', 'Native macmon --clean-junk without args refuses to wipe all categories');

  // Verify setLanguage optimization with cached snapshot
  const resLang = await mainMod.api.setLanguage({ lang: 'en' }, mockApp);
  assert(resLang?.ok === true && resLang?.lang === 'en', 'setLanguage switches language without error');
  await mainMod.api.setLanguage({ lang: 'pl' }, mockApp);

  // Verify WebView Crash & Blank-Screen Self-Healing (onNavigate crash -> app.reload + heartbeat)
  assert(typeof mainMod.onNavigate === 'function', 'main.js exports onNavigate crash recovery handler');
  assert(typeof mainMod.onSystem === 'function', 'main.js exports onSystem sleep/wake handler');
  assert(typeof mainMod.onHotkey === 'function', 'main.js exports onHotkey global shortcut handler');
  assert(typeof mainMod.api.uiHeartbeat === 'function', 'api.uiHeartbeat is exported function');
  assert(typeof mainMod.api.setUiVisibility === 'function', 'api.setUiVisibility is exported function');
  let hideCalled = 0;
  let showCalled = 0;
  mockApp.win.hide = async () => { hideCalled++; };
  mockApp.win.show = async () => { showCalled++; };
  await mainMod.onHotkey('toggle-window', mockApp);
  await mainMod.onHotkey('toggle-window', mockApp);
  assert(hideCalled === 1 && showCalled === 1, 'onHotkey("toggle-window") toggles window visibility cleanly');
  let reloadCalled = 0;
  mockApp.reload = async () => { reloadCalled++; };
  await mainMod.onNavigate({ window: 'main', kind: 'crash' }, mockApp);
  assert(reloadCalled === 1, 'onNavigate({ kind: "crash" }) automatically reloads dead WKWebView');
  const hbRes = await mainMod.api.uiHeartbeat({ visible: false }, mockApp);
  assert(hbRes?.ok === true, 'uiHeartbeat acknowledges background UI visibility');
  const visRes = await mainMod.api.setUiVisibility({ visible: true }, mockApp);
  assert(visRes?.ok === true && visRes?.visible === true, 'setUiVisibility restores active UI state');

  // Verify Native macmon Privacy Filtering for Icons
  const iconProc = tjs.spawn([(tjs.cwd || '.') + '/executables/macmon', '--icons', '/Applications/Safari.app', '/Users/test/Desktop/app'], { stdout: 'pipe', stderr: 'ignore' });
  const iconOut = await iconProc.stdout.text();
  await iconProc.wait();
  const iconMap = JSON.parse(iconOut || '{}');
  assert(iconMap['/Users/test/Desktop/app'] === undefined, 'Native macmon --icons filters out user Desktop paths to protect TCC privacy');

  // Verify Native macmon --scan-disk skips TCC-protected home folders
  const diskProc = tjs.spawn([(tjs.cwd || '.') + '/executables/macmon', '--scan-disk'], { stdout: 'pipe', stderr: 'ignore' });
  const diskOut = await diskProc.stdout.text();
  await diskProc.wait();
  const diskData = JSON.parse(diskOut || '{}');
  const touchesProtected = (diskData.topDirs || []).some(d => d.name === 'Desktop' || d.name === 'Documents' || d.name === 'Pictures' || d.name === 'Music');
  assert(!touchesProtected, 'Native macmon --scan-disk safely skips personal TCC folders (Desktop, Documents, Photos)');
}

async function runConfigAndIntegrityTest() {
  console.log('\n[E2E Suite 3: Configuration, Branding & Clean Build Integrity]');
  const base = tjs.cwd || '.';
  const dec = new TextDecoder();

  // 1. tinyjs.json contract
  const tinyJsonRaw = await tjs.readFile(base + '/tinyjs.json');
  const tinyConfig = JSON.parse(dec.decode(tinyJsonRaw));
  assert(tinyConfig.name === 'latata-hub', `tinyjs.json name is 'latata-hub' (${tinyConfig.name})`);
  assert(tinyConfig.title === 'Latata.Hub', `tinyjs.json title is 'Latata.Hub' (${tinyConfig.title})`);
  assert(tinyConfig.id === 'app.tinyjs.latata.hub', `tinyjs.json id is 'app.tinyjs.latata.hub' (${tinyConfig.id})`);
  assert(tinyConfig.version === '1.7.0', `tinyjs.json version is '1.7.0' (${tinyConfig.version})`);
  assert(tinyConfig.windowPlacement === true, 'tinyjs.json enables windowPlacement persistence');
  assert(typeof tinyConfig.permissions?.downloads === 'string' && tinyConfig.permissions.downloads.length > 0, 'tinyjs.json declares permissions.downloads');
  assert(typeof tinyConfig.permissions?.desktop === 'string' && tinyConfig.permissions.desktop.length > 0, 'tinyjs.json declares permissions.desktop');

  // 2. package.json contract
  const pkgRaw = await tjs.readFile(base + '/package.json');
  const pkgConfig = JSON.parse(dec.decode(pkgRaw));
  assert(pkgConfig.name === 'latata-hub', `package.json name is 'latata-hub' (${pkgConfig.name})`);

  // 3. Frontend HTML template checks
  const htmlRaw = await tjs.readFile(base + '/src/frontend/index.html');
  const htmlText = dec.decode(htmlRaw);
  assert(htmlText.includes('<title>Latata.Hub</title>'), 'index.html has <title>Latata.Hub</title>');
  assert(htmlText.includes('Latata<span class="accent">.Hub</span>'), 'index.html has brand Latata.Hub');
  assert(!htmlText.includes('Wujt Control Center'), 'index.html no longer contains legacy Wujt brand');
  assert(htmlText.includes('id="btnToggleTooltips"'), 'index.html includes #btnToggleTooltips switch');
  assert(htmlText.includes('id="pillAutostart"'), 'index.html includes #pillAutostart toggle');
  assert(!htmlText.includes('id="btnDiskUp"'), 'index.html has removed obsolete #btnDiskUp (Wstecz) button');
  assert(htmlText.includes('id="btnScanDiskUsage"'), 'index.html includes #btnScanDiskUsage refresh button');
  assert(htmlText.includes('id="speedtestModes"'), 'index.html includes #speedtestModes selector pills');
  assert(htmlText.includes('id="speedtestHistory"'), 'index.html includes #speedtestHistory recent results list');
  assert(htmlText.includes('id="procsFilterInput"'), 'index.html includes #procsFilterInput quick filter');
  assert(htmlText.includes('id="smartAlertBanner"'), 'index.html includes #smartAlertBanner in-app alert banner');
  assert(htmlText.includes('id="btnSettings"'), 'index.html includes #btnSettings drawer trigger');
  assert(htmlText.includes('id="settingsDrawer"'), 'index.html includes #settingsDrawer collapsible panel');
  assert(htmlText.includes('id="thermalProfileSeg"'), 'index.html includes #thermalProfileSeg selector');
  assert(htmlText.includes('id="chkAlertBatt80"'), 'index.html includes #chkAlertBatt80 toggle');
  assert(htmlText.includes('id="btnIncidents"'), 'index.html includes #btnIncidents 24h log trigger');
  assert(htmlText.includes('id="incidentsDrawer"'), 'index.html includes #incidentsDrawer panel');
  assert(htmlText.includes('id="trayModeSeg"'), 'index.html includes #trayModeSeg tray mode selector');
  assert(htmlText.includes('id="tempSocPeak"'), 'index.html includes #tempSocPeak daily peak readout');
  assert(htmlText.includes('id="powerDrainList"'), 'index.html includes #powerDrainList energy draw block');
  assert(htmlText.includes('id="uiScaleSeg"'), 'index.html includes #uiScaleSeg readability scale selector');
  assert(htmlText.includes('id="incidentsFilters"'), 'index.html includes #incidentsFilters severity pills');
  assert(htmlText.includes('id="btnExportIncidents"'), 'index.html includes #btnExportIncidents export trigger');
  assert(htmlText.includes('id="smartAlertLiveBadge"'), 'index.html includes #smartAlertLiveBadge live indicator');
  assert(htmlText.includes('id="smartAlertCulprit"'), 'index.html includes #smartAlertCulprit culprit label');
  assert(htmlText.includes('id="btnSmartAlertAction"'), 'index.html includes #btnSmartAlertAction action button');
  assert(htmlText.includes('id="btnDiskParent"'), 'index.html includes #btnDiskParent up-one-folder button');
  assert(htmlText.includes('id="wifiSsidVal"'), 'index.html includes #wifiSsidVal network name readout');

  // 4. Frontend CSS bugfix & JS syntax validation
  const cssRaw = await tjs.readFile(base + '/src/frontend/style.css');
  const cssText = dec.decode(cssRaw);
  assert(cssText.includes('.tooltip-hint[hidden],') && cssText.includes('display: none !important;'), 'style.css enforces display:none on hidden tooltip hints (prevents ghost slider)');

  const appJsRaw = await tjs.readFile(base + '/src/frontend/app.js');
  const appJsCode = dec.decode(appJsRaw);
  const stripEsm = (s) =>
    s
      .replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];\s*$/gm, '')
      .replace(/^export\s+(?=(const|let|var|function|class|async\s+function)\b)/gm, '');
  let appJsSyntaxOk = true;
  const utilsRaw = dec.decode(await tjs.readFile(base + '/src/frontend/js/utils.js'));
  const i18nRaw = dec.decode(await tjs.readFile(base + '/src/frontend/js/i18n.js'));
  const tooltipsRaw = dec.decode(await tjs.readFile(base + '/src/frontend/js/tooltips.js'));
  try {
    new Function(stripEsm(utilsRaw) + '\n' + stripEsm(i18nRaw) + '\n' + stripEsm(tooltipsRaw) + '\n' + stripEsm(appJsCode));
  } catch (err) {
    appJsSyntaxOk = false;
    console.error('  SyntaxError in src/frontend modules:', err);
  }
  assert(appJsSyntaxOk, 'src/frontend ES modules pass strict JS syntax validation');

  // Strict I18N PL/EN key parity check
  const i18nMod = await import('../src/frontend/js/i18n.js');
  const plKeys = new Set(Object.keys(i18nMod.I18N.pl));
  const enKeys = new Set(Object.keys(i18nMod.I18N.en));
  const missingInEn = [...plKeys].filter((k) => !enKeys.has(k));
  const missingInPl = [...enKeys].filter((k) => !plKeys.has(k));
  assert(
    missingInEn.length === 0 && missingInPl.length === 0,
    `I18N key parity: PL(${plKeys.size}) == EN(${enKeys.size}) (missingEN: ${missingInEn.join(',') || 'none'}, missingPL: ${missingInPl.join(',') || 'none'})`
  );

  // Typography floor (>= 10px) & native <button> A11y check
  const fontSizes = [...cssText.matchAll(/font-size:\s*([0-9.]+)px/g)].map((m) => parseFloat(m[1]));
  const minFont = Math.min(...fontSizes);
  assert(minFont >= 10, `All CSS font-size values are >= 10px (min found: ${minFont}px)`);
  assert(!/<div\s+class="(?:hud-tile|home-chip|home-sys-pill)[\s"]/.test(htmlText), 'Interactive tiles, chips, and status pills use native <button>');

  // Audit Regression Guards: CSS variables, A11y, Sparkline isolation, i18n & Version Parity
  const definedCssVars = new Set([...cssText.matchAll(/--([a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]));
  const usedCssVars = [...new Set([...cssText.matchAll(/var\(--([a-zA-Z0-9-]+)\)/g)].map((m) => m[1]))];
  const missingCssVars = usedCssVars.filter((v) => !definedCssVars.has(v));
  assert(missingCssVars.length === 0, `All CSS var(--*) references are defined (missing: ${missingCssVars.join(', ') || 'none'})`);
  assert(cssText.includes(':focus-visible'), 'style.css defines :focus-visible outline for keyboard navigation');
  assert(!cssText.includes('.home-support-card') && !cssText.includes('.chip-badge'), 'style.css has removed dead legacy selectors (.home-support-card, .chip-badge)');
  assert(htmlText.includes('role="tablist"') && htmlText.includes('role="dialog"') && htmlText.includes('aria-live="polite"'), 'index.html includes ARIA tablist, dialog, and live status landmarks');
  assert(!htmlText.includes('<span class="strip-muted">Dysk</span>'), 'index.html no longer has hardcoded Polish "Dysk" inside mini-strip');
  assert(!htmlText.includes('Historia incydentów (24h)'), 'index.html no longer has stale "24h" incidents tooltip');

  const rtStart = appJsCode.indexOf('function renderTelemetry(');
  const rtEnd = appJsCode.indexOf('async function triggerDiskUsageScan(', rtStart);
  const rtBody = rtStart !== -1 && rtEnd !== -1 ? appJsCode.slice(rtStart, rtEnd) : '';
  assert(rtBody.length > 0 && !rtBody.includes('History.push('), 'renderTelemetry() no longer pushes duplicate points into sparkline histories');

  const stStart = appJsCode.indexOf('function setTooltipsEnabled(');
  const stEnd = appJsCode.indexOf('\n}\n', stStart);
  const stBody = stStart !== -1 && stEnd !== -1 ? appJsCode.slice(stStart, stEnd) : '';
  assert(stBody.length > 0 && !stBody.includes('portsFilterPlaceholder') && !stBody.includes('renderSpeedtestHistory'), 'setTooltipsEnabled() has no stray copy-pasted UI reset block');

  const expectedVer = pkgConfig.version;
  const readmeEn = dec.decode(await tjs.readFile(base + '/README.md'));
  const readmePl = dec.decode(await tjs.readFile(base + '/README.pl.md'));
  const installEn = dec.decode(await tjs.readFile(base + '/assets/INSTALL (EN).txt'));
  const installPl = dec.decode(await tjs.readFile(base + '/assets/INSTRUKCJA (PL).txt'));
  assert(
    tinyConfig.version === expectedVer &&
      readmeEn.includes(`v${expectedVer}`) &&
      readmePl.includes(`v${expectedVer}`) &&
      installEn.includes(`v${expectedVer}`) &&
      installPl.includes(`v${expectedVer}`),
    `Version parity across package.json, tinyjs.json, README*.md, and INSTALL*.txt (v${expectedVer})`
  );

  // Oversized incident export guard & new v1.6.1+ audit APIs
  const mainForGuards = await import('../src/backend/main.js');
  const bigExport = await mainForGuards.api.exportIncidentLog({ content: 'x'.repeat(520 * 1024) }, {});
  assert(bigExport?.ok === false && bigExport?.error === 'CONTENT_TOO_LARGE', 'exportIncidentLog rejects oversized payloads (>512 KB)');
  assert(typeof mainForGuards.api.getSleepBlockers === 'function', 'api.getSleepBlockers is exported function');
  assert(typeof mainForGuards.api.getTelemetryHistory === 'function', 'api.getTelemetryHistory is exported function');
  assert(typeof mainForGuards.api.getDebugLog === 'function', 'api.getDebugLog is exported function');
  assert(typeof mainForGuards.api.setUiPreferences === 'function', 'api.setUiPreferences is exported function');
  assert(typeof mainForGuards.api.checkForUpdates === 'function', 'api.checkForUpdates is exported function');
  assert(typeof mainForGuards.api.exportDiagnostics === 'function', 'api.exportDiagnostics is exported function');
  assert(typeof mainForGuards.stopMacmonStream === 'function', 'stopMacmonStream is exported function');

  const histRes = await mainForGuards.api.getTelemetryHistory({ rangeSec: 3600 }, {});
  assert(histRes?.ok === true && Array.isArray(histRes.samples), 'getTelemetryHistory returns samples array');
  const dbgRes = await mainForGuards.api.getDebugLog({}, {});
  assert(dbgRes?.ok === true && Array.isArray(dbgRes.errors), 'getDebugLog returns backend error ring-buffer');

  // Verify macmon --stream NDJSON emits compact payload (< 30 KB), handles stdin ports:1 toggle & exits on SIGTERM
  const streamProc = tjs.spawn([base + '/executables/macmon', '--stream', '400', '--no-ports'], { stdin: 'pipe', stdout: 'pipe', stderr: 'ignore' });
  const streamReader = streamProc.stdout.getReader();
  const { value: chunk } = await streamReader.read();
  const streamWriter = streamProc.stdin.getWriter();
  try { streamWriter.write(new TextEncoder().encode('ports:1\n')); } catch (_) {}
  const { value: chunk2 } = await streamReader.read();
  streamProc.kill();
  try { streamReader.releaseLock(); streamWriter.releaseLock(); } catch (_) {}
  await streamProc.wait();
  const firstLine = new TextDecoder().decode(chunk || new Uint8Array()).split('\n')[0] || '';
  const secondLine = new TextDecoder().decode(chunk2 || new Uint8Array()).split('\n')[0] || '';
  const streamObj = JSON.parse(firstLine || '{}');
  const streamObj2 = JSON.parse(secondLine || '{}');
  assert(firstLine.length > 100 && firstLine.length < 30000 && Array.isArray(streamObj.processes), `macmon --stream emits compact NDJSON (${firstLine.length} bytes, procs=${streamObj.processes?.length})`);
  assert(Array.isArray(streamObj2.ports) && streamObj2.ports.length >= 1, `macmon --stream dynamic stdin ports:1 works (${streamObj2.ports?.length} ports)`);
  assert(streamObj.portsTruncated === 0 || typeof streamObj.portsTruncated === 'number', `macmon --stream reports portsTruncated (${streamObj.portsTruncated})`);

  const creditsStat = await tjs.stat(base + '/assets/Credits.html').catch(() => null);
  assert(creditsStat !== null && (creditsStat.size || 0) > 100, 'assets/Credits.html exists');
  const installEnStat = await tjs.stat(base + '/assets/INSTALL (EN).txt').catch(() => null);
  assert(installEnStat !== null && (installEnStat.size || 0) > 200, 'assets/INSTALL (EN).txt installation guide exists');
  const installPlStat = await tjs.stat(base + '/assets/INSTRUKCJA (PL).txt').catch(() => null);
  assert(installPlStat !== null && (installPlStat.size || 0) > 200, 'assets/INSTRUKCJA (PL).txt installation guide exists');

  // 5. Native Bundle & Distribution Assets (verified if dist/ exists)
  const appStat = await tjs.stat(base + '/dist/Latata.Hub.app').catch(() => null);
  if (appStat !== null) {
    assert(appStat !== null, 'dist/Latata.Hub.app exists and is present');
    const helperStat = await tjs.stat(base + '/dist/Latata.Hub.app/Contents/Helpers/macmon').catch(() => null);
    assert(helperStat !== null, 'dist/Latata.Hub.app/Contents/Helpers/macmon is bundled inside .app');
    const plistRaw = await tjs.readFile(base + '/dist/Latata.Hub.app/Contents/Info.plist');
    const plistText = dec.decode(plistRaw);
    assert(plistText.includes('NSDownloadsFolderUsageDescription'), 'dist Info.plist declares NSDownloadsFolderUsageDescription');
    assert(plistText.includes('NSDesktopFolderUsageDescription'), 'dist Info.plist declares NSDesktopFolderUsageDescription');
    const distCreditsStat = await tjs.stat(base + '/dist/Latata.Hub.app/Contents/Resources/Credits.html').catch(() => null);
    assert(distCreditsStat !== null, 'dist/Latata.Hub.app/Contents/Resources/Credits.html is bundled inside .app');
    const zipStat = await tjs.stat(base + '/dist/Latata.Hub-macos-arm64.zip').catch(() => null);
    assert(zipStat !== null && (zipStat.size || 0) > 1000000, `dist/Latata.Hub-macos-arm64.zip exists (${((zipStat?.size || 0) / 1e6).toFixed(1)} MB)`);
  } else {
    console.log('  ℹ SKIP: dist/ bundle not present (clean source clone, run npm run build to verify bundle)');
  }
}

async function runSmartAlertsLifecycleTest() {
  console.log('\n[E2E Suite 4: Live Smart Alerts Lifecycle, Hysteresis & Culprit Tracking]');
  const mainMod = await import('../src/backend/main.js');
  assert(typeof mainMod.checkSmartAlerts === 'function', 'main.js exports checkSmartAlerts');
  assert(typeof mainMod.resetSmartAlertsState === 'function', 'main.js exports resetSmartAlertsState');
  assert(typeof mainMod.api.dismissAlert === 'function', 'api.dismissAlert is exported function');

  const events = [];
  const mockAlertApp = {
    push: (channel, payload) => {
      events.push({ channel, payload });
    },
  };

  const makeSnap = ({
    ts,
    maxDie = 55,
    cpuTemp = 50,
    gpuTemp = 45,
    topCpuName = 'ffmpeg',
    topCpuPct = 240,
    pressure = 1,
    ramPct = 55,
    battPct = 80,
    charging = true,
  }) => ({
    timestamp: ts,
    temps: { cpu: cpuTemp, gpu: gpuTemp, maxDie, soc: maxDie, thermalState: 0 },
    gpu: { deviceUtilization: 20 },
    cpu: {
      totalPercent: 60,
      topProcesses: [{ rank: 1, pid: 4242, name: topCpuName, cpuPercent: topCpuPct, memBytes: 500e6 }],
    },
    memory: {
      percent: ramPct,
      swapUsed: pressure >= 4 ? 3.2e9 : 0,
      pressureLevel: pressure,
      topProcesses: [{ rank: 1, pid: 5151, name: 'Chrome Helper', memBytes: 4.5 * (1024 ** 3), cpuPercent: 12 }],
    },
    battery: { percent: battPct, charging, plugged: charging },
    wifi: { bars: 4 },
    network: { ip: '192.168.1.10' },
  });

  // 1. High temp triggers only after 30s real elapsed time, includes culprit + sensor + live duration
  mainMod.resetSmartAlertsState();
  const t0 = 1_700_000_000_000;
  mainMod.checkSmartAlerts(makeSnap({ ts: t0, maxDie: 91.2 }), mockAlertApp);
  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 25_000, maxDie: 92.4 }), mockAlertApp);
  assert(events.length === 0, 'Thermal alert does not fire before 30s elapsed');

  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 30_000, maxDie: 93.8 }), mockAlertApp);
  const firstAlert = events[events.length - 1]?.payload;
  assert(firstAlert?.id === 'high-temp' && firstAlert?.status === 'active' && firstAlert?.level === 'crit', 'Thermal alert activates as LIVE crit after 30s');
  assert(firstAlert?.culprit?.name === 'ffmpeg' && String(firstAlert?.culprit?.metric).includes('240%'), 'Thermal alert identifies top CPU culprit process');
  assert(firstAlert?.action?.tab === 'top-cpu', 'Thermal alert provides Processes action target');
  assert(String(firstAlert?.body).includes('93.8°C') && String(firstAlert?.body).includes('SoC Max Die'), 'Thermal alert reports live temperature and sensor');

  // 2. Hysteresis band (80°C) keeps alert active without flickering and updates live temp + peak
  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 40_000, maxDie: 80.5 }), mockAlertApp);
  const hystAlert = events[events.length - 1]?.payload;
  assert(hystAlert?.status === 'active' && String(hystAlert?.body).includes('80.5°C') && String(hystAlert?.body).includes('93.8°C'), 'Thermal alert stays live in hysteresis band with updated current and peak temps');

  // 3. Cooling below 78°C switches to cooling state immediately, then auto-resolves after 15s
  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 45_000, maxDie: 62.4 }), mockAlertApp);
  const coolAlert = events[events.length - 1]?.payload;
  assert(coolAlert?.status === 'active' && coolAlert?.level === 'warn' && String(coolAlert?.body).includes('62.4°C'), 'Thermal alert immediately reflects cooling down (no 93.8°C vs 62.4°C contradiction)');

  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 60_000, maxDie: 59.9 }), mockAlertApp);
  const resolvedAlert = events[events.length - 1]?.payload;
  assert(resolvedAlert?.id === 'high-temp' && resolvedAlert?.status === 'resolved' && resolvedAlert?.level === 'good', 'Thermal alert auto-resolves to good status after 15s below 78°C');
  assert(typeof resolvedAlert?.autoHideMs === 'number' && resolvedAlert.autoHideMs > 0, 'Resolved thermal alert includes autoHideMs so banner disappears automatically');

  // 4. Dismiss snoozes active episode, and severe escalation (>= 95°C & +6°C) wakes it back up
  events.length = 0;
  const t1 = t0 + 200_000;
  mainMod.checkSmartAlerts(makeSnap({ ts: t1, maxDie: 87.0 }), mockAlertApp);
  mainMod.checkSmartAlerts(makeSnap({ ts: t1 + 31_000, maxDie: 88.0 }), mockAlertApp);
  assert(events.some((e) => e.channel === 'smart-alert' && e.payload?.id === 'high-temp'), 'Second thermal episode activates normally');
  events.length = 0;
  await mainMod.api.dismissAlert({ id: 'high-temp' }, mockAlertApp);
  assert(events.some((e) => e.channel === 'smart-alert-clear' && e.payload?.id === 'high-temp'), 'dismissAlert emits smart-alert-clear');
  events.length = 0;
  mainMod.checkSmartAlerts(makeSnap({ ts: t1 + 35_000, maxDie: 89.0 }), mockAlertApp);
  assert(events.length === 0, 'Dismissed thermal episode stays snoozed while temperature remains similar');
  mainMod.checkSmartAlerts(makeSnap({ ts: t1 + 40_000, maxDie: 96.2 }), mockAlertApp);
  assert(events.some((e) => e.channel === 'smart-alert' && e.payload?.id === 'high-temp'), 'Severe thermal escalation (>= 95°C & +6°C) re-alerts user');

  // 5. Critical battery alert auto-resolves immediately when charger is connected
  mainMod.resetSmartAlertsState();
  events.length = 0;
  const t2 = t0 + 400_000;
  mainMod.checkSmartAlerts(makeSnap({ ts: t2, battPct: 9, charging: false }), mockAlertApp);
  assert(events[events.length - 1]?.payload?.id === 'batt-10' && events[events.length - 1]?.payload?.status === 'active', 'Critical battery alert activates at <= 10% discharging');
  mainMod.checkSmartAlerts(makeSnap({ ts: t2 + 5_000, battPct: 10, charging: true }), mockAlertApp);
  const battResolved = events[events.length - 1]?.payload;
  assert(battResolved?.id === 'batt-10' && battResolved?.status === 'resolved' && battResolved?.autoHideMs > 0, 'Critical battery alert auto-resolves with autoHideMs when charger connects');

  // 6. Critical memory pressure includes RAM culprit and auto-resolves when pressure drops
  mainMod.resetSmartAlertsState();
  events.length = 0;
  const t3 = t0 + 600_000;
  mainMod.checkSmartAlerts(makeSnap({ ts: t3, pressure: 4, ramPct: 94 }), mockAlertApp);
  const memAlert = events[events.length - 1]?.payload;
  assert(memAlert?.id === 'mem-pressure' && memAlert?.status === 'active' && memAlert?.culprit?.name === 'Chrome Helper', 'Memory pressure alert is live and includes top RAM culprit');
  mainMod.checkSmartAlerts(makeSnap({ ts: t3 + 5_000, pressure: 1, ramPct: 62 }), mockAlertApp);
  mainMod.checkSmartAlerts(makeSnap({ ts: t3 + 21_000, pressure: 1, ramPct: 60 }), mockAlertApp);
  const memResolved = events[events.length - 1]?.payload;
  assert(memResolved?.id === 'mem-pressure' && memResolved?.status === 'resolved' && memResolved?.autoHideMs > 0, 'Memory pressure alert auto-resolves after 15s nominal pressure');

  // 7. Alert config API (thermal profiles & batt-80 toggle) + macmon --no-ports optimization
  assert(typeof mainMod.api.setActiveView === 'function', 'api.setActiveView is exported function');
  assert(typeof mainMod.api.setAlertConfig === 'function', 'api.setAlertConfig is exported function');
  assert(typeof mainMod.api.setUiScale === 'function', 'api.setUiScale is exported function');
  assert(typeof mainMod.api.exportIncidentLog === 'function', 'api.exportIncidentLog is exported function');
  const scaleRes = await mainMod.api.setUiScale({ scale: 1.15 }, mockAlertApp);
  assert(scaleRes?.ok === true && scaleRes?.scale === 1.15 && scaleRes?.width > 356, 'setUiScale scales window proportionally');
  await mainMod.api.setUiScale({ scale: 1 }, mockAlertApp);
  const viewRes = await mainMod.api.setActiveView({ tab: 'procs', sub: 'dev' }, mockAlertApp);
  assert(viewRes?.ok === true && viewRes?.sub === 'dev', 'setActiveView stores active UI tab/sub');

  const cfgQuiet = await mainMod.api.setAlertConfig({ thermalProfile: 'quiet', batt80Enabled: false, trayMode: 'cpu-temp' }, mockAlertApp);
  assert(cfgQuiet?.thermalThresholdC === 92 && cfgQuiet?.batt80Enabled === false && cfgQuiet?.trayMode === 'cpu-temp', 'setAlertConfig applies quiet profile (92°C), disables batt-80 and switches trayMode');
  mainMod.resetSmartAlertsState();
  events.length = 0;
  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 800_000, maxDie: 88 }), mockAlertApp);
  mainMod.checkSmartAlerts(makeSnap({ ts: t0 + 835_000, maxDie: 89 }), mockAlertApp);
  assert(events.length === 0, 'Quiet profile (92°C) does not fire thermal alert at 89°C');
  await mainMod.api.setAlertConfig({ thermalProfile: 'standard', batt80Enabled: true, trayMode: 'cpu-ram' }, mockAlertApp);

  const noPortsProc = tjs.spawn([(tjs.cwd || '.') + '/executables/macmon', '--no-ports'], { stdout: 'pipe', stderr: 'ignore' });
  const noPortsOut = await noPortsProc.stdout.text();
  await noPortsProc.wait();
  const noPortsData = JSON.parse(noPortsOut || '{}');
  assert(Array.isArray(noPortsData.ports) && noPortsData.ports.length === 0, 'Native macmon --no-ports skips TCP socket scan cleanly');

  mainMod.resetSmartAlertsState();
}

(async () => {
  console.log('====================================================');
  console.log('       Latata.Hub — E2E Test Suite (Backend)       ');
  console.log('====================================================');

  try {
    await runMacmonNativeTest();
    await runBackendApiTest();
    await runConfigAndIntegrityTest();
    await runSmartAlertsLifecycleTest();
  } catch (err) {
    console.error('Fatal test error:', err);
    failed++;
  }

  console.log('\n----------------------------------------------------');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('----------------------------------------------------');

  if (failed > 0) {
    console.error(`FAILED: ${failed} assertions failed!`);
    tjs.exit(1);
  } else {
    console.log('ALL BACKEND E2E TESTS PASSED SUCCESSFULLY! ✓\n');
    tjs.exit(0);
  }
})();
