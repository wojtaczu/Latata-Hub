import { $, esc, safeHtml, rawHtml, HISTORY_LEN, cpuHistory, netDownHistory, netUpHistory, setRing, fmtBytes, fmtDiskBytes, fmtGB, fmtDiskGB, fmtSpeedParts, fmtUptime, tempClass, applyTempEl, drawSparkline, fileIconForExt, junkCatIcon, btKindIcon } from './js/utils.js';
import { I18N } from './js/i18n.js';
import { TOOLTIP_DICTIONARY } from './js/tooltips.js';

let currentLang = localStorage.getItem('latata_lang') || 'pl';
let latestTelemetrySnap = null;

function t(key, ...args) {
  const dict = I18N[currentLang] || I18N.pl;
  const val = dict[key] ?? I18N.pl[key] ?? key;
  if (typeof val === 'function') {
    return val(...args);
  }
  return val;
}

function setLanguage(lang) {
  currentLang = lang === 'en' ? 'en' : 'pl';
  localStorage.setItem('latata_lang', currentLang);
  document.documentElement.lang = currentLang;

  const btnLang = $('btnToggleLang');
  if (btnLang) {
    btnLang.textContent = t('langToggle');
    btnLang.title = t('langToggleTitle');
  }

  if ($('liveDot')) $('liveDot').title = t('liveDotTitle');
  if ($('btnPin')) $('btnPin').title = t('pinTitle');
  if ($('btnCompact')) $('btnCompact').title = t('compactTitle');
  if ($('btnSettings')) $('btnSettings').title = t('settingsBtnTitle');
  if ($('settingsTitle')) $('settingsTitle').textContent = t('settingsTitle');
  if ($('lblSetLang')) $('lblSetLang').textContent = t('lblSetLang');
  if ($('lblSetTooltips')) $('lblSetTooltips').textContent = t('lblSetTooltips');
  if ($('lblSetAutostart')) $('lblSetAutostart').textContent = t('lblSetAutostart');
  if ($('lblSetUiScale')) $('lblSetUiScale').textContent = t('lblSetUiScale');
  const sc100 = document.querySelector('[data-ui-scale="1"]');
  if (sc100) sc100.title = t('uiScaleTitle100');
  const sc115 = document.querySelector('[data-ui-scale="1.15"]');
  if (sc115) sc115.title = t('uiScaleTitle115');
  const sc130 = document.querySelector('[data-ui-scale="1.3"]');
  if (sc130) sc130.title = t('uiScaleTitle130');
  if ($('lblSetThermalProfile')) $('lblSetThermalProfile').textContent = t('lblSetThermalProfile');
  if ($('lblSetBatt80')) $('lblSetBatt80').textContent = t('lblSetBatt80');
  if ($('lblSetTrayMode')) $('lblSetTrayMode').textContent = t('lblSetTrayMode');
  if ($('btnIncidents')) $('btnIncidents').title = t('incidentsBtnTitle');
  if ($('incidentsTitle')) $('incidentsTitle').textContent = t('incidentsTitle');
  if ($('btnClearIncidents')) $('btnClearIncidents').textContent = t('incidentsClear');
  if ($('btnCopyIncidents')) $('btnCopyIncidents').textContent = t('incidentsCopy');
  if ($('btnExportIncidents')) $('btnExportIncidents').textContent = t('incidentsExport');
  if ($('incFilterAll')) $('incFilterAll').textContent = t('incidentsFilterAll');
  if ($('incFilterCrit')) $('incFilterCrit').textContent = t('incidentsFilterCrit');
  if ($('incFilterWarn')) $('incFilterWarn').textContent = t('incidentsFilterWarn');
  if ($('incFilterGood')) $('incFilterGood').textContent = t('incidentsFilterGood');
  if ($('powerDrainHeaderLabel')) $('powerDrainHeaderLabel').textContent = t('powerDrainHeader');
  if ($('powerDrainCols')) $('powerDrainCols').textContent = t('powerDrainCols');
  if ($('sleepBlockersHeaderLabel')) $('sleepBlockersHeaderLabel').textContent = t('sleepBlockersHeader');
  if ($('sleepBlockersCols')) $('sleepBlockersCols').textContent = t('sleepBlockersCols');
  if ($('incidentsDrawer')) $('incidentsDrawer').setAttribute('aria-label', t('incidentsBtnTitle'));
  if ($('settingsDrawer')) $('settingsDrawer').setAttribute('aria-label', t('settingsBtnTitle'));
  if ($('procsFilterInput')) $('procsFilterInput').setAttribute('aria-label', t('portsFilterPlaceholder').replace(/^🔍\s*/, ''));
  renderIncidentsLog();
  if ($('settingsShortcutsHint')) $('settingsShortcutsHint').textContent = t('settingsShortcutsHint');
  const qProf = document.querySelector('[data-thermal-profile="quiet"]');
  if (qProf) qProf.title = t('thermalProfileQuietTitle');
  const sProf = document.querySelector('[data-thermal-profile="standard"]');
  if (sProf) sProf.title = t('thermalProfileStdTitle');
  const aProf = document.querySelector('[data-thermal-profile="aggressive"]');
  if (aProf) aProf.title = t('thermalProfileAggTitle');

  const isPinned = $('btnPin')?.classList.contains('active');
  if ($('layerLabel') && typeof isPinned === 'boolean') {
    $('layerLabel').textContent = isPinned ? t('pinned') : t('pin');
  }
  const isCompact = $('appShell')?.classList.contains('compact-mode');
  if ($('compactLabel') && typeof isCompact === 'boolean') {
    $('compactLabel').textContent = isCompact ? t('expand') : t('collapse');
  }
  updateTooltipsToggleUI();

  const tabDashboard = document.querySelector('.nav-tab[data-tab="dashboard"]');
  if (tabDashboard) { tabDashboard.textContent = t('tabHome'); tabDashboard.title = t('tabHomeTitle'); }
  const tabProcs = document.querySelector('.nav-tab[data-tab="procs"]');
  if (tabProcs) { tabProcs.textContent = t('tabProcs'); tabProcs.title = t('tabProcsTitle'); }
  const tabDisk = document.querySelector('.nav-tab[data-tab="disk"]');
  if (tabDisk) { tabDisk.textContent = t('tabDisk'); tabDisk.title = t('tabDiskTitle'); }
  const tabCleaner = document.querySelector('.nav-tab[data-tab="cleaner"]');
  if (tabCleaner) { tabCleaner.textContent = t('tabCleaner'); tabCleaner.title = t('tabCleanerTitle'); }
  const tabNetwork = document.querySelector('.nav-tab[data-tab="network"]');
  if (tabNetwork) { tabNetwork.textContent = t('tabNetwork'); tabNetwork.title = t('tabNetworkTitle'); }
  const tabSensors = document.querySelector('.nav-tab[data-tab="sensors"]');
  if (tabSensors) { tabSensors.textContent = t('tabSensors'); tabSensors.title = t('tabSensorsTitle'); }

  const subCpu = $('subtabCpu');
  if (subCpu) { subCpu.textContent = t('subtabCpu'); subCpu.title = t('subtabCpuTitle'); }
  const subRam = $('subtabRam');
  if (subRam) { subRam.textContent = t('subtabRam'); subRam.title = t('subtabRamTitle'); }
  const subIo = $('subtabIo');
  if (subIo) { subIo.textContent = t('subtabIo'); subIo.title = t('subtabIoTitle'); }
  const subPorts = $('subtabPorts');
  if (subPorts) {
    const pCount = $('procsPortsCount')?.textContent || '0';
    subPorts.innerHTML = safeHtml`${t('subtabPorts')} (<span id="procsPortsCount">${pCount}</span>)`;
    subPorts.title = t('subtabPortsTitle');
  }
  if ($('ioTitle')) $('ioTitle').textContent = t('ioTitle');
  if ($('ioHeaderLabel')) $('ioHeaderLabel').textContent = t('ioHeaderLabel');
  if ($('ioCols')) $('ioCols').textContent = t('ioCols');
  if ($('llmHeaderLabel')) $('llmHeaderLabel').textContent = t('llmHeader');
  if ($('llmCols')) $('llmCols').textContent = t('llmCols');
  if ($('lblSkipRunning')) $('lblSkipRunning').textContent = t('cleanerSkipRunning');
  if ($('lblSetTheme')) $('lblSetTheme').textContent = t('lblSetTheme');
  const thA = document.querySelector('[data-theme-opt="auto"]'); if (thA) thA.textContent = t('themeAuto');
  const thD = document.querySelector('[data-theme-opt="dark"]'); if (thD) thD.textContent = t('themeDark');
  const thL = document.querySelector('[data-theme-opt="light"]'); if (thL) thL.textContent = t('themeLight');
  if ($('lblSetDensity')) $('lblSetDensity').textContent = t('lblSetDensity');
  const dnC = document.querySelector('[data-density-opt="compact"]'); if (dnC) dnC.textContent = t('densityCompact');
  const dnF = document.querySelector('[data-density-opt="comfortable"]'); if (dnF) dnF.textContent = t('densityComfort');
  if ($('lblSetWindowMode')) $('lblSetWindowMode').textContent = t('lblSetWindowMode');
  const wmD = document.querySelector('[data-win-mode="desktop"]'); if (wmD) wmD.textContent = t('windowModeDesktop');
  const wmP = document.querySelector('[data-win-mode="popover"]'); if (wmP) wmP.textContent = t('windowModePopover');
  if ($('lblSetAutoUpdate')) $('lblSetAutoUpdate').textContent = t('lblSetAutoUpdate');
  if ($('btnCheckUpdate')) $('btnCheckUpdate').textContent = t('btnCheckUpdate');
  if ($('btnSettingsDiag')) $('btnSettingsDiag').textContent = t('btnExportDiag');

  const hudCpu = document.querySelector('#miniHudSystem .hud-tile[data-jump="top-cpu"]');
  if (hudCpu) hudCpu.title = t('hudCpuJumpTitle');
  const hudRam = document.querySelector('#miniHudSystem .hud-tile[data-jump="top-ram"]');
  if (hudRam) hudRam.title = t('hudRamJumpTitle');
  const hudGpu = document.querySelector('#miniHudSystem .hud-tile[data-jump="power"]');
  if (hudGpu) hudGpu.title = t('hudGpuJumpTitle');
  const hudWifi = document.querySelector('#miniHudSystem .hud-tile[data-jump="network"]');
  if (hudWifi) hudWifi.title = t('hudWifiJumpTitle');
  const hudBatt0 = $('btSlot0');
  if (hudBatt0) hudBatt0.title = t('hudBatt0JumpTitle');
  const diskHudBar = $('diskHudBar');
  if (diskHudBar) diskHudBar.title = t('hudDiskJumpTitle');
  const btnHudCleaner = $('btnHudCleaner');
  if (btnHudCleaner) btnHudCleaner.title = t('hudCleanerBtnTitle');

  const stripItems = document.querySelectorAll('.mini-strip-item');
  if (stripItems[0]) stripItems[0].title = t('stripDownTitle');
  if (stripItems[1]) stripItems[1].title = t('stripUpTitle');
  if (stripItems[2]) stripItems[2].title = t('stripPingTitle');
  const stripPorts = $('stripPortsItem');
  if (stripPorts) stripPorts.title = t('stripPortsTitle');

  const glanceLabels = document.querySelectorAll('.home-meta-bar .meta-label');
  if (glanceLabels[0]) glanceLabels[0].textContent = t('glanceMac');
  if (glanceLabels[1]) glanceLabels[1].textContent = t('glanceUptime');
  if (glanceLabels[2]) glanceLabels[2].textContent = t('glanceNet');

  const chips = document.querySelectorAll('.home-chips-grid .home-chip');
  if (chips[0]) {
    chips[0].title = t('chipThermalTitle');
    const ct = chips[0].querySelector('.chip-title');
    if (ct) ct.textContent = t('chipThermalName');
  }
  if (chips[1]) {
    chips[1].title = t('chipBattTitle');
    const ct = chips[1].querySelector('.chip-title');
    if (ct) ct.textContent = t('chipBattName');
  }
  if (chips[2]) {
    chips[2].title = t('chipNetTitle');
    const ct = chips[2].querySelector('.chip-title');
    if (ct) ct.textContent = t('chipNetName');
  }

  const sysPills = document.querySelectorAll('.home-system-status-row .home-sys-pill');
  if (sysPills[0]) sysPills[0].title = t('pillLoadTitle');
  if (sysPills[1]) sysPills[1].title = t('pillSwapTitle');
  if (sysPills[2]) sysPills[2].title = t('pillDockerTitle');
  if ($('pillAutostart')) $('pillAutostart').title = t('pillAutostartTitle');
  if ($('labelAutostart')) $('labelAutostart').textContent = t('autostartLabel');

  const btnHomeClean = $('btnHomeCleanRam');
  if (btnHomeClean) {
    btnHomeClean.title = t('homeCleanRamTitle');
    const lbl = $('homeCleanRamLabel');
    if (lbl) lbl.textContent = t('homeCleanRamBtn');
  }
  const btnHomeSpd = $('btnHomeSpeedtest');
  if (btnHomeSpd) btnHomeSpd.textContent = t('homeSpeedtestBtn');
  const btnHomeDg = $('btnHomeDiag');
  if (btnHomeDg) btnHomeDg.textContent = t('homeDiagBtn');

  if ($('homeSupportText')) $('homeSupportText').textContent = t('supportShortText');
  if ($('homeTopProcsTitle')) $('homeTopProcsTitle').textContent = t('homeTopProcsTitle');
  if ($('homeTopProcsLink')) $('homeTopProcsLink').textContent = t('homeTopProcsLink');
  if ($('supportPaypalLabel')) $('supportPaypalLabel').textContent = t('supportPaypalBtn');
  if ($('btnSupportPaypal')) $('btnSupportPaypal').title = t('supportPaypalTitle');
  if ($('btnSupportLinkedin')) $('btnSupportLinkedin').title = t('supportLinkedinTitle');

  const secPortsH2 = document.querySelector('#sec-ports h2');
  if (secPortsH2) secPortsH2.textContent = t('portsTitle');
  const portsCols = document.querySelector('.ports-block .top-procs-cols');
  if (portsCols) portsCols.textContent = t('portsCols');

  const secCpuH2 = document.querySelector('#sec-cpu h2');
  if (secCpuH2) secCpuH2.textContent = t('cpuTitle');
  const cpuProcHeader = document.querySelector('#sec-cpu .top-procs-header span:first-child');
  if (cpuProcHeader) cpuProcHeader.textContent = t('cpuHeaderLabel');
  const cpuCols = document.querySelector('#sec-cpu .top-procs-cols');
  if (cpuCols) cpuCols.textContent = t('cpuCols');
  const coresTitle = document.querySelector('.cores-section-title');
  if (coresTitle) coresTitle.textContent = t('cpuCoresTitle');

  const secRamH2 = document.querySelector('#sec-ram h2');
  if (secRamH2) secRamH2.textContent = t('ramTitle');
  const ramProcHeader = document.querySelector('#sec-ram .top-procs-header span:first-child');
  if (ramProcHeader) ramProcHeader.textContent = t('ramHeaderLabel');
  const ramCols = document.querySelector('#sec-ram .top-procs-cols');
  if (ramCols) ramCols.textContent = t('ramCols');
  const btnCleanRam = $('btnCleanRam');
  if (btnCleanRam) {
    btnCleanRam.textContent = t('ramCleanBtn');
    btnCleanRam.title = t('ramCleanBtnTitle');
  }
  const ramCleanStatus = $('ramCleanStatus');
  if (ramCleanStatus) ramCleanStatus.textContent = t('ramCleanStatusDefault');
  if ($('lblRamLegendApp')) $('lblRamLegendApp').textContent = t('ramLegendApp');
  if ($('lblRamLegendSys')) $('lblRamLegendSys').textContent = t('ramLegendSys');
  if ($('lblRamLegendComp')) $('lblRamLegendComp').textContent = t('ramLegendComp');

  const secNetH2 = document.querySelector('#sec-net h2');
  if (secNetH2) secNetH2.textContent = t('netTitle');
  const downLabel = document.querySelector('.down-box .net-dir-label');
  if (downLabel) downLabel.innerHTML = `<span class="arrow-down">↓</span> ${t('netDownLabel')}`;
  const upLabel = document.querySelector('.up-box .net-dir-label');
  if (upLabel) upLabel.innerHTML = `<span class="arrow-up">↑</span> ${t('netUpLabel')}`;
  const netLegend = document.querySelectorAll('.sparkline-legend span');
  if (netLegend[0]) netLegend[0].innerHTML = `<i class="leg-dot bg-emerald"></i> ${t('netLegendDown')}`;
  if (netLegend[1]) netLegend[1].innerHTML = `<i class="leg-dot bg-sky"></i> ${t('netLegendUp')}`;
  const btnSpeedtest = $('btnSpeedtest');
  if (btnSpeedtest && !btnSpeedtest.disabled) btnSpeedtest.textContent = t('speedtestBtn');
  if ($('stModeQuick')) {
    $('stModeQuick').textContent = t('stModeQuick');
    $('stModeQuick').title = t('stModeQuickTitle');
  }
  if ($('stModeStandard')) {
    $('stModeStandard').textContent = t('stModeStandard');
    $('stModeStandard').title = t('stModeStandardTitle');
  }
  if ($('stModeLong')) {
    $('stModeLong').textContent = t('stModeLong');
    $('stModeLong').title = t('stModeLongTitle');
  }
  const speedtestStatus = $('speedtestStatus');
  if (speedtestStatus) {
    if (speedtestStatus.dataset.hasResult && lastSpeedtestResult) {
      renderSpeedtestDone(speedtestStatus, lastSpeedtestResult);
    } else if (!speedtestStatus.dataset.hasResult) {
      speedtestStatus.textContent = t('speedtestReady');
    }
  }

  const secWifiH2 = document.querySelector('#sec-wifi h2');
  if (secWifiH2) secWifiH2.textContent = t('wifiTitle');
  if ($('lblWifiRssi')) $('lblWifiRssi').textContent = t('wifiSignal');
  if ($('lblWifiNoise')) $('lblWifiNoise').textContent = t('wifiNoise');
  if ($('lblWifiSnr')) $('lblWifiSnr').textContent = t('wifiSnr');
  if ($('lblNetRouter')) $('lblNetRouter').textContent = t('netRouterLabel');
  if ($('lblNetDns')) $('lblNetDns').textContent = t('netDnsLabel');
  if ($('lblNetSession')) $('lblNetSession').textContent = t('netSessionLabel');

  const secGpuH2 = document.querySelector('#sec-gpu h2');
  if (secGpuH2) secGpuH2.textContent = t('gpuTitle');
  const gpuMetaPairs = document.querySelectorAll('#sec-gpu .meta-pair span');
  if (gpuMetaPairs[0]) gpuMetaPairs[0].textContent = t('vramUsed');
  if (gpuMetaPairs[1]) gpuMetaPairs[1].textContent = t('vramAlloc');
  const tempChips = document.querySelectorAll('.temps-grid .temp-chip .t-name');
  if (tempChips[0]) tempChips[0].textContent = t('tempCpuAvg');
  if (tempChips[1]) tempChips[1].textContent = t('tempCoresPE');
  if (tempChips[2]) tempChips[2].textContent = t('tempGpu');
  if (tempChips[3]) tempChips[3].textContent = t('tempSoc');
  if (tempChips[4]) tempChips[4].textContent = t('tempSsd');
  if (tempChips[5]) tempChips[5].textContent = t('tempBatt');

  const secBattH2 = document.querySelector('#sec-battery h2');
  if (secBattH2) secBattH2.textContent = t('battTitle');
  const battMetaPairs = document.querySelectorAll('#sec-battery .meta-pair span');
  if (battMetaPairs[0]) battMetaPairs[0].textContent = t('battHealth');
  if (battMetaPairs[1]) battMetaPairs[1].textContent = t('battCycles');
  const battMiniStats = document.querySelectorAll('#sec-battery .mini-stat .m-label');
  if (battMiniStats[0]) battMiniStats[0].textContent = t('battPowerLoad');
  if (battMiniStats[1]) battMiniStats[1].textContent = t('battPowerIn');
  if (battMiniStats[2]) battMiniStats[2].textContent = t('battVoltAmp');
  const btCols = document.querySelector('#btDevicesBlock .top-procs-cols');
  if (btCols) btCols.textContent = t('battBtCols');

  const diskUsageH2 = document.querySelector('#diskUsageBlock h2');
  if (diskUsageH2) diskUsageH2.textContent = t('diskUsageTitle');
  const secDiskH2 = document.querySelector('#sec-disk > .card-header h2');
  if (secDiskH2) {
    const dName = $('diskName')?.textContent || 'Macintosh HD';
    secDiskH2.innerHTML = `${esc(t('diskTitle', '__DISK_NAME__'))}`.replace('__DISK_NAME__', `<span id="diskName">${esc(dName)}</span>`);
  }
  const diskMetaPairs = document.querySelectorAll('#sec-disk > .stat-hero-row .meta-pair span');
  if (diskMetaPairs[0]) diskMetaPairs[0].textContent = t('diskTemp');
  if (diskMetaPairs[1]) diskMetaPairs[1].textContent = t('diskUptime');
  const diskSubCols = document.querySelectorAll('#diskUsageBlock .disk-sub-header .top-procs-cols');
  if (diskSubCols[0]) diskSubCols[0].textContent = t('diskDirsCols');
  if (diskSubCols[1]) diskSubCols[1].textContent = t('diskFilesCols');
  const cleanerStatusEl = $('cleanerStatusText');
  if (cleanerStatusEl && !isCleaningOrScanning && !pendingCleanConfirm) {
    cleanerStatusEl.textContent = t('cleanerPrompt');
  }
  const scopeBtns = document.querySelectorAll('.disk-scope-pills [data-disk-scope]');
  if (scopeBtns[0]) scopeBtns[0].textContent = t('diskScopeHome');
  if (scopeBtns[1]) scopeBtns[1].textContent = t('diskScopeApps');
  if (scopeBtns[2]) scopeBtns[2].textContent = t('diskScopeDownloads');
  if (scopeBtns[3]) scopeBtns[3].textContent = t('diskScopeDesktop');

  const cleanerH2 = document.querySelector('#sec-cleaner h2');
  if (cleanerH2) cleanerH2.textContent = t('cleanerTitle');
  const btnScanJunk = $('btnScanJunk');
  if (btnScanJunk) btnScanJunk.textContent = t('cleanerScanBtn');
  const btnCleanRamAlt = $('btnCleanRamAlt');
  if (btnCleanRamAlt) {
    btnCleanRamAlt.textContent = t('ramCleanBtn');
    btnCleanRamAlt.title = t('ramCleanBtnTitle');
  }
  const cleanerDnsStatus = $('cleanerDnsStatus');
  if (cleanerDnsStatus) cleanerDnsStatus.textContent = t('cleanerDnsDesc');

  if ($('procsFilterInput')) {
    $('procsFilterInput').placeholder = t('portsFilterPlaceholder');
  }
  if ($('btnDismissAlert')) {
    $('btnDismissAlert').title = t('alertDismissTitle');
  }
  if ($('btnDiskParent')) {
    $('btnDiskParent').textContent = t('diskParentBtn');
    $('btnDiskParent').title = t('diskParentTitle');
  }
  renderSpeedtestHistory();

  if (window.tiny?.api) {
    tiny.api.call('setLanguage', { lang: currentLang }).catch(() => {});
  }

  if (latestTelemetrySnap) {
    renderTelemetry(latestTelemetrySnap);
  }
  if (latestJunkData) {
    renderJunkCleaner(latestJunkData);
  }
  if (latestDiskUsageData) {
    renderDiskUsage(latestDiskUsageData);
  }
}

