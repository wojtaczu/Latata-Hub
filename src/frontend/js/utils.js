// Shared formatting, safe HTML escaping, SVG ring & Canvas sparkline helpers
export const $ = (id) => document.getElementById(id);

export class RawHtml {
  constructor(value) { this.value = String(value ?? ''); }
}

export const rawHtml = (s) => new RawHtml(s);

export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

// Auto-escaping tagged template helper: all interpolated values are HTML-escaped unless wrapped in rawHtml()
export function safeHtml(strings, ...values) {
  let out = '';
  for (let i = 0; i < strings.length; i++) {
    out += strings[i];
    if (i < values.length) {
      const v = values[i];
      if (v instanceof RawHtml) out += v.value;
      else if (Array.isArray(v)) out += v.map((it) => (it instanceof RawHtml ? it.value : esc(it))).join('');
      else out += esc(v);
    }
  }
  return out;
}

export const HISTORY_LEN = 45;
export const cpuHistory = new Array(HISTORY_LEN).fill(0);
export const netDownHistory = new Array(HISTORY_LEN).fill(0);
export const netUpHistory = new Array(HISTORY_LEN).fill(0);

export const RING_CIRCUMFERENCE = 2 * Math.PI * 22; // ~138.23

export function setRing(el, percent) {
  if (!el) return;
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);
  el.style.strokeDashoffset = offset.toFixed(2);
}

export function fmtUnitBytes(bytes, decimals = 1, base = 1024) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(base)));
  const val = b / Math.pow(base, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${units[i]}`;
}

export function fmtBytes(bytes, decimals = 1) {
  return fmtUnitBytes(bytes, decimals, 1024);
}

export function fmtDiskBytes(bytes, decimals = 1) {
  return fmtUnitBytes(bytes, decimals, 1000);
}

export function fmtGB(bytes, decimals = 1) {
  const gb = (Number(bytes) || 0) / (1024 * 1024 * 1024);
  return `${gb.toFixed(decimals)} GB`;
}

export function fmtDiskGB(bytes, decimals = 1) {
  const gb = (Number(bytes) || 0) / 1e9;
  return `${gb.toFixed(decimals)} GB`;
}

export function fmtSpeedParts(bytesPerSec) {
  const bps = Number(bytesPerSec) || 0;
  if (bps >= 1024 * 1024) {
    return {
      num: (bps / (1024 * 1024)).toFixed(2),
      unit: 'MB/s',
      short: `${(bps / (1024 * 1024)).toFixed(1)} MB/s`,
    };
  }
  if (bps >= 1024) {
    return {
      num: (bps / 1024).toFixed(1),
      unit: 'KB/s',
      short: `${Math.round(bps / 1024)} KB/s`,
    };
  }
  return {
    num: String(Math.round(bps)),
    unit: 'B/s',
    short: `${Math.round(bps)} B/s`,
  };
}

export function fmtUptime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function tempClass(tempC) {
  if (!tempC || tempC <= 0) return '';
  if (tempC >= 80) return 'hot';
  if (tempC >= 62) return 'warm';
  return 'cool';
}

export function applyTempEl(el, tempC, prefix = '') {
  if (!el) return;
  if (!tempC || tempC <= 0) {
    el.textContent = `${prefix}--°C`;
    el.className = 't-val';
    return;
  }
  el.textContent = `${prefix}${tempC.toFixed(1)}°C`;
  el.className = `t-val ${tempClass(tempC)}`;
}

export function drawSparkline(canvas, seriesList, maxFloor = 100) {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 310;
  const h = rect.height || 42;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 2; i++) {
    const y = (h / 3) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  let peak = maxFloor;
  for (const s of seriesList) {
    for (const v of s.data) {
      if (v > peak) peak = v;
    }
  }
  if (peak <= 0) peak = 1;

  for (const s of seriesList) {
    const pts = s.data;
    const len = pts.length;
    if (len < 2) continue;

    ctx.beginPath();
    for (let i = 0; i < len; i++) {
      const x = (i / (len - 1)) * w;
      const y = h - 3 - Math.min(1, Math.max(0, pts[i] / peak)) * (h - 7);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (s.fill) {
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, s.fillTop);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  ctx.restore();
}



export function fileIconForExt(ext) {
  switch (String(ext || '').toLowerCase()) {
    case 'dmg': case 'iso': case 'pkg': return '💿';
    case 'zip': case 'tar': case 'gz': case 'tgz': case '7z': case 'rar': return '📦';
    case 'mp4': case 'mov': case 'mkv': case 'avi': case 'webm': return '🎬';
    case 'mp3': case 'wav': case 'flac': case 'm4a': return '🎵';
    case 'png': case 'jpg': case 'jpeg': case 'gif': case 'webp': case 'heic': case 'icns': case 'svg': return '🖼️';
    case 'db': case 'sqlite': case 'sqlite3': case 'sql': return '🗄️';
    case 'js': case 'ts': case 'py': case 'm': case 'c': case 'cpp': case 'rs': case 'go': case 'json': case 'html': case 'css': return '💻';
    default: return '📄';
  }
}

export function junkCatIcon(id) {
  switch (id) {
    case 'caches': return '🗂️';
    case 'dev': return '📦';
    case 'logs': return '📝';
    case 'trash': return '🗑️';
    case 'temp': return '🌐';
    default: return '🧹';
  }
}

export function btKindIcon(kind, lang = 'pl') {
  switch (kind) {
    case 'earbud-left': return '🎧L';
    case 'earbud-right': return lang === 'en' ? '🎧R' : '🎧P';
    case 'case': return '🔋';
    case 'headphones': return '🎧';
    case 'mouse': return '🖱️';
    case 'keyboard': return '⌨️';
    case 'gamepad': return '🎮';
    case 'pencil': return '✏️';
    default: return '🔋';
  }
}
