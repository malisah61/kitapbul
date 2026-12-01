import { CONFIG, LANGUAGES, CATEGORIES, LICENSES, SOURCES } from './config.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (c) => ESC[c]);
}

export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString('tr-TR', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

export class TimeoutError extends Error {
  constructor() {
    super('İstek zaman aşımına uğradı');
    this.name = 'TimeoutError';
  }
}

// Zaman aşımı, iptal ve tek seferlik yeniden deneme destekli fetch
export async function fetchJson(url, { signal, timeout = CONFIG.requestTimeout, retries = 1, headers, method = 'GET', body } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
    const onAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) { clearTimeout(timer); throw new DOMException('Aborted', 'AbortError'); }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers, method, body });
      if (!res.ok) {
        let detail = '';
        try { const j = await res.json(); detail = j.message || j.error || ''; } catch (e) { detail = ''; }
        throw new HttpError(res.status, detail || `Sunucu ${res.status} hatası döndürdü`);
      }
      if (res.status === 204) return null;
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } catch (err) {
      if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
      lastError = timedOut ? new TimeoutError() : err;
      const retriable = timedOut || err instanceof TypeError || (err instanceof HttpError && err.status >= 500);
      if (!retriable || attempt === retries) throw lastError;
      await sleep(500 * (attempt + 1));
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }
  throw lastError;
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

export function isAbort(err) {
  return err && (err.name === 'AbortError');
}

export function friendlyError(err) {
  if (!err) return 'Bilinmeyen bir hata oluştu.';
  if (!navigator.onLine) return 'İnternet bağlantın yok gibi görünüyor.';
  if (err.name === 'TimeoutError') return 'Kaynak zamanında yanıt vermedi. Biraz sonra tekrar dene.';
  if (err instanceof HttpError) {
    if (err.status === 404) return 'Aranan içerik bulunamadı.';
    if (err.status === 429) return 'Çok fazla istek gönderildi. Birkaç saniye bekleyip tekrar dene.';
    if (err.status >= 500) return 'Kaynak sunucuda geçici bir sorun var.';
    return err.message;
  }
  if (err instanceof TypeError) return 'Kaynağa bağlanılamadı.';
  return err.message || 'Bilinmeyen bir hata oluştu.';
}

// Dil kodlarını iki harfli koda çevirir
export function normalizeLang(value) {
  if (!value) return '';
  const v = String(value).trim();
  const lower = v.toLowerCase();
  for (const l of LANGUAGES) {
    if (l.code === lower || l.marc === lower || l.ia.some((x) => x.toLowerCase() === lower)) return l.code;
  }
  return lower.length <= 3 ? lower : '';
}

export function langLabel(code) {
  const l = LANGUAGES.find((x) => x.code === code);
  return l ? l.label : (code ? code.toUpperCase() : '');
}

export function categoryLabel(key) {
  const c = CATEGORIES.find((x) => x.key === key);
  return c ? c.label : '';
}

export function licenseLabel(key) {
  const l = LICENSES.find((x) => x.key === key);
  return l ? l.label : (key || '');
}

export function sourceLabel(key) {
  return SOURCES[key] ? SOURCES[key].label : key;
}

export function sourceShort(key) {
  return SOURCES[key] ? SOURCES[key].short : key;
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function coverGradient(seed) {
  const h = hashString(seed || 'kitapbul');
  const hue = h % 360;
  const hue2 = (hue + 40) % 360;
  return `linear-gradient(150deg, hsl(${hue} 45% 34%), hsl(${hue2} 50% 24%))`;
}

export function isHttpUrl(value, { httpsOnly = false } = {}) {
  try {
    const u = new URL(value);
    return httpsOnly ? u.protocol === 'https:' : (u.protocol === 'https:' || u.protocol === 'http:');
  } catch (e) {
    return false;
  }
}

export function firstOf(value) {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function toArray(value) {
  if (value === null || value === undefined || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

export function parseYear(value) {
  if (value === null || value === undefined) return null;
  const m = String(value).match(/\b(1[0-9]{3}|20[0-9]{2})\b/) || String(value).match(/\b([0-9]{3,4})\b/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

export function truncate(text, max = 240) {
  if (!text) return '';
  const t = String(text).replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function stripHtml(html) {
  if (!html) return '';
  const div = document.createElement('div');
  div.innerHTML = String(html);
  return (div.textContent || '').trim();
}

export function bookLink(id) {
  return `#/kitap/${encodeURIComponent(id)}`;
}

export function readerLink(id) {
  return `#/oku/${encodeURIComponent(id)}`;
}

export function absoluteLink(hash) {
  return `${location.origin}${location.pathname}${hash}`;
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    // aşağıdaki yönteme düş
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}

export function plural(n, word) {
  return `${n.toLocaleString('tr-TR')} ${word}`;
}