let lastAppliedCompactMode = null;

function applyWindowModeUI(desktopWidgetMode, compactMode) {
  if (typeof desktopWidgetMode === 'boolean') {
    const isAlwaysOnTop = !desktopWidgetMode;
    $('btnPin').classList.toggle('active', isAlwaysOnTop);
    $('btnPin').setAttribute('aria-pressed', isAlwaysOnTop ? 'true' : 'false');
    $('layerLabel').textContent = isAlwaysOnTop ? t('pinned') : t('pin');
  }
  if (typeof compactMode === 'boolean') {
    const changed = lastAppliedCompactMode !== compactMode;
    lastAppliedCompactMode = compactMode;
    $('appShell').classList.toggle('compact-mode', compactMode);
    $('btnCompact').classList.toggle('active', !compactMode);
    $('btnCompact').setAttribute('aria-pressed', !compactMode ? 'true' : 'false');
    $('compactLabel').textContent = compactMode ? t('expand') : t('collapse');
    if (changed) {
      updateVisibleCards();
    }
  }
}

const VALID_TABS = new Set(['dashboard', 'procs', 'disk', 'cleaner', 'network', 'sensors']);
const VALID_PROCS_SUBS = new Set(['top-cpu', 'top-ram', 'top-io', 'dev']);
let currentFilter = (() => {
  const saved = localStorage.getItem('latata_active_tab');
  return saved && VALID_TABS.has(saved) ? saved : 'dashboard';
})();
let procsSub = (() => {
  const saved = localStorage.getItem('latata_procs_sub');
  return saved && VALID_PROCS_SUBS.has(saved) ? saved : 'top-cpu';
})();
let procsSearchQuery = '';
const expandedJunkCats = new Set();
const DAILY_PEAK_KEY = 'latata_daily_peak_temp';
const INCIDENT_LOG_KEY = 'latata_incident_log';
const recordedIncidentKeys = new Set();

function getTodayDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function updateDailyPeakTemp(val) {
  const num = Number(val) || 0;
  if (num <= 0) return null;
  const today = getTodayDateKey();
  let peak = null;
  try {
    const raw = localStorage.getItem(DAILY_PEAK_KEY);
    peak = raw ? JSON.parse(raw) : null;
  } catch (_) {}
  if (!peak || peak.date !== today || num > (Number(peak.value) || 0)) {
    const nowD = new Date();
    const time = `${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}`;
    peak = { date: today, value: Math.round(num * 10) / 10, time };
    try {
      localStorage.setItem(DAILY_PEAK_KEY, JSON.stringify(peak));
    } catch (_) {}
  }
  return peak;
}

const INCIDENT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const INCIDENT_MAX_ITEMS = 200;
let activeIncidentFilter = 'all';

function dateKeyFromTs(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayLabel(dateKey) {
  const today = getTodayDateKey();
  if (dateKey === today) return t('incidentsToday');
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  if (dateKey === yesterday) return t('incidentsYesterday');
  return dateKey;
}

function loadIncidentLog() {
  try {
    const raw = localStorage.getItem(INCIDENT_LOG_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const cutoff = Date.now() - INCIDENT_MAX_AGE_MS;
    return Array.isArray(list)
      ? list
          .filter((it) => (Number(it?.ts) || 0) >= cutoff)
          .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0))
          .slice(0, INCIDENT_MAX_ITEMS)
      : [];
  } catch (_) {
    return [];
  }
}

function persistIncidentList(list) {
  try {
    localStorage.setItem(INCIDENT_LOG_KEY, JSON.stringify(list.slice(0, INCIDENT_MAX_ITEMS)));
  } catch (_) {}
}

function formatFullClockTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function saveIncidentEntry(alert, skipRender = false) {
  if (!alert || !alert.id || !alert.title) return;
  const ts = Number(alert.timestamp ?? alert.ts) || Date.now();
  const dedupKey = `${alert.id}:${alert.status || 'info'}:${alert.startedAt || ts}`;
  if (recordedIncidentKeys.has(dedupKey)) return;
  recordedIncidentKeys.add(dedupKey);
  if (recordedIncidentKeys.size > 500) {
    const first = recordedIncidentKeys.values().next().value;
    if (first !== undefined) recordedIncidentKeys.delete(first);
  }
  const time = formatFullClockTime(ts);
  const culpritName = typeof alert.culprit === 'string' ? alert.culprit : (alert.culprit?.name || '');
  const culpritTab = alert.culpritTab || alert.action?.tab || 'top-cpu';
  const list = loadIncidentLog();
  // Avoid duplicating identical entry already stored before reload
  if (list.some((it) => it.dedupKey === dedupKey)) return;
  list.unshift({
    id: alert.id,
    dedupKey,
    level: alert.level || 'warn',
    status: alert.status || 'info',
    title: alert.title,
    body: alert.body || '',
    culprit: culpritName,
    culpritTab,
    time,
    date: dateKeyFromTs(ts),
    ts,
  });
  persistIncidentList(list);
  if (!skipRender) renderIncidentsLog();
}

function mergeBackendAlertHistory(historyList) {
  if (!Array.isArray(historyList) || historyList.length === 0) return;
  for (let i = historyList.length - 1; i >= 0; i--) {
    saveIncidentEntry(historyList[i], true);
  }
  renderIncidentsLog();
}

function buildIncidentExportText(items) {
  const header = `Latata.Hub — Incident & Alert Log (${getTodayDateKey()})\n${'='.repeat(56)}\n`;
  if (!items.length) return `${header}(no events)\n`;
  const lines = items.map((it) => {
    const dKey = it.date || dateKeyFromTs(it.ts);
    const lvl = String(it.level || 'warn').toUpperCase();
    const cul = it.culprit ? ` | Culprit: ${it.culprit}` : '';
    return `[${dKey} ${it.time || ''}] [${lvl}] ${it.title} — ${it.body}${cul}`;
  });
  return `${header}${lines.join('\n')}\n`;
}

function renderIncidentsLog() {
  const all = loadIncidentLog();
  const todayKey = getTodayDateKey();
  const todayItems = all.filter((it) => (it.date || dateKeyFromTs(it.ts)) === todayKey);
  const todayCrit = todayItems.filter((it) => it.level === 'crit').length;

  const badge = $('incidentsBadge');
  if (badge) {
    badge.textContent = todayItems.length > 99 ? '99+' : String(todayItems.length);
    badge.hidden = todayItems.length === 0;
  }

  const summary = $('incidentsSummary');
  if (summary) {
    summary.textContent = t('incidentsSummaryFmt', todayItems.length, todayCrit, all.length);
  }

  const filtered = activeIncidentFilter === 'all'
    ? all
    : all.filter((it) => it.level === activeIncidentFilter);

  const container = $('incidentsList');
  if (!container) return;
  if (filtered.length === 0) {
    container.innerHTML = `<div class="port-empty">${esc(t('incidentsEmpty'))}</div>`;
    return;
  }

  let lastDate = '';
  const chunks = [];
  for (const it of filtered) {
    const dKey = it.date || dateKeyFromTs(it.ts);
    if (dKey !== lastDate) {
      lastDate = dKey;
      chunks.push(`<div class="incidents-day-header">${esc(formatDayLabel(dKey))}</div>`);
    }
    const culpritHtml = it.culprit && it.culprit !== 'GPU'
      ? ` · <button type="button" class="inc-culprit-btn" data-inc-culprit="${esc(it.culprit)}" data-inc-tab="${esc(it.culpritTab || 'top-cpu')}">${esc(it.culprit)}</button>`
      : (it.culprit ? ` · ${esc(it.culprit)}` : '');
    chunks.push(`
      <div class="incident-row">
        <span class="inc-dot ${esc(it.level)}"></span>
        <div class="inc-meta">
          <span class="inc-title">${esc(it.title)}</span>
          <span class="inc-sub">${esc(it.body)}${culpritHtml}</span>
        </div>
        <span class="inc-time">${esc(it.time || '')}</span>
      </div>`);
  }
  container.innerHTML = chunks.join('');
}

const UI_SCALE_OPTIONS = [1, 1.15, 1.3];
let alertUiScale = (() => {
  const saved = Number(localStorage.getItem('latata_ui_scale'));
  return UI_SCALE_OPTIONS.includes(saved) ? saved : 1;
})();

function applyUiScale(scale, syncWindow = false) {
  const num = Number(scale) || 1;
  alertUiScale = UI_SCALE_OPTIONS.includes(num) ? num : 1;
  localStorage.setItem('latata_ui_scale', String(alertUiScale));
  document.documentElement.style.zoom = String(alertUiScale);
  document.querySelectorAll('#uiScaleSeg [data-ui-scale]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.uiScale) === alertUiScale);
  });
  if (syncWindow && window.tiny?.api) {
    tiny.api.call('setUiScale', { scale: alertUiScale }).catch(() => {});
  }
}

function stepUiScale(delta) {
  const idx = UI_SCALE_OPTIONS.indexOf(alertUiScale);
  const nextIdx = Math.max(0, Math.min(UI_SCALE_OPTIONS.length - 1, (idx === -1 ? 0 : idx) + delta));
  applyUiScale(UI_SCALE_OPTIONS[nextIdx], true);
}

let alertTrayMode = localStorage.getItem('latata_tray_mode') || 'cpu-ram';

const selectedJunkCats = new Set(['caches', 'dev', 'logs']);
let pendingCleanConfirm = false;
let cleanConfirmTimer = null;
let latestJunkData = null;
let isCleaningOrScanning = false;
let latestDiskUsageData = null;
let isScanningDiskUsageUI = false;
let activeDiskScopePath = '';


function renderDiskUsage(usage) {
  if (!usage || typeof usage !== 'object') return;
  latestDiskUsageData = usage;

  const badge = $('diskUsagePathBadge');
  if (badge) {
    const disp = usage.displayPath === '~' || !usage.displayPath
      ? t('homeFolderDisplay')
      : usage.displayPath;
    badge.textContent = disp;
    badge.title = usage.rootPath || '';
  }

  const parentBtn = $('btnDiskParent');
  if (parentBtn) {
    const parentP = usage.parentPath ? String(usage.parentPath) : '';
    parentBtn.hidden = !parentP;
    parentBtn.dataset.parentPath = parentP;
    parentBtn.textContent = t('diskParentBtn');
    parentBtn.title = parentP ? `${t('diskParentTitle')} (${parentP})` : t('diskParentTitle');
  }

  const dirs = Array.isArray(usage.topDirs) ? usage.topDirs : [];
  const files = Array.isArray(usage.topFiles) ? usage.topFiles : [];

  if ($('topDirsHeaderLabel')) {
    $('topDirsHeaderLabel').textContent = t('diskDirsHeader', dirs.length);
  }
  if ($('topFilesHeaderLabel')) {
    $('topFilesHeaderLabel').textContent = t('diskFilesHeader', files.length);
  }

  const dirsEl = $('topDirsList');
  const filesEl = $('topFilesList');

  // Render SVG stacked treemap bar for top 5 directories
  const treemapWrap = $('diskTreemapWrap');
  const treemapSvg = $('diskTreemapSvg');
  const treemapLegend = $('diskTreemapLegend');
  if (treemapWrap && treemapSvg && treemapLegend) {
    if (dirs.length === 0) {
      treemapWrap.hidden = true;
    } else {
      const palette = ['#38bdf8', '#a855f7', '#34d399', '#facc15', '#fb7185', '#64748b'];
      const top5 = dirs.slice(0, 5);
      const sumTop5 = top5.reduce((s, d) => s + (Number(d.bytes) || 0), 0);
      const totalB = Math.max(sumTop5, Number(usage.totalScannedBytes) || sumTop5, 1);
      const restB = Math.max(0, totalB - sumTop5);
      const segments = [...top5.map((d) => ({ name: d.name, bytes: Number(d.bytes) || 0, path: d.path }))];
      if (restB > totalB * 0.03) segments.push({ name: t('diskTreemapRest'), bytes: restB, path: '' });
      const segSum = Math.max(1, segments.reduce((s, d) => s + d.bytes, 0));
      let x = 0;
      treemapSvg.innerHTML = segments
        .map((seg, i) => {
          const w = Math.max(2, (seg.bytes / segSum) * 320);
          const color = palette[i % palette.length];
          const rect = safeHtml`<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="14" fill="${color}" data-drill-dir="${seg.path}"><title>${seg.name} — ${fmtDiskBytes(seg.bytes, 1)}</title></rect>`;
          x += w;
          return rect;
        })
        .join('');
      treemapLegend.innerHTML = segments
        .slice(0, 4)
        .map((seg, i) => {
          const pct = Math.round((seg.bytes / segSum) * 100);
          const shortName = seg.name.length > 10 ? seg.name.slice(0, 9) + '…' : seg.name;
          return safeHtml`<span class="treemap-leg-item"><i class="treemap-swatch" style="background:${palette[i % palette.length]}"></i>${shortName} ${pct}%</span>`;
        })
        .join('');
      treemapWrap.hidden = false;
    }
  }

  if (usage.permissionDenied && dirs.length === 0 && files.length === 0) {
    if (dirsEl) {
      const lowerScope = String(activeDiskScopePath || '').toLowerCase();
      const isFilesScope = lowerScope.includes('/downloads') || lowerScope.includes('/desktop');
      const btnLabel = isFilesScope ? t('diskTccBtn') : t('diskTccBtnFullDisk');
      dirsEl.innerHTML = `
        <div class="port-empty tcc-permission-box" style="padding: 16px 12px; text-align: center;">
          <div style="margin-bottom: 10px; font-size: 11px; line-height: 1.4; color: #fca5a5;">${esc(t('diskTccPermissionDenied'))}</div>
          <button class="tcc-grant-btn" type="button" id="btnOpenTccSettings">
            ${esc(btnLabel)}
          </button>
        </div>`;
      const btn = $('btnOpenTccSettings');
      if (btn) {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          tiny.api.call('openPrivacySettings', { scope: activeDiskScopePath }).catch(() => {});
        });
      }
    }
    if (filesEl) {
      filesEl.innerHTML = '';
    }
    return;
  }

  const noticeNotes = [];
  if (usage.timedOut) {
    noticeNotes.push(`<div class="disk-timeout-note">${esc(t('diskTimeoutPartial'))}</div>`);
  }
  if (usage.truncated) {
    noticeNotes.push(`<div class="disk-tcc-partial-note">${esc(t('diskTruncatedNote'))}</div>`);
  }
  if (usage.permissionDenied) {
    noticeNotes.push(`<div class="disk-tcc-partial-note">${esc(t('diskTccPartialNote'))}</div>`);
  }
  const topNotesHtml = noticeNotes.join('');

  if (dirsEl) {
    if (dirs.length === 0) {
      dirsEl.innerHTML = `${topNotesHtml}<div class="port-empty">${esc(t('diskDirsEmpty'))}</div>`;
    } else {
      const maxDirB = Math.max(1024, ...dirs.map((d) => Number(d.bytes) || 0));
      dirsEl.innerHTML =
        topNotesHtml +
        dirs
        .map((d, idx) => {
          const b = Number(d.bytes) || 0;
          const barW = Math.min(100, Math.max(3, (b / maxDirB) * 100));
          const icon = d.isApp ? '🚀' : '📁';
          const valColor = b >= 1024 * 1024 * 1024 ? '#fcd34d' : '#7dd3fc';
          return `
          <div class="proc-row dir-row-clickable" data-drill-dir="${esc(d.path)}" title="${esc(t('revealInFinder'))}: ${esc(d.shortPath)}">
            <div class="proc-bar-bg disk-dir-bar" style="width: ${barW.toFixed(1)}%"></div>
            <div class="proc-left">
              <span class="proc-rank">#${idx + 1}</span>
              <span class="proc-icon-fallback">${icon}</span>
              <div class="junk-text-wrap">
                <span class="proc-name">${esc(d.name)}</span>
                <span class="junk-sub">${esc(d.shortPath)}</span>
              </div>
            </div>
            <div class="proc-right">
              <span class="proc-primary" style="color: ${valColor}">${esc(fmtDiskBytes(b, 1))}</span>
              <button class="reveal-finder-btn" type="button" data-reveal-path="${esc(d.path)}" title="${esc(t('revealInFinder'))}: ${esc(d.shortPath)}">📂</button>
            </div>
          </div>`;
        })
        .join('');
    }
  }

  if (filesEl) {
    if (files.length === 0) {
      filesEl.innerHTML = `<div class="port-empty">${esc(t('diskFilesEmpty'))}</div>`;
    } else {
      const maxFileB = Math.max(1024, ...files.map((f) => Number(f.bytes) || 0));
      filesEl.innerHTML = files
        .map((f, idx) => {
          const b = Number(f.bytes) || 0;
          const barW = Math.min(100, Math.max(3, (b / maxFileB) * 100));
          const valColor = b >= 500 * 1024 * 1024 ? '#fda4af' : b >= 100 * 1024 * 1024 ? '#fcd34d' : '#d8b4fe';
          return `
          <div class="proc-row" title="${esc(f.shortPath)} (${esc(fmtDiskBytes(b, 2))})">
            <div class="proc-bar-bg disk-file-bar" style="width: ${barW.toFixed(1)}%"></div>
            <div class="proc-left">
              <span class="proc-rank">#${idx + 1}</span>
              <span class="proc-icon-fallback">${fileIconForExt(f.ext)}</span>
              <div class="junk-text-wrap">
                <span class="proc-name">${esc(f.name)}</span>
                <span class="junk-sub">${esc(f.shortPath)}</span>
              </div>
            </div>
            <div class="proc-right">
              <span class="proc-primary" style="color: ${valColor}">${esc(fmtDiskBytes(b, 1))}</span>
              <button class="reveal-finder-btn" type="button" data-reveal-path="${esc(f.path)}" title="${esc(t('revealInFinder'))}: ${esc(f.shortPath)}">📂</button>
            </div>
          </div>`;
        })
        .join('');
    }
  }
}


