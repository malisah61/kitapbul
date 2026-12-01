// Kaynakları birleştiren arama katmanı + kitap önbelleği
import { searchArchive, getArchiveItem } from './archive.js';
import { searchOpenLibrary, getOpenLibraryItem } from './openlibrary.js';
import { searchGutendex, getGutendexItem } from './gutendex.js';
import { searchCommunity, getCommunityItem } from '../store/remote.js';
import { SIZE_FILTERS } from '../config.js';
import { isAbort, HttpError, isHttpUrl } from '../utils.js';

export const ADAPTERS = {
  cm: searchCommunity,
  ol: searchOpenLibrary,
  ia: searchArchive,
  gx: searchGutendex
};

export const DEFAULT_SOURCES = ['cm', 'ol', 'ia', 'gx'];

/* ---------- Kitap önbelleği ---------- */
const CACHE_KEY = 'kitapbul:cache';
const cache = new Map();

(function restore() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (raw) JSON.parse(raw).forEach((b) => { if (b && b.id) cache.set(b.id, b); });
  } catch (e) {
    // önbellek olmadan devam
  }
})();

let persistTimer = null;
function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const items = [...cache.values()].slice(-300);
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(items));
    } catch (e) {
      // depolama dolu: sessizce geç
    }
  }, 400);
}

export function rememberBook(book) {
  if (!book || !book.id) return;
  const prev = cache.get(book.id);
  // Çözümlenmiş (PDF adresi bulunmuş) kaydı daha az bilgili olanla ezme
  if (prev && prev.resolved && !book.resolved) {
    cache.set(book.id, { ...book, ...prev });
  } else {
    cache.set(book.id, prev ? { ...prev, ...book } : book);
  }
  persist();
}

export function getCachedBook(id) {
  return cache.get(id) || null;
}

function bookFromUrl(url) {
  let title = 'PDF belgesi';
  try {
    const u = new URL(url);
    const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
    if (last) title = last.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim() || title;
  } catch (e) {
    title = 'PDF belgesi';
  }
  return {
    id: `url:${url}`,
    source: 'url',
    title,
    authors: [],
    year: null,
    language: '',
    cover: '',
    description: '',
    subjects: [],
    license: '',
    hasPdf: true,
    pdfUrl: url,
    size: null,
    sourceUrl: url,
    resolved: true
  };
}

// Kimlikten kitabı tam bilgisiyle (PDF adresi dahil) getirir
export async function getBookById(id, { signal } = {}) {
  const sep = id.indexOf(':');
  if (sep < 0) throw new HttpError(404, 'Geçersiz kitap bağlantısı');
  const source = id.slice(0, sep);
  const key = id.slice(sep + 1);
  const cached = cache.get(id);
  if (cached && cached.resolved) return cached;

  let book;
  switch (source) {
    case 'ia':
      book = await getArchiveItem(key, { signal });
      break;
    case 'ol':
      book = await getOpenLibraryItem(key, { signal, known: cached && cached.source === 'ol' ? cached : null });
      break;
    case 'gx':
      book = cached && cached.source === 'gx' ? cached : await getGutendexItem(key, { signal });
      break;
    case 'cm':
      book = await getCommunityItem(key, { signal });
      break;
    case 'url':
      if (!isHttpUrl(key)) throw new HttpError(400, 'Geçersiz PDF bağlantısı');
      book = bookFromUrl(key);
      break;
    default:
      throw new HttpError(404, 'Bilinmeyen kaynak');
  }
  book = { ...book, resolved: true };
  rememberBook(book);
  return book;
}

/* ---------- Çok kaynaklı arama oturumu ---------- */
function dedupeKey(b) {
  return b.iaId ? `ia:${b.iaId}` : b.id;
}

function passesClientFilters(b, f) {
  if (f.language && b.language && b.language !== f.language) return false;
  if (f.yearFrom || f.yearTo) {
    if (!b.year) return false;
    if (f.yearFrom && b.year < f.yearFrom) return false;
    if (f.yearTo && b.year > f.yearTo) return false;
  }
  if (f.size) {
    const s = SIZE_FILTERS.find((x) => x.key === f.size);
    if (s && b.size && (b.size < s.min || b.size >= s.max)) return false;
  }
  if (f.pdfOnly && b.hasPdf === false) return false;
  return true;
}

export function sortBooks(list, sort) {
  const arr = [...list];
  const collator = new Intl.Collator('tr', { sensitivity: 'base' });
  switch (sort) {
    case 'yeni': return arr.sort((a, b) => (b.year || -Infinity) - (a.year || -Infinity));
    case 'eski': return arr.sort((a, b) => (a.year || Infinity) - (b.year || Infinity));
    case 'baslik': return arr.sort((a, b) => collator.compare(a.title, b.title));
    case 'populer': return arr.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    default: return arr;
  }
}

export class SearchSession {
  constructor(filters) {
    this.filters = filters;
    this.sources = (filters.sources && filters.sources.length ? filters.sources : DEFAULT_SOURCES).filter((s) => ADAPTERS[s]);
    this.state = {};
    this.sources.forEach((s) => { this.state[s] = { page: 0, hasMore: true, total: 0, error: null, loading: false }; });
    this.items = [];
    this.seen = new Set();
    this.controller = new AbortController();
  }

  get hasMore() {
    return this.sources.some((s) => this.state[s].hasMore && !this.state[s].error);
  }

  get total() {
    return this.sources.reduce((sum, s) => sum + (this.state[s].total || 0), 0);
  }

  abort() {
    this.controller.abort();
  }

  // Bir sonraki sayfayı tüm kaynaklardan yükler, yeni eklenenleri döndürür
  async next() {
    const active = this.sources.filter((s) => this.state[s].hasMore && !this.state[s].error);
    const results = await Promise.allSettled(active.map(async (s) => {
      const st = this.state[s];
      st.loading = true;
      try {
        const page = st.page + 1;
        const res = await ADAPTERS[s]({ ...this.filters, page, signal: this.controller.signal });
        st.page = page;
        st.total = res.total;
        st.hasMore = res.hasMore && res.items.length > 0;
        return { source: s, items: res.items };
      } catch (err) {
        if (!isAbort(err)) st.error = err;
        throw err;
      } finally {
        st.loading = false;
      }
    }));
    if (this.controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');

    // Kaynaklar arasında sırayla harmanla (topluluk önce)
    const lists = results.filter((r) => r.status === 'fulfilled').map((r) => r.value.items);
    const merged = [];
    const max = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < max; i++) {
      lists.forEach((l) => { if (l[i]) merged.push(l[i]); });
    }
    const fresh = [];
    merged.forEach((b) => {
      const k = dedupeKey(b);
      if (this.seen.has(k)) return;
      this.seen.add(k);
      if (!passesClientFilters(b, this.filters)) return;
      fresh.push(b);
    });
    this.items.push(...fresh);
    const allFailed = active.length > 0 && results.every((r) => r.status === 'rejected');
    return { fresh, allFailed, errors: results.filter((r) => r.status === 'rejected').map((r) => r.reason) };
  }
}
