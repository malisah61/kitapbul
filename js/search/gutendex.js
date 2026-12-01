// Project Gutenberg (Gutendex API) adaptörü
import { CONFIG, CATEGORIES } from '../config.js';
import { fetchJson, normalizeLang, HttpError } from '../utils.js';

const API = 'https://gutendex.com/books';

function pickFormat(formats, test) {
  const key = Object.keys(formats || {}).find(test);
  return key ? formats[key] : '';
}

export function mapGutendexBook(b) {
  const formats = b.formats || {};
  const pdf = pickFormat(formats, (k) => k.startsWith('application/pdf'));
  const html = pickFormat(formats, (k) => k.startsWith('text/html'));
  const epub = pickFormat(formats, (k) => k.startsWith('application/epub'));
  const cover = pickFormat(formats, (k) => k.startsWith('image/'));
  const langs = (b.languages || []).map(normalizeLang);
  const authors = (b.authors || []).map((a) => {
    const name = String(a.name || '');
    // "Soyad, Ad" biçimini "Ad Soyad" yap
    const parts = name.split(', ');
    return parts.length === 2 ? `${parts[1]} ${parts[0]}` : name;
  }).slice(0, 3);
  return {
    id: `gx:${b.id}`,
    source: 'gx',
    gxId: b.id,
    title: String(b.title || 'Adsız'),
    authors,
    year: null,
    language: langs.includes('tr') ? 'tr' : (langs[0] || ''),
    cover: cover || '',
    description: Array.isArray(b.summaries) && b.summaries[0] ? String(b.summaries[0]) : '',
    subjects: (b.subjects || []).map(String).slice(0, 8),
    license: b.copyright === false ? 'kamu-mali' : '',
    downloads: Number(b.download_count) || 0,
    hasPdf: !!pdf,
    pdfUrl: pdf,
    htmlUrl: html,
    epubUrl: epub,
    size: null,
    sourceUrl: `https://www.gutenberg.org/ebooks/${b.id}`
  };
}

export async function searchGutendex({ query, page = 1, language, category, signal }) {
  const params = new URLSearchParams();
  if (query) params.set('search', query);
  if (language) params.set('languages', language);
  if (category && category !== 'diger') {
    const c = CATEGORIES.find((x) => x.key === category);
    if (c && c.en) params.set('topic', c.en);
  }
  params.set('copyright', 'false');
  if (page > 1) params.set('page', String(page));
  const data = await fetchJson(`${API}?${params}`, { signal, timeout: CONFIG.requestTimeout + 6000 });
  if (!data || !Array.isArray(data.results)) throw new HttpError(502, 'Gutendex beklenmeyen bir yanıt döndürdü');
  return {
    items: data.results.map(mapGutendexBook),
    total: Number(data.count) || 0,
    hasMore: !!data.next
  };
}

export async function getGutendexItem(id, { signal } = {}) {
  const data = await fetchJson(`${API}/${encodeURIComponent(id)}`, { signal, timeout: CONFIG.requestTimeout + 6000 });
  if (!data || !data.id) throw new HttpError(404, 'Bu kitap Gutenberg üzerinde bulunamadı');
  return mapGutendexBook(data);
}