function renderJunkCleaner(junk) {
  if (!junk || !Array.isArray(junk.categories)) return;
  latestJunkData = junk;

  const totalBytes = Number(junk.totalBytes) || 0;
  let selectedBytes = 0;
  for (const c of junk.categories) {
    if (selectedJunkCats.has(c.id)) {
      selectedBytes += Number(c.bytes) || 0;
    }
  }

  const hudBadge = $('hudJunkBadge');
  if (hudBadge) {
    hudBadge.textContent = totalBytes > 1000 * 1000 ? fmtDiskBytes(totalBytes, 0) : t('hudCleaner');
  }

  const totalBadge = $('junkTotalBadge');
  if (totalBadge) {
    totalBadge.textContent = t('cleanerToRecover', fmtDiskBytes(selectedBytes, 1));
    totalBadge.className = selectedBytes > 50 * 1000 * 1000 ? 'card-pill warn' : 'card-pill good';
  }

  const btnClean = $('btnCleanJunk');
  if (btnClean && !isCleaningOrScanning) {
    btnClean.textContent = selectedBytes > 0 ? t('cleanerCleanBtnBytes', fmtDiskBytes(selectedBytes, 0)) : t('cleanerCleanBtn');
  }

  const listEl = $('junkCategoriesList');
  if (!listEl) return;

  const catKeyMap = {
    caches: { title: 'catCachesTitle', sub: 'catCachesSub' },
    dev: { title: 'catDevTitle', sub: 'catDevSub' },
    logs: { title: 'catLogsTitle', sub: 'catLogsSub' },
    trash: { title: 'catTrashTitle', sub: 'catTrashSub' },
    temp: { title: 'catTempTitle', sub: 'catTempSub' },
  };

  const maxCatBytes = Math.max(10 * 1024 * 1024, ...junk.categories.map((c) => Number(c.bytes) || 0));
  listEl.innerHTML = junk.categories
    .map((c) => {
      const b = Number(c.bytes) || 0;
      const checked = selectedJunkCats.has(c.id) ? 'checked' : '';
      const barW = b > 0 ? Math.min(100, Math.max(3, (b / maxCatBytes) * 100)) : 0;
      const valColor = b > 100 * 1024 * 1024 ? '#fcd34d' : b > 0 ? '#6ee7b7' : 'var(--text-muted)';
      const localized = catKeyMap[c.id];
      const title = localized ? t(localized.title) : c.title;
      const sub = localized ? (c.id === 'trash' ? t(localized.sub, c.count || 0) : t(localized.sub)) : c.subtitle;
      const previewItems = Array.isArray(c.items) ? c.items.filter((it) => Number(it.bytes) > 0) : [];
      const hasPreview = previewItems.length > 0;
      const isExpanded = expandedJunkCats.has(c.id);
      const expandBtn = hasPreview
        ? `<button class="junk-expand-btn" type="button" data-expand-junk="${esc(c.id)}" title="${esc(t('junkExpandTitle'))}">${isExpanded ? '▴' : '▾'}</button>`
        : '';
      const previewHtml = hasPreview
        ? `<div class="junk-preview-list" ${isExpanded ? '' : 'hidden'}>${previewItems
            .map((it) => {
              const runTag = it.running ? `<span class="junk-running-badge">${esc(t('junkRunningBadge'))}</span>` : '';
              const revBtn = it.path
                ? `<button class="reveal-finder-btn junk-reveal-btn" type="button" data-reveal-path="${esc(it.path)}" title="${esc(t('revealInFinder'))}">📂</button>`
                : '';
              return `<div class="junk-preview-row"><span class="junk-preview-name" title="${esc(it.path || it.name)}">${esc(it.name)}</span><span class="junk-preview-right">${runTag}<span class="junk-preview-size">${esc(fmtDiskBytes(it.bytes, 1))}</span>${revBtn}</span></div>`;
            })
            .join('')}</div>`
        : '';
      return `
      <div class="junk-cat-wrap">
        <label class="proc-row junk-row" data-junk-id="${esc(c.id)}">
          <div class="proc-bar-bg ram-bar" style="width: ${barW.toFixed(1)}%"></div>
          <div class="proc-left">
            <input type="checkbox" class="junk-check" data-junk-check="${esc(c.id)}" ${checked} />
            <span class="proc-icon-fallback">${junkCatIcon(c.id)}</span>
            <div class="junk-text-wrap">
              <span class="proc-name">${esc(title)}</span>
              <span class="junk-sub" title="${esc(sub)}">${esc(sub)}</span>
            </div>
          </div>
          <div class="proc-right">
            <span class="proc-primary" style="color: ${valColor}">${esc(fmtDiskBytes(b, 1))}</span>
            ${expandBtn}
          </div>
        </label>
        ${previewHtml}
      </div>`;
    })
    .join('');
}

function applyCaffeinateUI(active) {
  const btn = $('btnCaffeinate');
  if (!btn) return;
  const isOn = Boolean(active);
  btn.classList.toggle('active', isOn);
  btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
  btn.title = isOn ? t('caffeinateOnTitle') : t('caffeinateOffTitle');
}


function localizedBtDisplayName(devItem) {
  if (!devItem || typeof devItem !== 'object') return String(devItem || 'Bluetooth');
  const base = String(devItem.baseName || devItem.name || 'Bluetooth').trim();
  if (devItem.part === 'left') return `${base} — ${t('btLeftFull')}`;
  if (devItem.part === 'right') return `${base} — ${t('btRightFull')}`;
  if (devItem.part === 'case') return `${base} — ${t('btCaseFull')}`;
  return base;
}

function ringStrokeClassForBattery(pct, charging) {
  if (charging) return 'ring-fg stroke-amber';
  if (pct <= 15) return 'ring-fg stroke-rose';
  if (pct <= 25) return 'ring-fg stroke-amber';
  return 'ring-fg stroke-emerald';
}

function shortBtName(devItem) {
  if (devItem && typeof devItem === 'object') {
    if (devItem.part === 'left') return t('btLeftShort');
    if (devItem.part === 'right') return t('btRightShort');
    if (devItem.part === 'case') return t('btCaseShort');
  }
  const raw = String((devItem && devItem.name) || devItem || 'Bluetooth').trim();
  if (raw.length <= 10) return raw;
  const cleaned = raw
    .replace(/^soundcore\s+/i, '')
    .replace(/^Apple\s+/i, '')
    .replace(/\s+Keyboard$/i, '')
    .replace(/\s+Mouse$/i, '')
    .replace(/\s+Trackpad$/i, '');
  return cleaned.length <= 11 ? cleaned : cleaned.slice(0, 10) + '…';
}

const frontendIconCache = new Map();
let hasCompletedFirstRender = false;
let lastHeartbeatSentAt = 0;
let lastTelemetryReceivedAt = Date.now();
let lastMacmonFreshAt = 0;
let diskScanUiSeq = 0;

const CRITICAL_SYSTEM_PROCS = new Set([
  'windowserver',
  'kernel_task',
  'launchd',
  'finder',
  'dock',
  'loginwindow',
  'coreservicesuiagent',
  'cfprefsd',
  'mds',
  'mds_stores',
  'mdnsresponder',
  'syspolicyd',
  'tccd',
  'usereventagent',
  'bluetoothd',
  'airportd',
  'coreaudiod',
]);

function isCriticalProcess(name) {
  return CRITICAL_SYSTEM_PROCS.has(String(name || '').trim().toLowerCase());
}

function needsKillConfirm(name, memBytes = 0) {
  return isCriticalProcess(name) || Number(memBytes) >= 500 * 1024 * 1024;
}

function updateLiveDotUI(macmonOk = null, macmonAgeMs = null) {
  const dot = $('liveDot');
  if (!dot) return;
  const now = Date.now();
  if (macmonOk === true) {
    lastMacmonFreshAt = now;
  }
  const ageMs = typeof macmonAgeMs === 'number'
    ? macmonAgeMs
    : (lastMacmonFreshAt > 0 ? Math.max(0, now - lastMacmonFreshAt) : (now - lastTelemetryReceivedAt));
  const ageSec = Math.max(1, Math.round(ageMs / 1000));

  dot.classList.remove('ok', 'stale', 'error');
  if (ageMs > 15_000) {
    dot.classList.add('error');
    dot.title = t('liveDotErrorTitle');
  } else if (ageMs > 5_000 || macmonOk === false) {
    dot.classList.add('stale');
    dot.title = t('liveDotStaleTitle', ageSec);
  } else {
    dot.classList.add('ok');
    dot.title = t('liveDotTitle');
  }
}

function hydrateSnapshotIcons(snap) {
  if (!snap) return;
  const hydrateList = (list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item) continue;
      const key = item.iconKey || item.name || '';
      if (item.icon && String(item.icon).startsWith('data:image/')) {
        if (key) frontendIconCache.set(key, item.icon);
      } else if (key && frontendIconCache.has(key)) {
        item.icon = frontendIconCache.get(key);
      }
    }
  };
  hydrateList(snap.cpu?.topProcesses);
  hydrateList(snap.memory?.topProcesses);
  hydrateList(snap.disk?.topIoProcesses);
  hydrateList(snap.dev?.ports);
  if (!snap.junk && latestJunkData) snap.junk = latestJunkData;
  if (!snap.diskUsage && latestDiskUsageData) snap.diskUsage = latestDiskUsageData;
}

function renderProcIcon(iconDataUrl, name, iconKey = '') {
  const cacheKey = iconKey || name || '';
  let resolvedIcon = iconDataUrl;
  if (resolvedIcon && String(resolvedIcon).startsWith('data:image/')) {
    if (cacheKey) frontendIconCache.set(cacheKey, resolvedIcon);
  } else if (cacheKey && frontendIconCache.has(cacheKey)) {
    resolvedIcon = frontendIconCache.get(cacheKey);
  }
  if (resolvedIcon && String(resolvedIcon).startsWith('data:image/')) {
    return `<img class="proc-icon" src="${esc(resolvedIcon)}" alt="" />`;
  }
  const initial = String(name || '?').replace(/^[^a-zA-Z0-9]+/, '').slice(0, 2).toUpperCase() || '⚙';
  return `<span class="proc-icon-fallback">${esc(initial)}</span>`;
}

function updateVisibleCards() {
  const shell = $('appShell');
  shell.setAttribute('data-view', currentFilter);

  const isDashboard = currentFilter === 'dashboard';

  // 1. Tab Bar active states & ARIA
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    const isSel = tab.dataset.tab === currentFilter;
    tab.classList.toggle('active', isSel);
    tab.setAttribute('aria-selected', isSel ? 'true' : 'false');
  });

  // 2. Rings Panel vs Cards Container toggle
  const ringsPanel = $('ringsPanel');
  const cardsContainer = $('cardsContainer');
  if (ringsPanel) {
    ringsPanel.classList.toggle('hidden-for-cards', !isDashboard);
  }
  if (cardsContainer) {
    cardsContainer.classList.toggle('hidden-for-dashboard', isDashboard);
  }

  // 3. Procs subnav & filter bar toggle
  const procsSubnav = $('procsSubnav');
  if (procsSubnav) {
    procsSubnav.hidden = (currentFilter !== 'procs');
    document.querySelectorAll('[data-procs-sub]').forEach((btn) => {
      const isSel = btn.dataset.procsSub === procsSub;
      btn.classList.toggle('active', isSel);
      btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
    });
  }
  const procsFilterBar = $('procsFilterBar');
  if (procsFilterBar) {
    procsFilterBar.hidden = (currentFilter !== 'procs');
  }

  // 4. Cards visibility
  document.querySelectorAll('.card').forEach((card) => {
    if (isDashboard) {
      card.hidden = true;
      return;
    }
    const id = card.id;
    if (currentFilter === 'procs') {
      if (procsSub === 'top-cpu') card.hidden = (id !== 'sec-cpu');
      else if (procsSub === 'top-ram') card.hidden = (id !== 'sec-ram');
      else if (procsSub === 'top-io') card.hidden = (id !== 'sec-io');
      else if (procsSub === 'dev') card.hidden = (id !== 'sec-ports');
      else card.hidden = true;
    } else if (currentFilter === 'disk') {
      card.hidden = (id !== 'sec-disk');
    } else if (currentFilter === 'cleaner') {
      card.hidden = (id !== 'sec-cleaner');
    } else if (currentFilter === 'network') {
      card.hidden = (id !== 'sec-net' && id !== 'sec-wifi');
    } else if (currentFilter === 'sensors' || currentFilter === 'power') {
      card.hidden = (id !== 'sec-gpu' && id !== 'sec-battery');
    } else {
      card.hidden = false;
    }
  });

  // 5. Ring tiles & Strip item active highlights
  document.querySelectorAll('.hud-tile').forEach((tile) => {
    const jump = tile.dataset.jump;
    let isActive = false;
    if (currentFilter === 'procs') {
      isActive = (jump === procsSub) || (jump === 'top-cpu' && procsSub === 'top-cpu') || (jump === 'top-ram' && procsSub === 'top-ram');
    } else if (currentFilter === 'sensors') {
      isActive = (jump === 'power');
    } else if (currentFilter === 'network') {
      isActive = (jump === 'network');
    } else if (currentFilter === 'disk') {
      isActive = (jump === 'disk');
    }
    tile.classList.toggle('active', isActive);
  });

  const stripPortsItem = $('stripPortsItem');
  if (stripPortsItem) {
    stripPortsItem.classList.toggle('active', currentFilter === 'procs' && procsSub === 'dev');
  }

  const diskHudBar = $('diskHudBar');
  if (diskHudBar) {
    diskHudBar.classList.toggle('active', currentFilter === 'disk');
  }

  localStorage.setItem('latata_active_tab', currentFilter);
  localStorage.setItem('latata_procs_sub', procsSub);
  if (window.tiny?.api) {
    tiny.api.call('setActiveView', { tab: currentFilter, sub: procsSub }).catch(() => {});
  }
}

function setProcsSub(sub) {
  currentFilter = 'procs';
  procsSub = sub;
  updateVisibleCards();
  if (latestTelemetrySnap) {
    renderTelemetry(latestTelemetrySnap, true);
  }
  const container = $('cardsContainer');
  if (container) container.scrollTop = 0;
  const rings = $('ringsPanel');
  if (rings) rings.scrollTop = 0;
}

function setActiveTab(target, sub = null) {
  if (target === 'dashboard') {
    currentFilter = 'dashboard';
  } else if (target === 'procs') {
    currentFilter = 'procs';
    if (sub) procsSub = sub;
  } else if (target === 'top-cpu') {
    currentFilter = 'procs';
    procsSub = 'top-cpu';
  } else if (target === 'top-ram') {
    currentFilter = 'procs';
    procsSub = 'top-ram';
  } else if (target === 'dev') {
    currentFilter = 'procs';
    procsSub = 'dev';
  } else if (target === 'disk') {
    currentFilter = 'disk';
    if (!latestDiskUsageData && !isScanningDiskUsageUI) {
      triggerDiskUsageScan('');
    }
  } else if (target === 'cleaner') {
    currentFilter = 'cleaner';
  } else if (target === 'network') {
    currentFilter = 'network';
  } else if (target === 'power' || target === 'sensors') {
    currentFilter = 'sensors';
  } else {
    currentFilter = target;
  }
  updateVisibleCards();
  if (latestTelemetrySnap) {
    renderTelemetry(latestTelemetrySnap, true);
  }
  const container = $('cardsContainer');
  if (container) container.scrollTop = 0;
  const rings = $('ringsPanel');
  if (rings) rings.scrollTop = 0;
}

function pushTelemetryHistory(snap) {
  if (!snap) return;
  netDownHistory.push((snap.network?.rxBytesPerSec || 0) / 1024);
  if (netDownHistory.length > HISTORY_LEN) netDownHistory.shift();
  netUpHistory.push((snap.network?.txBytesPerSec || 0) / 1024);
  if (netUpHistory.length > HISTORY_LEN) netUpHistory.shift();
  cpuHistory.push(snap.cpu?.totalPercent || 0);
  if (cpuHistory.length > HISTORY_LEN) cpuHistory.shift();
}

function renderTelemetry(snap, forceFull = true) {
  if (!snap) return;
  hydrateSnapshotIcons(snap);
  latestTelemetrySnap = snap;
  const fullRender = Boolean(forceFull) || !hasCompletedFirstRender;
  updateLiveDotUI(snap.macmonOk !== false, snap.macmonAgeMs);

  const { cpu, memory, network, wifi, gpu, temps, battery, disk, dev, bluetooth } = snap;

  applyWindowModeUI(snap.desktopWidgetMode, snap.compactMode);
  if (typeof snap.caffeinateActive === 'boolean') {
    applyCaffeinateUI(snap.caffeinateActive);
  }

  // Low Battery Warning Theme (<10% / <=10% while discharging)
  const macBattPct = battery?.percent ?? 100;
  const isLowBattWarning = macBattPct <= 10 && !battery?.charging;
  $('appShell').classList.toggle('low-battery-warning', isLowBattWarning);

  // 1. Mini HUD 4 Gauges (macOS System Mode)
  const cpuPct = Math.round(cpu?.totalPercent || 0);
  setRing($('ringCpu'), cpuPct);
  $('hudCpuPct').textContent = `${cpuPct}%`;
  $('hudCpuTemp').textContent = temps?.cpu > 0 ? `${temps.cpu.toFixed(0)}°C` : `${cpu?.coreCount || 8}C`;

  const ramPct = Math.round(memory?.percent || 0);
  setRing($('ringRam'), ramPct);
  $('hudRamPct').textContent = `${ramPct}%`;
  $('hudRamUsed').textContent = fmtGB(memory?.used || 0, 1);

  const gpuPct = Math.round(gpu?.deviceUtilization || 0);
  setRing($('ringGpu'), gpuPct);
  $('hudGpuPct').textContent = `${gpuPct}%`;
  $('hudGpuTemp').textContent = temps?.gpu > 0 ? `${temps.gpu.toFixed(0)}°C` : 'GPU';

  const wifiPct = Math.round(wifi?.qualityPercent || 0);
  setRing($('ringWifi'), wifiPct);
  $('hudWifiPct').textContent = `${wifiPct}%`;
  $('hudWifiDbm').textContent = wifi?.rssi ? `${wifi.rssi}dBm` : t('wifiNone');

  // 1b. Mini HUD 4 Gauges (macOS Battery + Bluetooth Widget Mode)
  const ringBatt0 = $('ringBatt0');
  if (ringBatt0) {
    setRing(ringBatt0, macBattPct);
    ringBatt0.setAttribute('class', ringStrokeClassForBattery(macBattPct, battery?.charging));
    $('hudBattIcon0').textContent = battery?.charging ? '⚡' : '💻';
    $('hudBattPct0').textContent = `${macBattPct}%`;
    $('hudBattLabel0').textContent = 'MacBook';
  }
  const btList = Array.isArray(bluetooth) ? bluetooth : [];
  if ($('miniHudBattery')) {
    $('miniHudBattery').classList.toggle('no-bt-devices', btList.length === 0);
  }
  for (let i = 1; i <= 3; i++) {
    const devItem = btList[i - 1];
    const slotEl = $(`btSlot${i}`);
    const ringEl = $(`ringBatt${i}`);
    const iconEl = $(`hudBattIcon${i}`);
    const pctEl = $(`hudBattPct${i}`);
    const labelEl = $(`hudBattLabel${i}`);
    if (!slotEl || !ringEl) continue;

    if (devItem) {
      const p = Math.max(0, Math.min(100, Number(devItem.percent) || 0));
      const fullBtName = localizedBtDisplayName(devItem);
      slotEl.classList.remove('empty-slot');
      slotEl.title = `${fullBtName}: ${p}%${devItem.charging ? ` (${t('btCharging')})` : ''}`;
      setRing(ringEl, p);
      ringEl.setAttribute('class', ringStrokeClassForBattery(p, devItem.charging));
      iconEl.textContent = btKindIcon(devItem.kind, currentLang);
      pctEl.textContent = `${p}%`;
      labelEl.textContent = shortBtName(devItem);
    } else {
      slotEl.classList.add('empty-slot');
      slotEl.title = t('hudBtEmpty');
      setRing(ringEl, 0);
      ringEl.setAttribute('class', 'ring-fg stroke-emerald');
      iconEl.textContent = '';
      pctEl.textContent = '—';
      labelEl.textContent = 'Bluetooth';
    }
  }

  // 1c. Always-Visible Disk Capacity Bar in Top HUD (with <15% warn / <8% crit colors)
  const diskPct = Math.min(100, Math.max(0, Number(disk?.percent) || 0));
  const diskFreePct = Math.max(0, 100 - diskPct);
  const diskSevClass = diskFreePct < 8 ? 'crit' : (diskFreePct < 15 ? 'warn' : '');
  if ($('hudDiskName')) {
    const rawDiskName = disk?.name || 'SSD';
    $('hudDiskName').textContent = rawDiskName.length > 10 ? t('hudDiskFallback') : rawDiskName;
  }
  if ($('hudDiskCap')) {
    $('hudDiskCap').textContent = `${t('hudFree')}: ${fmtDiskGB(disk?.free || 0, 1).replace(' GB', '')} / ${fmtDiskGB(disk?.total || 0, 0)} (${diskPct.toFixed(0)}%)`;
    $('hudDiskCap').classList.toggle('warn', diskSevClass === 'warn');
    $('hudDiskCap').classList.toggle('crit', diskSevClass === 'crit');
  }
  if ($('hudDiskBarFill')) {
    $('hudDiskBarFill').style.width = `${diskPct.toFixed(1)}%`;
    $('hudDiskBarFill').classList.toggle('warn', diskSevClass === 'warn');
    $('hudDiskBarFill').classList.toggle('crit', diskSevClass === 'crit');
  }

  // 2. Mini Strip (no duplicate Disk entry; shows VPN badge when active)
  const downParts = fmtSpeedParts(network?.rxBytesPerSec || 0);
  const upParts = fmtSpeedParts(network?.txBytesPerSec || 0);
  $('stripDown').textContent = downParts.short;
  $('stripUp').textContent = upParts.short;
  $('stripPing').textContent = network?.pingMs != null ? `${network.pingMs}ms` : '--';
  const vpnActive = Boolean(network?.vpnActive);
  if ($('stripVpnBadge')) {
    $('stripVpnBadge').hidden = !vpnActive;
    $('stripVpnBadge').title = t('vpnActiveBadge', network?.vpnInterface || '');
  }
  if ($('stripVpnSep')) $('stripVpnSep').hidden = !vpnActive;
  if ($('netVpnBadge')) {
    $('netVpnBadge').hidden = !vpnActive;
    $('netVpnBadge').textContent = t('vpnActiveBadge', network?.vpnInterface || '');
  }
  const portsList = Array.isArray(dev?.ports) ? dev.ports : [];
  if ($('stripPorts')) {
    $('stripPorts').textContent = `${portsList.length}`;
  }

  // 2b. Developer & Localhost Port Inspector Card
  const dockerInfo = dev?.docker || { running: false, memoryBytes: 0, engine: 'Docker' };
  const dockerBadge = $('dockerStateBadge');
  if (dockerBadge) {
    if (dockerInfo.running) {
      dockerBadge.textContent = `${dockerInfo.engine}: ${fmtBytes(dockerInfo.memoryBytes, 1)}`;
      dockerBadge.className = 'card-pill good';
    } else {
      const devPortCount = portsList.filter((p) => p.isDevPort).length;
      dockerBadge.textContent = devPortCount > 0 ? `Dev: ${devPortCount} ${t('dockerOn').toLowerCase()}` : `Docker: ${t('dockerOff')}`;
      dockerBadge.className = devPortCount > 0 ? 'card-pill good' : 'card-pill';
    }
  }
  if ($('portsCountLabel')) {
    $('portsCountLabel').textContent = t('portsHeaderLabel', portsList.length);
  }
  if ($('procsPortsCount')) {
    $('procsPortsCount').textContent = portsList.length;
  }
  if ($('portsTruncatedNote')) {
    const tr = Number(dev?.portsTruncated) || 0;
    $('portsTruncatedNote').hidden = tr <= 0;
    if (tr > 0) $('portsTruncatedNote').textContent = t('portsTruncatedNote', tr);
  }
  if ($('llmServersBlock') && $('llmServersList') && (fullRender || (currentFilter === 'procs' && procsSub === 'dev'))) {
    const llms = Array.isArray(dev?.llm) ? dev.llm : [];
    $('llmServersBlock').hidden = llms.length === 0;
    if (llms.length > 0) {
      $('llmServersList').innerHTML = llms
        .map(
          (l) => safeHtml`
          <div class="proc-row">
            <div class="proc-left">
              <span class="proc-icon-fallback">🤖</span>
              <span class="proc-name">${l.name}</span>
              ${l.port ? rawHtml(`<span class="port-badge dev-port">:${esc(l.port)}</span>`) : ''}
            </div>
            <div class="proc-right">
              <span class="proc-primary ram-val">${fmtBytes(l.memBytes || 0, 1)}</span>
            </div>
          </div>`
        )
        .join('');
    }
  }
  if ($('topIoList') && (fullRender || (currentFilter === 'procs' && procsSub === 'top-io'))) {
    const ioList = Array.isArray(disk?.topIoProcesses) ? disk.topIoProcesses : [];
    const totalIo = ioList.reduce((s, p) => s + (Number(p.diskIoBps) || 0), 0);
    if ($('ioTotalBadge')) $('ioTotalBadge').textContent = fmtSpeedParts(totalIo).short;
    const q = procsSearchQuery.trim().toLowerCase();
    const filteredIo = q
      ? ioList.filter((p) => String(p.name || '').toLowerCase().includes(q) || String(p.pid || '').includes(q))
      : ioList;
    if (filteredIo.length === 0) {
      $('topIoList').innerHTML = safeHtml`<div class="port-empty">${q ? t('noFilterMatches') : t('ioEmpty')}</div>`;
    } else {
      const maxIo = Math.max(1024, ...filteredIo.map((p) => Number(p.diskIoBps) || 0));
      $('topIoList').innerHTML = filteredIo
        .map((p) => {
          const barW = Math.min(100, Math.max(3, ((Number(p.diskIoBps) || 0) / maxIo) * 100));
          return safeHtml`
          <div class="proc-row">
            <div class="proc-bar-bg disk-file-bar" style="width:${barW.toFixed(1)}%"></div>
            <div class="proc-left">
              <span class="proc-rank">#${p.rank}</span>
              ${rawHtml(renderProcIcon(p.icon, p.name, p.iconKey))}
              <span class="proc-name" title="${p.name} (PID ${p.pid})">${p.name}</span>
              <span class="proc-pid">${p.pid}</span>
            </div>
            <div class="proc-right">
              <span class="proc-sub">${fmtBytes(p.memBytes, 0)}</span>
              <span class="proc-primary" style="color:#d8b4fe">${fmtSpeedParts(p.diskIoBps).short}</span>
            </div>
          </div>`;
        })
        .join('');
    }
  }
  if ($('portsList') && (fullRender || (currentFilter === 'procs' && procsSub === 'dev'))) {
    const q = procsSearchQuery.trim().toLowerCase();
    const visiblePorts = q
      ? portsList.filter(
          (pt) =>
            String(pt.name || '').toLowerCase().includes(q) ||
            String(pt.port || '').includes(q) ||
            String(pt.pid || '').includes(q)
        )
      : portsList;
    if (visiblePorts.length === 0) {
      $('portsList').innerHTML = `<div class="port-empty">${esc(q ? t('noFilterMatches') : t('portsEmpty'))}</div>`;
    } else {
      $('portsList').innerHTML = visiblePorts
        .map((pt) => {
          const badgeClass = pt.isDevPort ? 'port-badge dev-port' : 'port-badge';
          const openBtn = pt.isDevPort
            ? `<button class="port-open-btn" type="button" data-open-port="${esc(pt.port)}" title="${esc(t('openPortBrowserTitle', pt.port))}">🌐</button>`
            : '';
          return `
          <div class="proc-row">
            <div class="proc-left">
              <span class="${badgeClass}">:${esc(pt.port)}</span>
              ${renderProcIcon(pt.icon, pt.name, pt.iconKey)}
              <span class="proc-name" title="${esc(pt.name)} (PID ${esc(pt.pid)})">${esc(pt.name)}</span>
              <span class="proc-pid">${esc(pt.pid)}</span>
            </div>
            <div class="proc-right">
              <span class="proc-sub">${esc(pt.address)}</span>
              <span class="proc-sub">${esc(fmtBytes(pt.memBytes, 0))}</span>
              ${openBtn}
              <button class="proc-kill-btn${isCriticalProcess(pt.name) ? ' is-system' : ''}" type="button" data-kill-pid="${esc(pt.pid)}" data-kill-name="${esc(pt.name)}" data-kill-port="${esc(pt.port)}" data-kill-mem="${esc(pt.memBytes || 0)}" title="${esc(isCriticalProcess(pt.name) ? t('killSystemWarn', pt.name, pt.pid) : t('killPortTitle', pt.name, pt.pid, pt.port))}">✕</button>
            </div>
          </div>`;
        })
        .join('');
    }
  }

  // 3. Network Card
  $('netIpBadge').textContent = `${network?.interface || 'en0'} • ${network?.ip || '—'}`;
  $('netDownMain').innerHTML = `${esc(downParts.num)} <small>${esc(downParts.unit)}</small>`;
  $('netUpMain').innerHTML = `${esc(upParts.num)} <small>${esc(upParts.unit)}</small>`;
  $('netDownMbps').textContent = `${(network?.rxMbps || 0).toFixed(2)} Mbps • ${fmtBytes(network?.totalRxBytes || 0, 1)}`;
  $('netUpMbps').textContent = `${(network?.txMbps || 0).toFixed(2)} Mbps • ${fmtBytes(network?.totalTxBytes || 0, 1)}`;
  const jitTxt = network?.jitterMs != null && network.jitterMs > 0 ? ` (±${network.jitterMs} ms)` : '';
  $('netPingLabel').textContent = network?.pingMs != null ? `Ping: ${network.pingMs} ms${jitTxt}` : 'Ping: ...';

  if (fullRender || currentFilter === 'network') {
    if (activeNetRangeSec <= 60) {
      drawSparkline(
        $('canvasNet'),
        [
          { data: netDownHistory, stroke: '#22c55e', fill: true, fillTop: 'rgba(34, 197, 94, 0.28)' },
          { data: netUpHistory, stroke: '#38bdf8', fill: false },
        ],
        64
      );
    } else {
      refreshRangeSparkline('net');
    }
  }

  // 4. Wi-Fi Card
  const qualityLabel = (wifi?.qualityCode && t('wifiQuality_' + wifi.qualityCode)) || wifi?.label || '—';
  const qBadge = $('wifiQualityBadge');
  qBadge.textContent = `${t('wifiQuality')}: ${qualityLabel}`;
  qBadge.className = `card-pill ${wifiPct >= 70 ? 'good' : wifiPct >= 40 ? 'warn' : 'crit'}`;

  if ($('wifiSsidVal')) {
    $('wifiSsidVal').textContent = wifi?.ssid || (wifi?.rssi ? `Wi-Fi (${wifi.interface || 'en0'})` : t('wifiNone'));
  }

  const barsEl = $('wifiBars');
  if (barsEl) {
    const barNodes = barsEl.querySelectorAll('.w-bar');
    barNodes.forEach((b, idx) => {
      b.classList.toggle('on', idx < (wifi?.bars || 0));
    });
  }

  $('wifiPctVal').textContent = `${wifiPct}%`;
  $('wifiDbmVal').textContent = wifi?.rssi ? `${wifi.rssi} dBm` : '-- dBm';
  const bandInfo = [];
  if (wifi?.phyMode) bandInfo.push(wifi.phyMode);
  if (wifi?.band && wifi.band !== '—') bandInfo.push(wifi.band);
  if (wifi?.channel) bandInfo.push(`${t('wifiChannel')} ${wifi.channel}`);
  if (wifi?.widthMHz) bandInfo.push(`${wifi.widthMHz} MHz`);
  $('wifiBandLine').textContent = bandInfo.length > 0 ? bandInfo.join(' • ') : `${t('wifiInterface')} ${wifi?.interface || 'en0'}`;
  $('wifiTxRate').textContent = wifi?.txRate ? Math.round(wifi.txRate) : 0;
  $('wifiRssi').textContent = wifi?.rssi ? `${wifi.rssi} dBm` : '-- dBm';
  $('wifiNoise').textContent = wifi?.noise ? `${wifi.noise} dBm` : '-- dBm';
  $('wifiSnr').textContent = wifi?.snr ? `+${wifi.snr} dB` : '-- dB';
  if ($('netRouterVal')) $('netRouterVal').textContent = network?.router || '—';
  if ($('netDnsVal')) $('netDnsVal').textContent = network?.dns || '—';
  if ($('netSessionVal')) {
    $('netSessionVal').textContent = `${fmtBytes(network?.sessionRxBytes || 0, 0)} / ${fmtBytes(network?.sessionTxBytes || 0, 0)}`;
  }

  // 5. CPU Card & Top 10 CPU Processes
  const coreDesc =
    cpu?.pCores && cpu?.eCores
      ? `${cpu.model} (${cpu.pCores}P+${cpu.eCores}E)`
      : `${cpu?.model || 'CPU'} (${cpu?.coreCount || 0}C)`;
  $('cpuModelBadge').textContent = coreDesc;
  $('cpuTotalMain').textContent = `${(cpu?.totalPercent || 0).toFixed(1)}%`;
  $('cpuBreakdown').textContent = `User: ${(cpu?.userPercent || 0).toFixed(1)}% • Sys: ${(cpu?.sysPercent || 0).toFixed(1)}% • Idle: ${(cpu?.idlePercent || 0).toFixed(1)}%`;
  $('cpuTempBadge').textContent = temps?.cpu > 0 ? `${temps.cpu.toFixed(1)}°C` : '--°C';
  const lAvg = cpu?.loadAvg || [0, 0, 0];
  $('cpuLoadBadge').textContent = `${Number(lAvg[0] || 0).toFixed(2)} / ${Number(lAvg[1] || 0).toFixed(2)}`;

  if (fullRender || (currentFilter === 'procs' && procsSub === 'top-cpu')) {
    if (activeCpuRangeSec <= 60) {
      drawSparkline(
        $('canvasCpu'),
        [{ data: cpuHistory, stroke: '#60a5fa', fill: true, fillTop: 'rgba(96, 165, 250, 0.3)' }],
        100
      );
    } else {
      refreshRangeSparkline('cpu');
    }

    if (Array.isArray(cpu?.cores)) {
      $('coresGrid').innerHTML = cpu.cores
        .map(
          (c) => `
          <div class="core-pill">
            <div class="core-top">
              <span class="core-name type-${esc(c.type)}">${esc(c.label)}</span>
              <span class="core-pct">${esc(c.percent)}%</span>
            </div>
            <div class="core-bar-bg">
              <div class="core-bar-fg type-${esc(c.type)}" style="width: ${Math.min(100, Math.max(0, Number(c.percent) || 0))}%"></div>
            </div>
          </div>`
        )
        .join('');
    }

    if (Array.isArray(cpu?.topProcesses) && $('topCpuList')) {
      const q = procsSearchQuery.trim().toLowerCase();
      const filteredCpu = q
        ? cpu.topProcesses.filter(
            (p) => String(p.name || '').toLowerCase().includes(q) || String(p.pid || '').includes(q)
          )
        : cpu.topProcesses;
      if (filteredCpu.length === 0) {
        $('topCpuList').innerHTML = `<div class="port-empty">${esc(t('noFilterMatches'))}</div>`;
      } else {
        const maxCpu = Math.max(20, ...(filteredCpu.map((p) => Number(p.cpuPercent) || 0)));
        $('topCpuList').innerHTML = filteredCpu
          .map((p) => {
            const barW = Math.min(100, Math.max(2, ((Number(p.cpuPercent) || 0) / maxCpu) * 100));
            return `
            <div class="proc-row">
              <div class="proc-bar-bg cpu-bar" style="width: ${barW.toFixed(1)}%"></div>
              <div class="proc-left">
                <span class="proc-rank">#${esc(p.rank)}</span>
                ${renderProcIcon(p.icon, p.name, p.iconKey)}
                <span class="proc-name" title="${esc(p.name)} (PID ${esc(p.pid)})">${esc(p.name)}</span>
                <span class="proc-pid">${esc(p.pid)}</span>
              </div>
              <div class="proc-right">
                ${Number(p.diskIoBps) >= 1024 * 1024 ? `<span class="proc-io-tag">${esc(fmtSpeedParts(p.diskIoBps).short)} I/O</span>` : ''}
                <span class="proc-sub">${esc(fmtBytes(p.memBytes, 0))}</span>
                <span class="proc-primary cpu-val">${esc(Number(p.cpuPercent || 0).toFixed(1))}%</span>
                <button class="proc-kill-btn${isCriticalProcess(p.name) ? ' is-system' : ''}" type="button" data-kill-pid="${esc(p.pid)}" data-kill-name="${esc(p.name)}" data-kill-mem="${esc(p.memBytes || 0)}" title="${esc(isCriticalProcess(p.name) ? t('killSystemWarn', p.name, p.pid) : t('killProcTitle', p.name, p.pid))}">✕</button>
              </div>
            </div>`;
          })
          .join('');
      }
    }
  }

  // 6. Memory (RAM) Card & Top 10 RAM Processes
  const pLevel = memory?.pressureLevel || 1;
  const pBadge = $('ramPressureBadge');
  if (pLevel >= 4) {
    pBadge.textContent = t('ramPressureCrit');
    pBadge.className = 'card-pill crit';
  } else if (pLevel >= 2) {
    pBadge.textContent = t('ramPressureMed');
    pBadge.className = 'card-pill warn';
  } else {
    pBadge.textContent = t('ramPressureNorm');
    pBadge.className = 'card-pill good';
  }

  const totalMem = memory?.total || 1;
  $('ramMainVal').innerHTML = `${esc(fmtGB(memory?.used || 0, 2).replace(' GB', ''))} <small>/ ${esc(fmtGB(totalMem, 1))}</small>`;
  $('ramFreeSub').textContent = `${t('ramFree')}: ${fmtGB(memory?.free || 0, 2)} • ${t('ramCache')}: ${fmtGB(memory?.cached || 0, 2)}`;
  $('ramPctBadge').textContent = `${(memory?.percent || 0).toFixed(1)}%`;
  $('ramSwapBadge').textContent = `${fmtGB(memory?.swapUsed || 0, 1)} / ${fmtGB(memory?.swapTotal || 0, 1)}`;

  const appW = Math.min(100, ((memory?.app || 0) / totalMem) * 100);
  const wiredW = Math.min(100 - appW, ((memory?.wired || 0) / totalMem) * 100);
  const compW = Math.min(100 - appW - wiredW, ((memory?.compressed || 0) / totalMem) * 100);
  $('segApp').style.width = `${appW.toFixed(1)}%`;
  $('segWired').style.width = `${wiredW.toFixed(1)}%`;
  $('segComp').style.width = `${compW.toFixed(1)}%`;

  $('ramAppVal').textContent = fmtGB(memory?.app || 0, 1);
  $('ramWiredVal').textContent = fmtGB(memory?.wired || 0, 1);
  $('ramCompVal').textContent = fmtGB(memory?.compressed || 0, 1);

  if (Array.isArray(memory?.topProcesses) && $('topRamList') && (fullRender || (currentFilter === 'procs' && procsSub === 'top-ram'))) {
    const q = procsSearchQuery.trim().toLowerCase();
    const filteredRam = q
      ? memory.topProcesses.filter(
          (p) => String(p.name || '').toLowerCase().includes(q) || String(p.pid || '').includes(q)
        )
      : memory.topProcesses;
    if (filteredRam.length === 0) {
      $('topRamList').innerHTML = `<div class="port-empty">${esc(t('noFilterMatches'))}</div>`;
    } else {
      const maxMem = Math.max(1, ...(filteredRam.map((p) => Number(p.memBytes) || 0)));
      $('topRamList').innerHTML = filteredRam
        .map((p) => {
          const barW = Math.min(100, Math.max(3, ((Number(p.memBytes) || 0) / maxMem) * 100));
          return `
          <div class="proc-row">
            <div class="proc-bar-bg ram-bar" style="width: ${barW.toFixed(1)}%"></div>
            <div class="proc-left">
              <span class="proc-rank">#${esc(p.rank)}</span>
              ${renderProcIcon(p.icon, p.name, p.iconKey)}
              <span class="proc-name" title="${esc(p.name)} (PID ${esc(p.pid)})">${esc(p.name)}</span>
              <span class="proc-pid">${esc(p.pid)}</span>
            </div>
            <div class="proc-right">
              <span class="proc-sub">${esc(Number(p.memPercent || 0).toFixed(1))}%</span>
              <span class="proc-primary ram-val">${esc(fmtBytes(p.memBytes, 1))}</span>
              <button class="proc-kill-btn${isCriticalProcess(p.name) ? ' is-system' : ''}" type="button" data-kill-pid="${esc(p.pid)}" data-kill-name="${esc(p.name)}" data-kill-mem="${esc(p.memBytes || 0)}" title="${esc(isCriticalProcess(p.name) ? t('killSystemWarn', p.name, p.pid) : t('killProcTitle', p.name, p.pid))}">✕</button>
            </div>
          </div>`;
        })
        .join('');
    }
  }

  // 7. GPU & Temperatures Card
  const tState = temps?.thermalState || 0;
  const maxDieNow = Math.max(temps?.maxDie || 0, temps?.cpu || 0, temps?.gpu || 0, temps?.soc || 0);
  const effectiveThermal = Math.max(tState, maxDieNow >= 85 ? 2 : maxDieNow >= 72 ? 1 : 0);
  const tBadge = $('thermalStateBadge');
  if (effectiveThermal === 0) {
    tBadge.textContent = t('thermalOk');
    tBadge.className = 'card-pill good';
  } else if (effectiveThermal === 1) {
    tBadge.textContent = t('thermalWarm');
    tBadge.className = 'card-pill warn';
  } else {
    tBadge.textContent = t('thermalHot');
    tBadge.className = 'card-pill crit';
  }

  $('gpuMainVal').innerHTML = `${esc(gpuPct)}% <small>${esc(gpu?.model || 'GPU')}</small>`;
  $('gpuSubLine').textContent = `Renderer: ${gpu?.rendererUtilization || 0}% • Tiler: ${gpu?.tilerUtilization || 0}%`;
  $('gpuVramUsed').textContent = fmtBytes(gpu?.vramUsed || 0, 0);
  $('gpuVramAlloc').textContent = fmtGB(gpu?.vramAlloc || 0, 2);
  $('gpuBarFill').style.width = `${gpuPct}%`;

  applyTempEl($('tempCpu'), temps?.cpu);
  if (temps?.pCore > 0 || temps?.eCore > 0) {
    const elPE = $('tempPE');
    elPE.textContent = `${temps.pCore.toFixed(0)}° / ${temps.eCore.toFixed(0)}°C`;
    elPE.className = `t-val ${tempClass(Math.max(temps.pCore, temps.eCore))}`;
  }
  applyTempEl($('tempGpu'), temps?.gpu);
  applyTempEl($('tempSoc'), temps?.maxDie || temps?.soc);
  const dailyPeak = updateDailyPeakTemp(temps?.maxDie || temps?.soc || temps?.cpu || 0);
  if ($('tempSocPeak')) {
    if (dailyPeak && dailyPeak.value > 0) {
      $('tempSocPeak').textContent = `${t('tempPeakPrefix')}: ${dailyPeak.value.toFixed(1)}° (${dailyPeak.time})`;
      $('tempSocPeak').hidden = false;
    } else {
      $('tempSocPeak').hidden = true;
    }
  }
  applyTempEl($('tempSsd'), temps?.ssd);
  applyTempEl($('tempBatt'), temps?.battery);

  // 7b. Top Energy Draw processes (top 3 active CPU processes) inside Battery card
  if ($('powerDrainList') && (fullRender || currentFilter === 'sensors')) {
    const topDrain = Array.isArray(cpu?.topProcesses)
      ? cpu.topProcesses.filter((p) => (Number(p.cpuPercent) || 0) >= 1).slice(0, 3)
      : [];
    if (topDrain.length === 0) {
      $('powerDrainList').innerHTML = `<div class="port-empty">—</div>`;
    } else {
      const maxDrain = Math.max(15, ...topDrain.map((p) => Number(p.cpuPercent) || 0));
      $('powerDrainList').innerHTML = topDrain
        .map((p) => {
          const barW = Math.min(100, Math.max(4, ((Number(p.cpuPercent) || 0) / maxDrain) * 100));
          return `
          <div class="proc-row">
            <div class="proc-bar-bg cpu-bar" style="width: ${barW.toFixed(1)}%"></div>
            <div class="proc-left">
              ${renderProcIcon(p.icon, p.name, p.iconKey)}
              <span class="proc-name" title="${esc(p.name)} (PID ${esc(p.pid)})">${esc(p.name)}</span>
            </div>
            <div class="proc-right">
              <span class="proc-primary cpu-val">${esc(Number(p.cpuPercent || 0).toFixed(1))}%</span>
            </div>
          </div>`;
        })
        .join('');
    }
  }

  // 8. Battery & Power Card
  const bPct = battery?.percent ?? 100;
  const bBadge = $('battStateBadge');
  if (battery?.charging) {
    bBadge.textContent = t('battCharging', battery.adapterWatts || 65);
    bBadge.className = 'card-pill good';
  } else if (battery?.plugged) {
    bBadge.textContent = t('battAdapter');
    bBadge.className = 'card-pill good';
  } else {
    bBadge.textContent = t('battOnBattery');
    bBadge.className = bPct <= 20 ? 'card-pill crit' : 'card-pill warn';
  }

  $('battPctMain').textContent = `${bPct}%`;
  if (battery?.minutesRemaining != null && battery.minutesRemaining > 0 && battery.minutesRemaining < 1500) {
    const h = Math.floor(battery.minutesRemaining / 60);
    const m = battery.minutesRemaining % 60;
    const suffix = battery.charging ? t('battToFull') : t('battRemaining');
    $('battTimeSub').textContent = `${h > 0 ? h + 'h ' : ''}${m}m ${suffix}`;
  } else {
    $('battTimeSub').textContent = battery?.charging
      ? t('battChargingCell')
      : battery?.plugged
      ? t('battMainsPower')
      : t('battDischarging');
  }

  $('battHealthVal').textContent = `${battery?.healthPercent || 100}% (${battery?.nominalCapacity || 0} mAh)`;
  $('battCyclesVal').textContent = `${battery?.cycleCount || 0} ${t('battCycles').toLowerCase()}`;
  $('battBarFill').style.width = `${Math.min(100, Math.max(0, bPct))}%`;

  $('battSysWatts').textContent = battery?.systemLoadWatts > 0 ? `${battery.systemLoadWatts.toFixed(1)} W` : '-- W';
  $('battInWatts').textContent = battery?.powerInWatts > 0 ? `${battery.powerInWatts.toFixed(1)} W` : '0.0 W';
  $('battVoltAmp').textContent =
    battery?.voltageV > 0 ? `${battery.voltageV.toFixed(1)}V / ${battery.amperageA.toFixed(1)}A` : '--V / --A';

  if ($('btDevicesCountLabel')) {
    $('btDevicesCountLabel').textContent = t('battBtHeader', btList.length);
  }
  if ($('btDevicesList') && (fullRender || currentFilter === 'sensors')) {
    if (btList.length === 0) {
      $('btDevicesList').innerHTML = `<div class="port-empty">${esc(t('battBtEmpty'))}</div>`;
    } else {
      $('btDevicesList').innerHTML = btList
        .map((d) => {
          const pct = Math.max(0, Math.min(100, Number(d.percent) || 0));
          const valColor = pct <= 15 ? '#fda4af' : pct <= 25 ? '#fcd34d' : '#6ee7b7';
          const fullBtName = localizedBtDisplayName(d);
          return `
          <div class="proc-row">
            <div class="proc-bar-bg ram-bar" style="width: ${pct}%"></div>
            <div class="proc-left">
              <span class="proc-icon-fallback">${btKindIcon(d.kind, currentLang)}</span>
              <span class="proc-name" title="${esc(fullBtName)}">${esc(fullBtName)}</span>
            </div>
            <div class="proc-right">
              <span class="proc-sub">${d.charging ? t('btCharging') : d.hfpShared ? t('btHeadset') : t('btConnected')}</span>
              <span class="proc-primary" style="color: ${valColor}">${pct}%</span>
            </div>
          </div>`;
        })
        .join('');
    }
  }

  // 9. Disk SSD/HDD & System Junk Cleaner Card
  $('diskName').textContent = disk?.name || 'Macintosh HD';
  $('diskPctBadge').textContent = `${(disk?.percent || 0).toFixed(1)}% ${t('diskOccupied')}`;
  $('diskPctBadge').className = `card-pill ${diskSevClass || ''}`.trim();
  $('diskFreeMain').innerHTML = `${esc(fmtDiskGB(disk?.free || 0, 1).replace(' GB', ''))} <small>${t('diskFreeSuffix')}</small>`;
  $('diskFreeMain').classList.toggle('warn', diskSevClass === 'warn');
  $('diskFreeMain').classList.toggle('crit', diskSevClass === 'crit');
  const purgeableBytes = Number(disk?.purgeable) || 0;
  const purgeableTxt = purgeableBytes > 100 * 1000 * 1000 ? ` • ${t('diskPurgeableBuf')}: ${fmtDiskGB(purgeableBytes, 1)}` : '';
  $('diskSubLine').textContent = `${t('diskOccupiedLabel')}: ${fmtDiskGB(disk?.used || 0, 1)} ${t('hudFrom')} ${fmtDiskGB(disk?.total || 0, 1)}${purgeableTxt}`;
  $('diskTempVal').textContent = temps?.ssd > 0 ? `${temps.ssd.toFixed(1)}°C` : '--°C';
  $('sysUptimeVal').textContent = fmtUptime(cpu?.uptime || 0);
  const usedBarPct = Math.min(100, Math.max(0, disk?.percent || 0));
  const purgeBarPct = disk?.total > 0 ? Math.min(100 - usedBarPct, (purgeableBytes / disk.total) * 100) : 0;
  $('diskBarFill').style.width = `${usedBarPct.toFixed(1)}%`;
  if ($('diskPurgeableFill')) {
    $('diskPurgeableFill').style.width = `${purgeBarPct.toFixed(1)}%`;
  }

  if ($('volumesList') && (fullRender || currentFilter === 'disk')) {
    const vols = Array.isArray(disk?.volumes) ? disk.volumes : [];
    $('volumesList').innerHTML = vols
      .map((v) => {
        const vPct = v.total > 0 ? Math.min(100, Math.round((v.used / v.total) * 100)) : 0;
        const icon = v.isInternal ? '💾' : '📀';
        const kindLabel = v.isInternal ? t('diskSysVolume') : t('diskExtVolume', v.mountPoint);
        return `
        <div class="proc-row">
          <div class="proc-bar-bg cpu-bar" style="width: ${vPct}%"></div>
          <div class="proc-left">
            <span class="proc-icon-fallback">${icon}</span>
            <div class="junk-text-wrap">
              <span class="proc-name">${esc(v.name)}</span>
              <span class="junk-sub">${esc(kindLabel)} • ${t('diskOccupiedLabel')}: ${fmtDiskGB(v.used, 1)} / ${fmtDiskGB(v.total, 1)} (${vPct}%)</span>
            </div>
          </div>
          <div class="proc-right">
            <span class="proc-primary" style="color: #d8b4fe">${fmtDiskGB(v.free, 1)} ${t('diskFreeVolume')}</span>
          </div>
        </div>`;
      })
      .join('');
  }

  // 10. Home Glance & System Status Overview
  if ($('homeMacModel')) {
    const rawModel = snap.cpu?.model || 'Apple Silicon';
    $('homeMacModel').textContent = rawModel.replace(/^Apple\s+/, '');
  }
  if ($('homeUptime')) {
    $('homeUptime').textContent = fmtUptime(snap.cpu?.uptime || 0);
  }
  if ($('homeWifiSsid')) {
    const ssid = snap.wifi?.ssid;
    if (ssid) {
      $('homeWifiSsid').textContent = ssid.length <= 14 ? ssid : ssid.slice(0, 13) + '…';
    } else if (snap.wifi?.rssi) {
      $('homeWifiSsid').textContent = `${snap.network?.interface || 'en0'} (Wi-Fi)`;
    } else if (snap.network?.interface) {
      $('homeWifiSsid').textContent = `${snap.network.interface} (LAN)`;
    } else {
      $('homeWifiSsid').textContent = t('wifiNone');
    }
  }

  const maxTemp = (temps && (temps.maxDie || temps.cpu || temps.soc)) || 0;
  if ($('homeChipTemp')) {
    applyTempEl($('homeChipTemp'), maxTemp);
  }
  if ($('homeChipTempSub')) {
    if (maxTemp >= 80) $('homeChipTempSub').textContent = t('chipThermalHot');
    else if (maxTemp >= 62) $('homeChipTempSub').textContent = t('chipThermalWarm');
    else if (maxTemp > 0) $('homeChipTempSub').textContent = t('chipThermalOk');
    else $('homeChipTempSub').textContent = t('chipThermalOk');
  }

  if ($('homeChipBatt')) {
    const h = snap.battery?.healthPercent ?? 100;
    const battChipEl = $('homeChipBatt');
    battChipEl.textContent = snap.battery ? `${h}%` : '--%';
    battChipEl.classList.toggle('crit', h < 70);
    battChipEl.classList.toggle('warn', h >= 70 && h < 80);
  }
  if ($('homeChipBattSub')) {
    if (snap.battery?.charging) {
      $('homeChipBattSub').textContent = t('chipBattCharging');
    } else {
      const cyc = snap.battery?.cycleCount ?? 0;
      $('homeChipBattSub').textContent = t('chipBattCycles', cyc);
    }
  }

  if ($('homeChipPing')) {
    $('homeChipPing').textContent = snap.network?.pingMs != null ? `${snap.network.pingMs} ms` : '-- ms';
  }
  if ($('homeChipNetSub')) {
    const jit = snap.network?.jitterMs;
    const txRate = snap.wifi?.txRate ? Math.round(snap.wifi.txRate) : 0;
    $('homeChipNetSub').textContent = jit != null && jit > 0 ? `±${jit} ms${txRate ? ` · ${txRate}M` : ''}` : (txRate ? `Tx ${txRate} Mbps` : '—');
  }

  if ($('homeLoadAvg')) {
    const loads = snap.cpu?.loadAvg || [];
    const cores = Math.max(1, Number(snap.cpu?.coreCount) || 8);
    const loadEl = $('homeLoadAvg');
    if (loads.length >= 2) {
      loadEl.textContent = `${loads[0].toFixed(1)} / ${loads[1].toFixed(1)}`;
      loadEl.classList.toggle('crit', loads[0] >= cores * 1.5);
      loadEl.classList.toggle('warn', loads[0] >= cores && loads[0] < cores * 1.5);
    } else {
      loadEl.textContent = `${(snap.cpu?.totalPercent || 0).toFixed(1)}%`;
      loadEl.classList.remove('warn', 'crit');
    }
  }
  if ($('homeSwapVal')) {
    const swapU = snap.memory?.swapUsed || 0;
    const swapEl = $('homeSwapVal');
    swapEl.textContent = swapU > 0 ? fmtBytes(swapU, 0) : '0 MB';
    swapEl.classList.toggle('crit', swapU >= 4 * 1024 ** 3);
    swapEl.classList.toggle('warn', swapU >= 2 * 1024 ** 3 && swapU < 4 * 1024 ** 3);
  }
  const sbList = Array.isArray(snap.sleepBlockers) ? snap.sleepBlockers : [];
  if ($('sleepBlockerBadge')) {
    $('sleepBlockerBadge').hidden = sbList.length === 0;
    $('sleepBlockerBadge').textContent = String(sbList.length);
  }
  if ($('sleepBlockersBlock') && $('sleepBlockersList') && (fullRender || currentFilter === 'sensors')) {
    $('sleepBlockersBlock').hidden = sbList.length === 0;
    if (sbList.length > 0) {
      $('sleepBlockersList').innerHTML = sbList
        .map(
          (b) => safeHtml`
          <div class="proc-row">
            <div class="proc-left">
              <span class="proc-icon-fallback">🌙</span>
              <span class="proc-name">${b.name || 'proc'}</span>
              <span class="sleep-blocker-reason" title="${b.reason || ''}">${b.reason || ''}</span>
            </div>
            <div class="proc-right">
              <span class="proc-sub">${b.duration || ''}</span>
            </div>
          </div>`
        )
        .join('');
    }
  }
  // Contextual Smart Insight on Home (shown only when an actionable signal exists)
  const insightBtn = $('homeInsightBar');
  if (insightBtn && (fullRender || currentFilter === 'dashboard')) {
    const llmsNow = Array.isArray(dev?.llm) ? dev.llm : [];
    const junkTotal = Number(latestJunkData?.totalBytes) || 0;
    const battHealth = snap.battery?.healthPercent ?? 100;
    let insight = null;
    if (diskFreePct < 15) {
      insight = { level: diskFreePct < 8 ? 'crit' : 'warn', text: t('insightDiskLow', Math.round(diskFreePct)), tab: 'disk' };
    } else if (battHealth < 80) {
      insight = { level: battHealth < 70 ? 'crit' : 'warn', text: t('insightBatteryHealth', battHealth), tab: 'power' };
    } else if (llmsNow.length > 0) {
      insight = { level: 'info', text: t('insightLlmRunning', llmsNow[0].name, fmtBytes(llmsNow[0].memBytes || 0, 1)), tab: 'dev' };
    } else if (junkTotal >= 500 * 1000 * 1000) {
      insight = { level: 'info', text: t('insightJunkReady', fmtDiskBytes(junkTotal, 1)), tab: 'cleaner' };
    } else if (sbList.length > 0) {
      insight = { level: 'info', text: t('insightSleepBlocker', sbList.length, sbList[0].name || 'app'), tab: 'power' };
    }
    if (insight) {
      insightBtn.hidden = false;
      insightBtn.className = `home-insight-bar level-${insight.level}`;
      insightBtn.textContent = insight.text;
      insightBtn.dataset.insightTab = insight.tab;
    } else {
      insightBtn.hidden = true;
    }
  }
  if (snap.updateAvailable?.version && $('updateStatusText')) {
    $('updateStatusText').textContent = t('updateAvailable', snap.updateAvailable.version);
    $('updateStatusText').dataset.releaseUrl = snap.updateAvailable.url || '';
  }
  if ($('homeDockerVal')) {
    const dkRunning = Boolean(snap.dev?.docker?.running);
    $('homeDockerVal').textContent = dkRunning ? t('dockerOn') : t('dockerOff');
    const dkDot = $('homeDockerDot');
    if (dkDot) {
      dkDot.className = dkRunning ? 'sys-dot dot-green' : 'sys-dot';
    }
  }
  if ($('homeTopProcsList') && (fullRender || currentFilter === 'dashboard')) {
    const topHomeCpu = Array.isArray(cpu?.topProcesses) ? cpu.topProcesses.slice(0, 3) : [];
    if (topHomeCpu.length === 0) {
      $('homeTopProcsList').innerHTML = `<div class="port-empty">—</div>`;
    } else {
      const maxHC = Math.max(15, ...topHomeCpu.map((p) => Number(p.cpuPercent) || 0));
      $('homeTopProcsList').innerHTML = topHomeCpu
        .map((p) => {
          const barW = Math.min(100, Math.max(4, ((Number(p.cpuPercent) || 0) / maxHC) * 100));
          return `
          <div class="proc-row">
            <div class="proc-bar-bg cpu-bar" style="width: ${barW.toFixed(1)}%"></div>
            <div class="proc-left">
              ${renderProcIcon(p.icon, p.name, p.iconKey)}
              <span class="proc-name" title="${esc(p.name)} (PID ${esc(p.pid)})">${esc(p.name)}</span>
            </div>
            <div class="proc-right">
              <span class="proc-sub">${esc(fmtBytes(p.memBytes, 0))}</span>
              <span class="proc-primary cpu-val">${esc(Number(p.cpuPercent || 0).toFixed(1))}%</span>
            </div>
          </div>`;
        })
        .join('');
    }
  }
  if (typeof snap.autostart === 'boolean') {
    updateAutostartUI(snap.autostart, snap.autostartRequiresApproval);
  }

  if (snap.junk && (fullRender || snap.junk !== latestJunkData)) {
    renderJunkCleaner(snap.junk);
  }
  if (snap.diskUsage && !isScanningDiskUsageUI && (fullRender || snap.diskUsage !== latestDiskUsageData)) {
    renderDiskUsage(snap.diskUsage);
  }
  hasCompletedFirstRender = true;
}

async function triggerDiskUsageScan(targetPath = '') {
  const seq = ++diskScanUiSeq;
  isScanningDiskUsageUI = true;
  activeDiskScopePath = targetPath;

  document.querySelectorAll('[data-disk-scope]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diskScope === targetPath);
  });

  const badge = $('diskUsagePathBadge');
  if (badge) badge.textContent = t('diskScanning');
  const refreshBtn = $('btnScanDiskUsage');
  if (refreshBtn) refreshBtn.disabled = true;

  try {
    const res = await tiny.api.call('scanDiskUsage', { path: targetPath });
    if (seq !== diskScanUiSeq) return;
    if (res) {
      renderDiskUsage(res);
    }
  } catch (_) {
    if (seq === diskScanUiSeq && badge) badge.textContent = t('diskScanError');
  } finally {
    if (seq === diskScanUiSeq) {
      if (refreshBtn) refreshBtn.disabled = false;
      isScanningDiskUsageUI = false;
    }
  }
}

if ($('diskUsageBlock')) {
  $('diskUsageBlock').addEventListener('click', async (ev) => {
    const revealBtn = ev.target.closest('[data-reveal-path]');
    if (revealBtn) {
      ev.stopPropagation();
      const p = revealBtn.dataset.revealPath;
      if (p) {
        try {
          await tiny.api.call('revealInFinder', { path: p });
        } catch (_) {}
      }
      return;
    }

    const parentBtn = ev.target.closest('#btnDiskParent');
    if (parentBtn && parentBtn.dataset.parentPath) {
      await triggerDiskUsageScan(parentBtn.dataset.parentPath);
      return;
    }

    const scopeBtn = ev.target.closest('[data-disk-scope]');
    if (scopeBtn) {
      await triggerDiskUsageScan(scopeBtn.dataset.diskScope || '');
      return;
    }

    const refreshBtn = ev.target.closest('#btnScanDiskUsage');
    if (refreshBtn) {
      await triggerDiskUsageScan(activeDiskScopePath);
      return;
    }

    const dirRow = ev.target.closest('[data-drill-dir]');
    if (dirRow && dirRow.dataset.drillDir) {
      await triggerDiskUsageScan(dirRow.dataset.drillDir);
    }
  });
}

// Toggle Caffeinate ('Nie usypiaj Maca')
if ($('btnCaffeinate')) {
  $('btnCaffeinate').addEventListener('click', async () => {
    try {
      const res = await tiny.api.call('toggleCaffeinate');
      if (res && typeof res.caffeinateActive === 'boolean') {
        applyCaffeinateUI(res.caffeinateActive);
      }
    } catch (_) {}
  });
}

// System Junk Cleaner (CCleaner / Mac Sai style): Scan, Preview & Clean handlers
if ($('junkCategoriesList')) {
  $('junkCategoriesList').addEventListener('click', (ev) => {
    const revealBtn = ev.target.closest('[data-reveal-path]');
    if (revealBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      tiny.api.call('revealInFinder', { path: revealBtn.dataset.revealPath }).catch(() => {});
      return;
    }
    const expandBtn = ev.target.closest('[data-expand-junk]');
    if (!expandBtn) return;
    ev.preventDefault();
    ev.stopPropagation();
    const catId = expandBtn.dataset.expandJunk;
    if (expandedJunkCats.has(catId)) expandedJunkCats.delete(catId);
    else expandedJunkCats.add(catId);
    if (latestJunkData) renderJunkCleaner(latestJunkData);
  });
  $('junkCategoriesList').addEventListener('change', (ev) => {
    const chk = ev.target.closest('[data-junk-check]');
    if (!chk) return;
    const catId = chk.dataset.junkCheck;
    if (chk.checked) selectedJunkCats.add(catId);
    else selectedJunkCats.delete(catId);
    if (pendingCleanConfirm) {
      pendingCleanConfirm = false;
      if (cleanConfirmTimer) clearTimeout(cleanConfirmTimer);
      const btn = $('btnCleanJunk');
      if (btn) {
        btn.style.borderColor = '';
        btn.style.boxShadow = '';
      }
    }
    if (latestJunkData) renderJunkCleaner(latestJunkData);
  });
}

if ($('btnScanJunk')) {
  $('btnScanJunk').addEventListener('click', async () => {
    if (isCleaningOrScanning) return;
    isCleaningOrScanning = true;
    const btn = $('btnScanJunk');
    const status = $('cleanerStatusText');
    const track = $('cleanerProgTrack');
    const fill = $('cleanerProgFill');
    btn.disabled = true;
    if (status) status.textContent = t('cleanerScanningProgress');
    if (track) track.hidden = false;
    if (fill) fill.style.width = '45%';
    try {
      const scan = await tiny.api.call('scanSystemJunk');
      if (scan) {
        renderJunkCleaner(scan);
        if (status) {
          status.textContent = t('cleanerScanFinished', fmtDiskBytes(scan.totalBytes || 0, 1));
        }
      }
    } catch (_) {
      if (status) status.textContent = t('cleanerScanError');
    } finally {
      if (fill) fill.style.width = '100%';
      setTimeout(() => {
        if (track) track.hidden = true;
      }, 600);
      btn.disabled = false;
      isCleaningOrScanning = false;
    }
  });
}

if ($('btnCleanJunk')) {
  $('btnCleanJunk').addEventListener('click', async () => {
    if (isCleaningOrScanning) return;
    const categories = Array.from(selectedJunkCats);
    if (categories.length === 0) {
      if ($('cleanerStatusText')) {
        $('cleanerStatusText').textContent = t('cleanerSelectWarning');
      }
      return;
    }

    const hasSensitive = categories.includes('trash') || categories.includes('temp');
    if (hasSensitive && !pendingCleanConfirm) {
      pendingCleanConfirm = true;
      const btn = $('btnCleanJunk');
      const status = $('cleanerStatusText');
      btn.textContent = t('cleanerConfirmBtn');
      btn.style.borderColor = '#f59e0b';
      btn.style.boxShadow = '0 0 12px rgba(245, 158, 11, 0.4)';
      if (status) {
        status.textContent =
          categories.includes('trash') && categories.includes('temp')
            ? t('cleanerConfirmBoth')
            : categories.includes('trash')
            ? t('cleanerConfirmTrash')
            : t('cleanerConfirmTemp');
      }
      if (cleanConfirmTimer) clearTimeout(cleanConfirmTimer);
      cleanConfirmTimer = setTimeout(() => {
        pendingCleanConfirm = false;
        btn.style.borderColor = '';
        btn.style.boxShadow = '';
        if (latestJunkData) renderJunkCleaner(latestJunkData);
      }, 5000);
      return;
    }

    pendingCleanConfirm = false;
    if (cleanConfirmTimer) clearTimeout(cleanConfirmTimer);
    const btn = $('btnCleanJunk');
    if (btn) {
      btn.style.borderColor = '';
      btn.style.boxShadow = '';
      btn.disabled = true;
      btn.textContent = t('cleanerCleaning');
    }
    isCleaningOrScanning = true;
    const status = $('cleanerStatusText');
    const track = $('cleanerProgTrack');
    const fill = $('cleanerProgFill');
    if (status) status.textContent = t('cleanerCleaningProgress');
    if (track) track.hidden = false;
    if (fill) fill.style.width = '60%';
    try {
      const res = await tiny.api.call('cleanSystemJunk', { categories, skipRunning: skipRunningClean });
      if (!res?.ok) {
        throw new Error(res?.error || 'CLEAN_FAILED');
      }
      if (res?.scan) {
        renderJunkCleaner(res.scan);
      }
      if (status) {
        const freed = Number(res?.freedBytes) || 0;
        const items = Number(res?.removedItems) || 0;
        const skipped = Number(res?.skippedRunning) || 0;
        const baseMsg = freed > 0
          ? t('cleanerSuccess', fmtDiskBytes(freed, 1), items)
          : t('cleanerSuccessNoBytes', items);
        status.textContent = baseMsg + t('cleanerSkippedNote', skipped);
      }
    } catch (_) {
      if (status) status.textContent = t('cleanerError');
    } finally {
      if (fill) fill.style.width = '100%';
      setTimeout(() => {
        if (track) track.hidden = true;
      }, 800);
      btn.disabled = false;
      isCleaningOrScanning = false;
      if (latestJunkData) renderJunkCleaner(latestJunkData);
    }
  });
}

// Quick RAM & DNS Cache Cleaner
if ($('btnCleanRam')) {
  $('btnCleanRam').addEventListener('click', async () => {
    const btn = $('btnCleanRam');
    const status = $('ramCleanStatus');
    btn.disabled = true;
    btn.textContent = t('ramCleanRunning');
    if (status) status.textContent = t('ramCleanRunning');
    try {
      const res = await tiny.api.call('cleanRamAndDns');
      if (status && res?.ok) {
        status.textContent = t('ramCleanDone', fmtGB(res.freeBytes || 0, 2));
      }
    } catch (_) {
      if (status) status.textContent = t('ramCleanError');
    } finally {
      btn.disabled = false;
      btn.textContent = t('ramCleanBtn');
    }
  });
}

// Toggle Always on Top ('Przypnij' vs Desktop Widget)
$('btnPin')?.addEventListener('click', async () => {
  const res = await tiny.api.call('toggleWidgetLayer');
  const isAlwaysOnTop = !res.desktopWidgetMode;
  try {
    await tiny.win.setAlwaysOnTop(isAlwaysOnTop);
  } catch (_) {}
  applyWindowModeUI(res.desktopWidgetMode, undefined);
});

// Toggle Compact (348x268) vs Expanded (348x660)
$('btnCompact')?.addEventListener('click', async () => {
  const res = await tiny.api.call('toggleCompactMode');
  applyWindowModeUI(undefined, res.compactMode);
});

// Clicking any gauge ring or status strip item switches directly to its detailed section
document.querySelectorAll('[data-jump]').forEach((el) => {
  el.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const targetTab = el.dataset.jump;
    if (targetTab) {
      setActiveTab(targetTab);
    }
  });
});

if ($('btnToggleLang')) {
  $('btnToggleLang').addEventListener('click', (ev) => {
    ev.stopPropagation();
    setLanguage(currentLang === 'pl' ? 'en' : 'pl');
  });
}

// Main Tab Bar listener (Variant A)
if ($('mainTabBar')) {
  $('mainTabBar').addEventListener('click', (ev) => {
    const tabBtn = ev.target.closest('[data-tab]');
    if (!tabBtn) return;
    setActiveTab(tabBtn.dataset.tab);
  });
}

// Processes sub-navigation listener (CPU / RAM / Ports)
if ($('procsSubnav')) {
  $('procsSubnav').addEventListener('click', (ev) => {
    const subBtn = ev.target.closest('[data-procs-sub]');
    if (!subBtn) return;
    setProcsSub(subBtn.dataset.procsSub);
  });
}

if ($('procsFilterInput')) {
  $('procsFilterInput').addEventListener('input', (ev) => {
    procsSearchQuery = ev.target.value || '';
    if (latestTelemetrySnap) {
      renderTelemetry(latestTelemetrySnap, true);
    }
  });
}

// Home Quick Clean RAM & DNS button
if ($('btnHomeCleanRam')) {
  $('btnHomeCleanRam').addEventListener('click', async () => {
    const btn = $('btnHomeCleanRam');
    const label = $('homeCleanRamLabel');
    btn.disabled = true;
    if (label) label.textContent = t('ramCleanRunning');
    try {
      const res = await tiny.api.call('cleanRamAndDns');
      if (label) {
        label.textContent = res?.ok ? t('ramCleanDone', fmtGB(res.freeBytes || 0, 2)) : t('homeCleanRamBtn');
      }
    } catch (_) {
      if (label) label.textContent = t('ramCleanError');
    } finally {
      setTimeout(() => {
        btn.disabled = false;
        if (label) label.textContent = t('homeCleanRamBtn');
      }, 2000);
    }
  });
}

// Quick RAM & DNS cleaner button inside Smart Cleaner card
if ($('btnCleanRamAlt')) {
  $('btnCleanRamAlt').addEventListener('click', async () => {
    const btn = $('btnCleanRamAlt');
    const status = $('cleanerDnsStatus');
    btn.disabled = true;
    btn.textContent = t('ramCleanRunning');
    if (status) status.textContent = t('ramCleanRunning');
    try {
      const res = await tiny.api.call('cleanRamAndDns');
      if (status && res?.ok) {
        status.textContent = t('ramCleanDone', fmtGB(res.freeBytes || 0, 2));
      }
    } catch (_) {
      if (status) status.textContent = t('ramCleanError');
    } finally {
      btn.disabled = false;
      btn.textContent = t('ramCleanBtn');
    }
  });
}

// One-Click Kill Process / Port & Quick Open Handler (delegated on cardsContainer)
$('cardsContainer')?.addEventListener('click', async (ev) => {
  const openPortBtn = ev.target.closest('[data-open-port]');
  if (openPortBtn) {
    ev.stopPropagation();
    const portNum = Number(openPortBtn.dataset.openPort);
    if (portNum > 0 && portNum <= 65535) {
      const scheme = portNum === 443 || portNum === 8443 ? 'https' : 'http';
      tiny.api.call('openExternal', { url: `${scheme}://localhost:${portNum}` }).catch(() => {});
    }
    return;
  }

  const btn = ev.target.closest('[data-kill-pid]');
  if (!btn) return;
  ev.stopPropagation();
  const pid = Number(btn.dataset.killPid);
  if (!pid || pid <= 1) return;
  const procName = btn.dataset.killName || '';
  const portLabel = btn.dataset.killPort || '';
  const memBytes = Number(btn.dataset.killMem) || 0;
  const force = Boolean(ev.altKey);

  // Two-step inline confirmation for critical system processes or high-RAM (>=500 MB) processes
  if (!force && needsKillConfirm(procName, memBytes) && btn.dataset.confirmPid !== String(pid)) {
    btn.dataset.confirmPid = String(pid);
    btn.classList.add('confirming');
    btn.textContent = t('killConfirmLabel');
    clearTimeout(btn._confirmTimer);
    btn._confirmTimer = setTimeout(() => {
      delete btn.dataset.confirmPid;
      btn.classList.remove('confirming');
      btn.textContent = '✕';
    }, 3500);
    return;
  }

  delete btn.dataset.confirmPid;
  clearTimeout(btn._confirmTimer);
  btn.classList.remove('confirming');

  const row = btn.closest('.proc-row');
  if (row) {
    row.style.opacity = '0.45';
  }
  btn.textContent = '…';
  try {
    const res = await tiny.api.call('killProcess', { pid, force, name: procName });
    if (!res?.ok) {
      if (row) row.style.opacity = '';
      btn.textContent = '✕';
      const errMsg = res?.error || 'Error';
      btn.title = `${t('killFailed')}: ${errMsg}`;
      btn.style.color = '#f43f5e';
      setTimeout(() => {
        btn.style.color = '';
        btn.title = portLabel ? t('killPortTitle', procName, pid, portLabel) : t('killProcTitle', procName, pid);
      }, 3000);
    }
  } catch (_) {
    if (row) row.style.opacity = '';
    btn.textContent = '✕';
  }
});

// Speedtest mode selector, button, history & progress events
let selectedSpeedtestMode = 'standard';
let lastSpeedtestResult = null;
const SPEEDTEST_HISTORY_KEY = 'latata_speedtest_history';

function loadSpeedtestHistory() {
  try {
    const raw = localStorage.getItem(SPEEDTEST_HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(0, 5) : [];
  } catch (_) {
    return [];
  }
}

function saveSpeedtestHistoryEntry(entry) {
  try {
    const list = loadSpeedtestHistory();
    list.unshift(entry);
    localStorage.setItem(SPEEDTEST_HISTORY_KEY, JSON.stringify(list.slice(0, 5)));
  } catch (_) {}
}

function renderSpeedtestHistory() {
  const histEl = $('speedtestHistory');
  if (!histEl) return;
  const items = loadSpeedtestHistory();
  if (items.length === 0) {
    histEl.hidden = true;
    histEl.innerHTML = '';
    return;
  }
  histEl.hidden = false;
  histEl.innerHTML =
    `<div class="st-hist-header">${esc(t('speedtestHistoryTitle'))}</div>` +
    items
      .slice(0, 4)
      .map((item, idx) => {
        const upTxt = item.upMbps != null ? `<span class="st-hist-up">↑ ${esc(item.upMbps)}</span>` : '';
        const ctxParts = [];
        if (item.ssid) ctxParts.push(item.ssid);
        if (item.band && item.band !== '—') ctxParts.push(item.band);
        const ctxHtml = ctxParts.length > 0 ? `<span class="st-hist-ctx" title="${esc(ctxParts.join(' · '))}">${esc(ctxParts.join(' · '))}</span>` : '';
        let deltaHtml = '';
        const prevItem = items[idx + 1];
        if (prevItem && Number(prevItem.mbps) > 0 && Number(item.mbps) > 0) {
          const pct = Math.round(((Number(item.mbps) - Number(prevItem.mbps)) / Number(prevItem.mbps)) * 100);
          if (Math.abs(pct) >= 3) {
            deltaHtml = `<span class="st-delta ${pct > 0 ? 'up' : 'down'}">${pct > 0 ? '+' : ''}${pct}%</span>`;
          }
        }
        return `
        <div class="st-hist-row">
          <span class="st-hist-time">${esc(item.time || '')}</span>
          ${ctxHtml}
          <span>↓ <b>${esc(item.mbps)}</b> ${upTxt} ${deltaHtml}</span>
          <span>${esc(item.lat)} ms</span>
        </div>`;
      })
      .join('');
}

function renderSpeedtestDone(statusEl, res) {
  if (!statusEl || !res) return;
  const peakVal = res.peak || res.mbps;
  const jitStr = res.jit != null ? `±${esc(res.jit)} ms` : '—';
  const partialTag = res.partial ? ` <span class="st-delta down">${esc(t('speedtestPartialBadge'))}</span>` : '';
  const upHtml = res.upMbps != null ? `<span class="st-hist-up">↑ <b>${esc(res.upMbps)} Mbps</b></span>` : `<span class="st-res-peak">Peak: <b>${esc(peakVal)} Mbps</b></span>`;
  statusEl.innerHTML = `
    <div class="st-res-row">
      <span><span class="st-res-speed">↓ ${esc(res.mbps)} Mbps</span> <span class="st-res-mb">(${esc(res.mBps)} MB/s)</span>${partialTag}</span>
      ${upHtml}
    </div>
    <div class="st-res-row st-res-sub">
      <span>⚡ Ping: <b>${esc(res.lat)} ms</b></span>
      <span>📊 Jitter: <b>${jitStr}</b></span>
    </div>`;
}

renderSpeedtestHistory();

$('speedtestModes')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-st-mode]');
  if (!pill) return;
  selectedSpeedtestMode = pill.dataset.stMode || 'standard';
  document.querySelectorAll('#speedtestModes .st-mode-pill').forEach((el) => {
    el.classList.toggle('active', el.dataset.stMode === selectedSpeedtestMode);
  });
});

$('btnSpeedtest')?.addEventListener('click', async () => {
  const btn = $('btnSpeedtest');
  btn.disabled = true;
  btn.textContent = t('speedtestRunning');
  $('speedtestTrack').hidden = false;
  $('speedtestFill').style.width = '5%';
  try {
    await tiny.api.call('runSpeedtest', { mode: selectedSpeedtestMode });
  } finally {
    btn.disabled = false;
    btn.textContent = t('speedtestBtn');
  }
});

function handleSpeedtestProgress(info) {
  if (!info) return;
  const statusEl = $('speedtestStatus');
  if (statusEl) {
    if (info.phase === 'ping') {
      delete statusEl.dataset.hasResult;
      statusEl.textContent = t('speedtestMeasuringPing');
    } else if (info.phase === 'download') {
      delete statusEl.dataset.hasResult;
      const mbps = typeof info.downloadMbps === 'number' ? info.downloadMbps.toFixed(1) : '...';
      statusEl.textContent = t('speedtestDownloading', mbps, info.remainingSec);
    } else if (info.phase === 'upload') {
      delete statusEl.dataset.hasResult;
      statusEl.textContent = t('speedtestUploading');
    } else if (info.phase === 'done') {
      const mbps = (Number(info.downloadMbps) || 0).toFixed(1);
      const mBps = (Number(info.downloadMBps) || 0).toFixed(1);
      const upMbps = typeof info.uploadMbps === 'number' ? info.uploadMbps.toFixed(1) : null;
      const peak = info.peakMbps ? Number(info.peakMbps).toFixed(1) : mbps;
      const lat = info.latencyMs || 0;
      const jit = info.jitterMs != null ? info.jitterMs : null;
      const nowD = new Date();
      const timeStr = `${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}`;
      const ssid = latestTelemetrySnap?.wifi?.ssid || '';
      const band = latestTelemetrySnap?.wifi?.band || '';
      lastSpeedtestResult = { mbps, mBps, upMbps, lat, jit, peak, time: timeStr, ssid, band, partial: Boolean(info.partial) };
      saveSpeedtestHistoryEntry(lastSpeedtestResult);
      renderSpeedtestHistory();
      statusEl.dataset.hasResult = '1';
      renderSpeedtestDone(statusEl, lastSpeedtestResult);
    } else if (info.phase === 'error') {
      delete statusEl.dataset.hasResult;
      statusEl.textContent = t('speedtestError', info.error || 'HTTP Error');
    } else if (info.message) {
      statusEl.textContent = info.message;
    }
  }
  if (info.phase === 'done' || info.phase === 'error') {
    $('speedtestFill').style.width = info.phase === 'done' ? '100%' : '0%';
  } else {
    $('speedtestTrack').hidden = false;
    $('speedtestFill').style.width = `${Math.min(100, Math.max(5, info.progress || 10))}%`;
  }
}

// Creator Support & Coffee handlers
if ($('btnSupportPaypal')) {
  $('btnSupportPaypal').addEventListener('click', (ev) => {
    ev.preventDefault();
    const url = 'https://paypal.me/wojtaczu';
    tiny?.api?.call?.('openExternal', { url }).catch(() => {});
  });
}

if ($('btnSupportLinkedin')) {
  $('btnSupportLinkedin').addEventListener('click', (ev) => {
    ev.preventDefault();
    const url = 'https://www.linkedin.com/in/wlatacz';
    tiny?.api?.call?.('openExternal', { url }).catch(() => {});
  });
}

// =========================================================================
// Modern Floating Dark-Glass Tooltip Engine (Variant A)
// =========================================================================
const tooltipEl = $('customTooltip');
const tipTitleEl = $('tooltipTitle');
const tipDescEl = $('tooltipDesc');
const tipHintEl = $('tooltipHint');

let tipTimeout = null;
let activeTipTarget = null;
let tooltipsEnabled = localStorage.getItem('latata_tooltips_enabled') !== 'false';

function updateTooltipsToggleUI() {
  const btn = $('btnToggleTooltips');
  if (btn) {
    btn.classList.toggle('active', tooltipsEnabled);
    btn.classList.toggle('off', !tooltipsEnabled);
    const textEl = $('tooltipToggleText');
    if (textEl) {
      textEl.textContent = tooltipsEnabled ? 'ON' : 'OFF';
    }
    btn.title = tooltipsEnabled ? t('tooltipsOnTitle') : t('tooltipsOffTitle');
    btn.setAttribute('aria-pressed', tooltipsEnabled ? 'true' : 'false');
  }
}

function setTooltipsEnabled(enabled) {
  tooltipsEnabled = !!enabled;
  localStorage.setItem('latata_tooltips_enabled', tooltipsEnabled ? 'true' : 'false');
  updateTooltipsToggleUI();
  if (!tooltipsEnabled) {
    hideTooltip();
  }
  if (window.tiny?.api) {
    tiny.api.call('setTooltipsState', { enabled: tooltipsEnabled }).catch(() => {});
  }
}

// =========================================================================
// Sprint 2: Settings Drawer, Alert Preferences & Keyboard Shortcuts
// =========================================================================
let alertThermalProfile = localStorage.getItem('latata_thermal_profile') || 'standard';
let alertBatt80Enabled = localStorage.getItem('latata_alert_batt80') !== 'false';
let uiTheme = localStorage.getItem('latata_theme') || 'dark';
let uiDensity = localStorage.getItem('latata_density') || 'compact';
let widgetDisplayMode = localStorage.getItem('latata_window_mode') || 'desktop';
let autoUpdateEnabled = localStorage.getItem('latata_auto_update') === 'true';
let skipRunningClean = localStorage.getItem('latata_skip_running') !== 'false';
let activeCpuRangeSec = 60;
let activeNetRangeSec = 60;
let lastRangeFetchAt = { cpu: 0, net: 0 };

async function refreshRangeSparkline(kind, force = false) {
  const rangeSec = kind === 'cpu' ? activeCpuRangeSec : activeNetRangeSec;
  if (rangeSec <= 60 || !window.tiny?.api) return;
  const now = Date.now();
  if (!force && now - (lastRangeFetchAt[kind] || 0) < 10_000) return;
  lastRangeFetchAt[kind] = now;
  try {
    const res = await tiny.api.call('getTelemetryHistory', { rangeSec });
    const samples = Array.isArray(res?.samples) ? res.samples : [];
    if (samples.length < 2) return;
    if (kind === 'cpu') {
      drawSparkline($('canvasCpu'), [{ data: samples.map((s) => s.cpu), stroke: '#60a5fa', fill: true, fillTop: 'rgba(96, 165, 250, 0.3)' }], 100);
    } else {
      drawSparkline($('canvasNet'), [
        { data: samples.map((s) => s.downKbps), stroke: '#22c55e', fill: true, fillTop: 'rgba(34, 197, 94, 0.28)' },
        { data: samples.map((s) => s.upKbps), stroke: '#38bdf8', fill: false },
      ], 64);
    }
  } catch (_) {}
}

function applyUiPreferencesDOM() {
  document.documentElement.setAttribute('data-theme', uiTheme);
  if ($('appShell')) $('appShell').setAttribute('data-density', uiDensity);
  if ($('chkAutoUpdate')) $('chkAutoUpdate').checked = autoUpdateEnabled;
  if ($('chkSkipRunning')) $('chkSkipRunning').checked = skipRunningClean;
  document.querySelectorAll('#themeSeg [data-theme-opt]').forEach((b) => b.classList.toggle('active', b.dataset.themeOpt === uiTheme));
  document.querySelectorAll('#densitySeg [data-density-opt]').forEach((b) => b.classList.toggle('active', b.dataset.densityOpt === uiDensity));
  document.querySelectorAll('#windowModeSeg [data-win-mode]').forEach((b) => b.classList.toggle('active', b.dataset.winMode === widgetDisplayMode));
}

function pushUiPreferencesToBackend() {
  if (window.tiny?.api) {
    tiny.api.call('setUiPreferences', {
      theme: uiTheme,
      density: uiDensity,
      widgetMode: widgetDisplayMode,
      autoUpdate: autoUpdateEnabled,
      skipRunning: skipRunningClean,
    }).catch(() => {});
  }
}

function applySettingsPreferencesUI() {
  document.querySelectorAll('#thermalProfileSeg [data-thermal-profile]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.thermalProfile === alertThermalProfile);
  });
  document.querySelectorAll('#trayModeSeg [data-tray-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.trayMode === alertTrayMode);
  });
  document.querySelectorAll('#uiScaleSeg [data-ui-scale]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.uiScale) === alertUiScale);
  });
  if ($('chkAlertBatt80')) {
    $('chkAlertBatt80').checked = alertBatt80Enabled;
  }
  applyUiPreferencesDOM();
}

function pushAlertConfigToBackend() {
  if (window.tiny?.api) {
    tiny.api
      .call('setAlertConfig', {
        thermalProfile: alertThermalProfile,
        batt80Enabled: alertBatt80Enabled,
        trayMode: alertTrayMode,
      })
      .catch(() => {});
  }
}

function trapFocusInDrawer(drawer, ev) {
  if (!drawer || drawer.hidden || ev.key !== 'Tab') return false;
  const focusables = [...drawer.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href], [tabindex="0"]')].filter((el) => el.offsetParent !== null);
  if (focusables.length === 0) return false;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (ev.shiftKey && document.activeElement === first) {
    ev.preventDefault();
    last.focus();
    return true;
  }
  if (!ev.shiftKey && document.activeElement === last) {
    ev.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

function toggleSettingsDrawer(forceOpen) {
  const drawer = $('settingsDrawer');
  const btn = $('btnSettings');
  if (!drawer) return;
  const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : drawer.hidden;
  drawer.hidden = !nextOpen;
  if (btn) {
    btn.classList.toggle('active', nextOpen);
    btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (!nextOpen) btn.focus();
  }
  if (nextOpen) {
    toggleIncidentsDrawer(false);
    drawer.querySelector('button, input')?.focus();
  }
}

function toggleIncidentsDrawer(forceOpen) {
  const drawer = $('incidentsDrawer');
  const btn = $('btnIncidents');
  if (!drawer) return;
  const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : drawer.hidden;
  drawer.hidden = !nextOpen;
  if (btn) {
    btn.classList.toggle('active', nextOpen);
    btn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    if (!nextOpen) btn.focus();
  }
  if (nextOpen) {
    renderIncidentsLog();
    const sd = $('settingsDrawer');
    if (sd && !sd.hidden) {
      sd.hidden = true;
      $('btnSettings')?.classList.remove('active');
      $('btnSettings')?.setAttribute('aria-expanded', 'false');
    }
    drawer.querySelector('button')?.focus();
  }
}

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Tab') {
    if (!trapFocusInDrawer($('settingsDrawer'), ev)) {
      trapFocusInDrawer($('incidentsDrawer'), ev);
    }
  }
});

// Wire new controls: Theme, Density, Popover, Update Check, Diag, Insight, Range pills, Home Speedtest
$('themeSeg')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-theme-opt]');
  if (!pill) return;
  uiTheme = pill.dataset.themeOpt || 'dark';
  localStorage.setItem('latata_theme', uiTheme);
  applyUiPreferencesDOM();
  pushUiPreferencesToBackend();
});
$('densitySeg')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-density-opt]');
  if (!pill) return;
  uiDensity = pill.dataset.densityOpt || 'compact';
  localStorage.setItem('latata_density', uiDensity);
  applyUiPreferencesDOM();
  pushUiPreferencesToBackend();
});
$('windowModeSeg')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-win-mode]');
  if (!pill) return;
  widgetDisplayMode = pill.dataset.winMode || 'desktop';
  localStorage.setItem('latata_window_mode', widgetDisplayMode);
  applyUiPreferencesDOM();
  pushUiPreferencesToBackend();
});
$('chkAutoUpdate')?.addEventListener('change', (ev) => {
  autoUpdateEnabled = Boolean(ev.target.checked);
  localStorage.setItem('latata_auto_update', autoUpdateEnabled ? 'true' : 'false');
  pushUiPreferencesToBackend();
});
$('chkSkipRunning')?.addEventListener('change', (ev) => {
  skipRunningClean = Boolean(ev.target.checked);
  localStorage.setItem('latata_skip_running', skipRunningClean ? 'true' : 'false');
  pushUiPreferencesToBackend();
});
$('btnCheckUpdate')?.addEventListener('click', async () => {
  const statusEl = $('updateStatusText');
  if (statusEl) statusEl.textContent = t('updateChecking');
  const res = await tiny.api.call('checkForUpdates', { currentVersion: '1.7.0' }).catch(() => null);
  if (!statusEl) return;
  if (!res?.ok) statusEl.textContent = t('updateError');
  else if (res.hasUpdate) {
    statusEl.textContent = t('updateAvailable', res.latestVersion);
    statusEl.dataset.releaseUrl = res.url || '';
  } else {
    statusEl.textContent = t('updateLatest', `v${res.latestVersion}`);
  }
});
$('updateStatusText')?.addEventListener('click', () => {
  const url = $('updateStatusText')?.dataset?.releaseUrl;
  if (url) tiny.api.call('openExternal', { url }).catch(() => {});
});
async function runDiagExport(btnEl) {
  if (!btnEl) return;
  const orig = btnEl.textContent;
  btnEl.disabled = true;
  try {
    const res = await tiny.api.call('exportDiagnostics', { version: '1.7.0', incidents: loadIncidentLog() });
    if (res?.ok) {
      btnEl.textContent = t('diagSaved');
      if (res.path) tiny.api.call('revealInFinder', { path: res.path }).catch(() => {});
    }
  } finally {
    setTimeout(() => { btnEl.textContent = orig; btnEl.disabled = false; }, 2000);
  }
}
$('btnSettingsDiag')?.addEventListener('click', () => runDiagExport($('btnSettingsDiag')));
$('btnHomeDiag')?.addEventListener('click', () => runDiagExport($('btnHomeDiag')));
$('btnHomeSpeedtest')?.addEventListener('click', () => {
  setActiveTab('network');
  setTimeout(() => $('btnSpeedtest')?.click(), 80);
});
$('homeInsightBar')?.addEventListener('click', () => {
  const tab = $('homeInsightBar')?.dataset?.insightTab;
  if (tab) setActiveTab(tab);
});
$('cpuChartRanges')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-range-sec]');
  if (!pill) return;
  activeCpuRangeSec = Number(pill.dataset.rangeSec) || 60;
  document.querySelectorAll('#cpuChartRanges [data-range-sec]').forEach((b) => b.classList.toggle('active', Number(b.dataset.rangeSec) === activeCpuRangeSec));
  if (activeCpuRangeSec <= 60 && latestTelemetrySnap) renderTelemetry(latestTelemetrySnap, true);
  else refreshRangeSparkline('cpu', true);
});
$('netChartRanges')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-range-sec]');
  if (!pill) return;
  activeNetRangeSec = Number(pill.dataset.rangeSec) || 60;
  document.querySelectorAll('#netChartRanges [data-range-sec]').forEach((b) => b.classList.toggle('active', Number(b.dataset.rangeSec) === activeNetRangeSec));
  if (activeNetRangeSec <= 60 && latestTelemetrySnap) renderTelemetry(latestTelemetrySnap, true);
  else refreshRangeSparkline('net', true);
});
$('diskTreemapSvg')?.addEventListener('click', (ev) => {
  const rect = ev.target.closest('[data-drill-dir]');
  if (rect && rect.dataset.drillDir) triggerDiskUsageScan(rect.dataset.drillDir);
});

document.addEventListener('click', (ev) => {
  const sd = $('settingsDrawer');
  if (sd && !sd.hidden && !sd.contains(ev.target) && !ev.target.closest('#btnSettings')) {
    toggleSettingsDrawer(false);
  }
  const inc = $('incidentsDrawer');
  if (inc && !inc.hidden && !inc.contains(ev.target) && !ev.target.closest('#btnIncidents')) {
    toggleIncidentsDrawer(false);
  }
});

$('btnIncidents')?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  toggleIncidentsDrawer();
});

$('btnCloseIncidents')?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  toggleIncidentsDrawer(false);
});

$('incidentsFilters')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-inc-filter]');
  if (!pill) return;
  activeIncidentFilter = pill.dataset.incFilter || 'all';
  document.querySelectorAll('#incidentsFilters [data-inc-filter]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.incFilter === activeIncidentFilter);
  });
  renderIncidentsLog();
});

$('incidentsList')?.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-inc-culprit]');
  if (!btn) return;
  ev.stopPropagation();
  const cName = btn.dataset.incCulprit;
  if (!cName) return;
  const targetTab = btn.dataset.incTab === 'top-ram' ? 'top-ram' : 'top-cpu';
  procsSearchQuery = cName;
  if ($('procsFilterInput')) $('procsFilterInput').value = cName;
  toggleIncidentsDrawer(false);
  setActiveTab(targetTab);
});

$('btnCopyIncidents')?.addEventListener('click', async (ev) => {
  ev.stopPropagation();
  const btn = $('btnCopyIncidents');
  const txt = buildIncidentExportText(loadIncidentLog());
  try {
    await navigator.clipboard.writeText(txt);
    btn.textContent = t('incidentsCopied');
    setTimeout(() => { btn.textContent = t('incidentsCopy'); }, 1800);
  } catch (_) {}
});

$('btnExportIncidents')?.addEventListener('click', async (ev) => {
  ev.stopPropagation();
  const btn = $('btnExportIncidents');
  const items = loadIncidentLog();
  const txt = buildIncidentExportText(items);
  const filename = `latata-hub-incidents-${getTodayDateKey()}.txt`;
  try {
    const res = await tiny.api.call('exportIncidentLog', { content: txt, filename });
    if (res?.ok) {
      btn.textContent = t('incidentsExported');
      if (res.path) tiny.api.call('revealInFinder', { path: res.path }).catch(() => {});
      setTimeout(() => { btn.textContent = t('incidentsExport'); }, 2200);
    }
  } catch (_) {}
});

let pendingClearIncidents = false;
let clearIncidentsTimer = null;
$('btnClearIncidents')?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  const btn = $('btnClearIncidents');
  if (!pendingClearIncidents) {
    pendingClearIncidents = true;
    btn.textContent = t('incidentsClearConfirm');
    clearTimeout(clearIncidentsTimer);
    clearIncidentsTimer = setTimeout(() => {
      pendingClearIncidents = false;
      btn.textContent = t('incidentsClear');
    }, 3000);
    return;
  }
  pendingClearIncidents = false;
  clearTimeout(clearIncidentsTimer);
  btn.textContent = t('incidentsClear');
  try {
    localStorage.removeItem(INCIDENT_LOG_KEY);
  } catch (_) {}
  recordedIncidentKeys.clear();
  renderIncidentsLog();
});

$('uiScaleSeg')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-ui-scale]');
  if (!pill) return;
  applyUiScale(Number(pill.dataset.uiScale) || 1, true);
});

$('trayModeSeg')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-tray-mode]');
  if (!pill) return;
  alertTrayMode = pill.dataset.trayMode || 'cpu-ram';
  localStorage.setItem('latata_tray_mode', alertTrayMode);
  applySettingsPreferencesUI();
  pushAlertConfigToBackend();
});

$('btnSettings')?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  toggleSettingsDrawer();
});

$('btnCloseSettings')?.addEventListener('click', (ev) => {
  ev.stopPropagation();
  toggleSettingsDrawer(false);
});

$('thermalProfileSeg')?.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-thermal-profile]');
  if (!pill) return;
  alertThermalProfile = pill.dataset.thermalProfile || 'standard';
  localStorage.setItem('latata_thermal_profile', alertThermalProfile);
  applySettingsPreferencesUI();
  pushAlertConfigToBackend();
});

$('chkAlertBatt80')?.addEventListener('change', (ev) => {
  alertBatt80Enabled = Boolean(ev.target.checked);
  localStorage.setItem('latata_alert_batt80', alertBatt80Enabled ? 'true' : 'false');
  pushAlertConfigToBackend();
});

document.addEventListener('keydown', (ev) => {
  const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
  const isTyping = tag === 'input' || tag === 'textarea' || ev.target?.isContentEditable;

  // Keyboard activation for role="button" elements (rings, chips, pills, disk bar)
  if (!isTyping && (ev.key === 'Enter' || ev.key === ' ')) {
    const roleBtn = ev.target?.closest?.('[role="button"]');
    if (roleBtn && roleBtn.tagName.toLowerCase() !== 'button') {
      ev.preventDefault();
      roleBtn.click();
      return;
    }
  }

  if ((ev.metaKey || ev.ctrlKey) && (ev.key === '+' || ev.key === '=')) {
    ev.preventDefault();
    stepUiScale(1);
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && (ev.key === '-' || ev.key === '_')) {
    ev.preventDefault();
    stepUiScale(-1);
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && ev.key === '0') {
    ev.preventDefault();
    applyUiScale(1, true);
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && ['1', '2', '3', '4', '5', '6'].includes(ev.key)) {
    ev.preventDefault();
    const tabMap = ['dashboard', 'procs', 'disk', 'cleaner', 'network', 'sensors'];
    setActiveTab(tabMap[Number(ev.key) - 1]);
    return;
  }
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'f') {
    ev.preventDefault();
    setActiveTab('procs');
    setTimeout(() => $('procsFilterInput')?.focus(), 20);
    return;
  }
  if (!isTyping && ev.key === '/') {
    ev.preventDefault();
    setActiveTab('procs');
    setTimeout(() => $('procsFilterInput')?.focus(), 20);
    return;
  }
  if (ev.key === 'Escape') {
    const incDrawer = $('incidentsDrawer');
    if (incDrawer && !incDrawer.hidden) {
      toggleIncidentsDrawer(false);
      return;
    }
    const drawer = $('settingsDrawer');
    if (drawer && !drawer.hidden) {
      toggleSettingsDrawer(false);
      return;
    }
    const filterInput = $('procsFilterInput');
    if (filterInput && filterInput.value) {
      filterInput.value = '';
      procsSearchQuery = '';
      if (latestTelemetrySnap) renderTelemetry(latestTelemetrySnap, true);
      return;
    }
    if ($('smartAlertBanner') && !$('smartAlertBanner').hidden) {
      hideSmartAlert(true);
    }
    return;
  }
  if (!isTyping && !ev.metaKey && !ev.ctrlKey && ev.key.toLowerCase() === 'r') {
    if (currentFilter === 'disk') {
      ev.preventDefault();
      triggerDiskUsageScan(activeDiskScopePath);
    } else if (currentFilter === 'cleaner') {
      ev.preventDefault();
      $('btnScanJunk')?.click();
    }
  }
});

applySettingsPreferencesUI();

function hideTooltip() {
  if (tipTimeout) {
    clearTimeout(tipTimeout);
    tipTimeout = null;
  }
  activeTipTarget = null;
  if (tooltipEl) {
    tooltipEl.classList.remove('visible');
    tooltipEl.hidden = true;
  }
}

function resolveTooltipInfo(target) {
  if (!target) return null;

  // 1. Explicit data attributes
  if (target.dataset.tipTitle || target.dataset.tipDesc) {
    return {
      title: target.dataset.tipTitle || '',
      desc: target.dataset.tipDesc || '',
      hint: target.dataset.tipHint || null,
    };
  }

  // 2. Dictionary match
  for (const entry of TOOLTIP_DICTIONARY) {
    try {
      if (entry.match(target)) {
        const loc = (currentLang === 'en' ? entry.en : entry.pl) || entry[currentLang] || entry;
        return {
          title: loc.title || entry.title,
          desc: loc.desc || entry.desc,
          hint: loc.hint !== undefined ? loc.hint : entry.hint,
        };
      }
    } catch (_) {}
  }

  // 3. Fallback to existing title or nativeTitle
  const rawTitle = target.dataset.nativeTitle || target.getAttribute('title');
  if (rawTitle && rawTitle.trim()) {
    const text = rawTitle.trim();
    if (text.includes(' — ')) {
      const [title, desc] = text.split(' — ');
      return { title: title.trim(), desc: desc.trim() };
    }
    if (text.includes(': ')) {
      const [title, desc] = text.split(': ');
      return { title: title.trim(), desc: desc.trim() };
    }
    return { title: text, desc: '' };
  }

  return null;
}

function showTooltipFor(target, info) {
  if (!tooltipEl || !info) return;
  activeTipTarget = target;

  tipTitleEl.textContent = info.title || '';
  tipDescEl.textContent = info.desc || '';
  if (info.hint && String(info.hint).trim().length > 0) {
    tipHintEl.hidden = false;
    tipHintEl.style.display = 'inline-flex';
    tipHintEl.innerHTML = info.hint;
  } else {
    tipHintEl.hidden = true;
    tipHintEl.style.display = 'none';
    tipHintEl.innerHTML = '';
  }

  tooltipEl.hidden = false;
  // Position calculation (compensate for CSS zoom on <html> in WKWebView)
  const z = parseFloat(document.documentElement.style.zoom) || 1;
  const rect = target.getBoundingClientRect();
  const tipRect = tooltipEl.getBoundingClientRect();
  const pad = 8;
  const winW = window.innerWidth / z;
  const winH = window.innerHeight / z;
  const rLeft = rect.left / z;
  const rTop = rect.top / z;
  const rBottom = rect.bottom / z;
  const rWidth = rect.width / z;
  const tWidth = tipRect.width / z;
  const tHeight = tipRect.height / z;

  // Horizontal position: center on target, clamped within screen
  let left = rLeft + (rWidth / 2) - (tWidth / 2);
  left = Math.max(pad, Math.min(winW - tWidth - pad, left));

  // Vertical position: prefer below if room, else above
  let top = 0;
  if (rBottom + tHeight + 6 < winH) {
    top = rBottom + 6;
  } else if (rTop - tHeight - 6 > 0) {
    top = rTop - tHeight - 6;
  } else {
    top = Math.max(pad, Math.min(winH - tHeight - pad, rTop));
  }

  tooltipEl.style.left = `${Math.round(left)}px`;
  tooltipEl.style.top = `${Math.round(top)}px`;

  requestAnimationFrame(() => {
    if (activeTipTarget === target) {
      tooltipEl.classList.add('visible');
    }
  });
}

const TOOLTIP_SELECTORS = [
  '[data-tip-title]',
  '.nav-tab',
  '.subnav-pill',
  '.scope-pill',
  '[data-procs-sub]',
  '[data-kill-pid]',
  '[data-drill-dir]',
  '[data-reveal-path]',
  '[data-disk-scope]',
  'button',
  '.hud-tile',
  '.mini-strip-item',
  '.home-chip',
  '.home-sys-pill',
  '#liveDot',
  '[title]',
].join(', ');

document.addEventListener('mouseover', (ev) => {
  if (!tooltipsEnabled) return;
  const target = ev.target.closest(TOOLTIP_SELECTORS);
  if (!target || target === tooltipEl || tooltipEl.contains(target)) return;

  // Ignore window/large background containers
  if (
    target === document.body ||
    target.id === 'appShell' ||
    target.id === 'cardsContainer' ||
    target.id === 'ringsPanel' ||
    target.id === 'mainTabBar' ||
    target.id === 'procsSubnav' ||
    target.id === 'homeGlancePanel' ||
    target.classList.contains('cards-container') ||
    target.classList.contains('rings-panel') ||
    target.classList.contains('card') ||
    target.classList.contains('app-shell')
  ) {
    return;
  }

  const info = resolveTooltipInfo(target);
  if (!info) return;

  // Suppress native slow title popup
  if (target.hasAttribute('title')) {
    target.dataset.nativeTitle = target.getAttribute('title');
    target.removeAttribute('title');
  }

  if (activeTipTarget === target) return;

  if (tipTimeout) clearTimeout(tipTimeout);
  tipTimeout = setTimeout(() => {
    showTooltipFor(target, info);
  }, 160);
}, true);

document.addEventListener('mouseout', (ev) => {
  const target = ev.target.closest(TOOLTIP_SELECTORS);
  if (target && target.dataset.nativeTitle) {
    target.setAttribute('title', target.dataset.nativeTitle);
    delete target.dataset.nativeTitle;
  }
  if (!ev.relatedTarget || !ev.relatedTarget.closest) {
    hideTooltip();
    return;
  }
  const nextTarget = ev.relatedTarget.closest(TOOLTIP_SELECTORS);
  if (nextTarget !== activeTipTarget) {
    hideTooltip();
  }
}, true);

window.addEventListener('scroll', hideTooltip, true);
document.addEventListener('click', hideTooltip, true);

if ($('btnToggleTooltips')) {
  $('btnToggleTooltips').addEventListener('click', (ev) => {
    ev.stopPropagation();
    setTooltipsEnabled(!tooltipsEnabled);
  });
}

function updateAutostartUI(enabled, requiresApproval = false) {
  const isEnabled = Boolean(enabled);
  const needsApproval = Boolean(requiresApproval);
  if ($('valAutostart')) {
    $('valAutostart').textContent = needsApproval
      ? t('autostartApproval')
      : (isEnabled ? t('autostartOn') : t('autostartOff'));
  }
  const autoDot = $('dotAutostart');
  if (autoDot) {
    autoDot.className = needsApproval
      ? 'sys-dot dot-amber'
      : (isEnabled ? 'sys-dot dot-green' : 'sys-dot');
  }
  const pill = $('pillAutostart');
  if (pill) {
    pill.title = needsApproval ? t('autostartApprovalHint') : t('pillAutostartTitle');
  }
}

if ($('pillAutostart')) {
  $('pillAutostart').addEventListener('click', async (ev) => {
    ev.stopPropagation();
    try {
      const res = await tiny.api.call('toggleAutostart');
      if (res?.ok) updateAutostartUI(res.enabled, res.requiresApproval);
    } catch (err) {
      console.error('Toggle autostart failed:', err);
    }
  });
}

let smartAlertHideTimer = null;
let currentSmartAlert = null;

function hideSmartAlert(notifyBackend = false) {
  if (smartAlertHideTimer) {
    clearTimeout(smartAlertHideTimer);
    smartAlertHideTimer = null;
  }
  const dismissedId = currentSmartAlert?.id || '';
  currentSmartAlert = null;
  const banner = $('smartAlertBanner');
  if (banner) banner.hidden = true;
  if (notifyBackend && dismissedId && window.tiny?.api) {
    tiny.api.call('dismissAlert', { id: dismissedId }).catch(() => {});
  }
}

function showSmartAlert(alert) {
  const banner = $('smartAlertBanner');
  if (!banner || !alert || !alert.title) return;
  currentSmartAlert = alert;
  const level = alert.level === 'crit' ? 'crit' : alert.level === 'good' ? 'good' : 'warn';
  const isLive = alert.status === 'active';
  banner.className = `smart-alert-banner level-${level}${isLive ? ' is-live' : ''}`;

  const liveBadge = $('smartAlertLiveBadge');
  if (liveBadge) liveBadge.hidden = !isLive;

  if ($('smartAlertTitle')) $('smartAlertTitle').textContent = alert.title;

  const timeEl = $('smartAlertTime');
  if (timeEl) {
    const metaText = alert.meta || '';
    timeEl.textContent = metaText;
    timeEl.hidden = !metaText;
  }

  if ($('smartAlertBody')) $('smartAlertBody').textContent = alert.body || '';

  const footer = $('smartAlertFooter');
  const culpritEl = $('smartAlertCulprit');
  const actionBtn = $('btnSmartAlertAction');

  const hasCulprit = Boolean(alert.culprit && alert.culprit.name);
  if (culpritEl) {
    if (hasCulprit) {
      const metricPart = alert.culprit.metric ? ` (${alert.culprit.metric})` : '';
      culpritEl.textContent = `⚡ ${t('alertCulpritPrefix')} ${alert.culprit.name}${metricPart}`;
      const isProcFilterable = Boolean(alert.culprit.pid > 0 && alert.culprit.name !== 'GPU');
      culpritEl.classList.toggle('is-clickable', isProcFilterable);
      culpritEl.dataset.culpritName = isProcFilterable ? alert.culprit.name : '';
      culpritEl.dataset.culpritTab = alert.action?.tab || 'top-cpu';
      culpritEl.title = alert.culprit.pid
        ? `${alert.culprit.name} (PID ${alert.culprit.pid})${metricPart}`
        : `${alert.culprit.name}${metricPart}`;
      culpritEl.hidden = false;
    } else {
      culpritEl.textContent = '';
      culpritEl.classList.remove('is-clickable');
      delete culpritEl.dataset.culpritName;
      culpritEl.hidden = true;
    }
  }

  // Record notable alert transitions in the 7-day incident log (deduplicated per episode)
  if (alert.status === 'active' || alert.status === 'resolved' || alert.status === 'info') {
    saveIncidentEntry(alert);
  }

  const hasAction = Boolean(alert.action && alert.action.tab && alert.action.label);
  if (actionBtn) {
    if (hasAction) {
      actionBtn.textContent = alert.action.label;
      actionBtn.dataset.alertTab = alert.action.tab;
      actionBtn.hidden = false;
    } else {
      actionBtn.textContent = '';
      delete actionBtn.dataset.alertTab;
      actionBtn.hidden = true;
    }
  }

  if (footer) {
    footer.hidden = !hasCulprit && !hasAction;
  }

  banner.hidden = false;

  if (smartAlertHideTimer) {
    clearTimeout(smartAlertHideTimer);
    smartAlertHideTimer = null;
  }
  const autoHideMs = typeof alert.autoHideMs === 'number'
    ? alert.autoHideMs
    : (!isLive && level !== 'crit' ? 12000 : null);
  if (autoHideMs && autoHideMs > 0) {
    smartAlertHideTimer = setTimeout(() => hideSmartAlert(false), autoHideMs);
  }
}

if ($('smartAlertCulprit')) {
  $('smartAlertCulprit').addEventListener('click', (ev) => {
    const el = $('smartAlertCulprit');
    const cName = el?.dataset?.culpritName;
    if (!cName) return;
    ev.stopPropagation();
    const targetTab = el.dataset.culpritTab === 'top-ram' ? 'top-ram' : 'top-cpu';
    procsSearchQuery = cName;
    if ($('procsFilterInput')) $('procsFilterInput').value = cName;
    setActiveTab(targetTab);
  });
}

if ($('btnSmartAlertAction')) {
  $('btnSmartAlertAction').addEventListener('click', (ev) => {
    ev.stopPropagation();
    const targetTab = $('btnSmartAlertAction')?.dataset?.alertTab;
    if (!targetTab) return;
    if (targetTab === 'top-cpu' || targetTab === 'top-ram') {
      procsSearchQuery = '';
      if ($('procsFilterInput')) $('procsFilterInput').value = '';
    }
    setActiveTab(targetTab);
  });
}

if ($('btnDismissAlert')) {
  $('btnDismissAlert').addEventListener('click', (ev) => {
    ev.stopPropagation();
    hideSmartAlert(true);
  });
}

updateTooltipsToggleUI();

async function boot() {
  while (typeof window.tiny === 'undefined' || !window.tiny?.api) {
    await new Promise((r) => setTimeout(r, 25));
  }

  tiny.api.on('speedtest-progress', handleSpeedtestProgress);

  tiny.api.on('smart-alert', (alert) => {
    showSmartAlert(alert);
  });

  tiny.api.on('smart-alert-clear', (info) => {
    if (!info?.id || currentSmartAlert?.id === info.id) {
      hideSmartAlert(false);
    }
  });

  tiny.api.on('window-mode', ({ desktopWidgetMode, compactMode }) => {
    applyWindowModeUI(desktopWidgetMode, compactMode);
  });

  tiny.api.on('caffeinate-mode', ({ caffeinateActive }) => {
    applyCaffeinateUI(caffeinateActive);
  });

  tiny.api.on('caffeinate-state', ({ caffeinateActive }) => {
    applyCaffeinateUI(caffeinateActive);
  });

  tiny.api.on('tooltips-mode', ({ tooltipsEnabled: val }) => {
    setTooltipsEnabled(val);
  });

  tiny.api.on('autostart-mode', ({ autostartEnabled, requiresApproval }) => {
    updateAutostartUI(autostartEnabled, requiresApproval);
  });

  tiny.api.on('telemetry', (snap) => {
    if (!snap) return;
    const now = Date.now();
    lastTelemetryReceivedAt = now;
    hydrateSnapshotIcons(snap);
    latestTelemetrySnap = snap;

    if (now - lastHeartbeatSentAt > 4000) {
      lastHeartbeatSentAt = now;
      tiny.api.call('uiHeartbeat', { visible: !document.hidden }).catch(() => {});
    }

    if (document.hidden && hasCompletedFirstRender) {
      pushTelemetryHistory(snap);
      return;
    }

    pushTelemetryHistory(snap);
    renderTelemetry(snap, false);
  });

  document.addEventListener('visibilitychange', () => {
    const vis = !document.hidden;
    tiny.api.call('setUiVisibility', { visible: vis }).catch(() => {});
    if (vis && latestTelemetrySnap) {
      renderTelemetry(latestTelemetrySnap, true);
    }
  });

  window.addEventListener('focus', () => {
    tiny.api.call('uiHeartbeat', { visible: true }).catch(() => {});
    if (latestTelemetrySnap) {
      renderTelemetry(latestTelemetrySnap, true);
    }
  });

  tiny.api
    .call('uiHello', { visible: !document.hidden })
    .then((res) => {
      if (res?.alertHistory) mergeBackendAlertHistory(res.alertHistory);
      if (res?.activeAlert) showSmartAlert(res.activeAlert);
    })
    .catch(() => {});
  tiny.api.call('setTooltipsState', { enabled: tooltipsEnabled }).catch(() => {});
  pushAlertConfigToBackend();
  pushUiPreferencesToBackend();
  applyUiScale(alertUiScale, alertUiScale !== 1);

  setLanguage(currentLang);
  updateVisibleCards();
  try {
    const snap = await tiny.api.call('getSnapshot');
    pushTelemetryHistory(snap);
    renderTelemetry(snap, true);
  } catch (err) {
    console.error('Initial snapshot error:', err);
  }

  setInterval(() => {
    tiny.api.call('uiHeartbeat', { visible: !document.hidden }).catch(() => {});
    updateLiveDotUI(null, null);
    if (!document.hidden && Date.now() - lastTelemetryReceivedAt > 6000) {
      tiny.api
        .call('getSnapshot')
        .then((snap) => {
          if (snap) {
            pushTelemetryHistory(snap);
            renderTelemetry(snap, true);
          }
        })
        .catch(() => {});
    }
  }, 5000);
}

boot().catch((err) => {
  console.error('Boot error:', err);
});
