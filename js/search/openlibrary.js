// Open Library arama adaptörü (yalnızca herkese açık taranmış kitaplar)
import { CONFIG, LANGUAGES, CATEGORIES } from '../config.js';
import { fetchJson, normalizeLang, toArray, stripHtml, HttpError } from '../utils.js';
import { getArchiveItem } from './archive.js';

const FIELDS = 'key,title,author_name,first_publish_year,language,cover_i,ia,ebook_access,public_scan_b,subject';

function escapeQuery(q) {
  return q.replace(/[\\+!(){}[\]^"~*?:/]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function mapOpenLibraryDoc(doc) {
  const workKey = String(doc.key || '').replace('/works/', '');
  const ia = toArray(doc.ia).map(String);
  const langs = toArray(doc.language).map(normalizeLang).filter(Boolean);
  return {
    id: `ol:${workKey}`,
    source: 'ol',
    olKey: workKey,
    iaIds: ia.slice(0, 5),
    iaId: ia[0] || '',
    title: String(doc.title || 'Adsız'),
    authors: toArray(doc.author_name).map(String).slice(0, 3),
    year: Number(doc.first_publish_year) || null,
    language: langs.includes('tr') ? 'tr' : (langs[0] || ''),
    cover: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : (ia[0] ? `https://archive.org/services/img/${encodeURIComponent(ia[0])}` : ''),
    description: '',
    subjects: toArray(doc.subject).map(String).slice(0, 8),
    license: '',
    downloads: 0,
    hasPdf: ia.length > 0,
    pdfUrl: '',
    size: null,
    sourceUrl: `https://openlibrary.org/works/${encodeURIComponent(workKey)}`
  };
}

export async function searchOpenLibrary({ query, page = 1, language, category, yearFrom, yearTo, signal }) {
  const q = escapeQuery(query || '');
  const parts = [];
  if (q) parts.push(q);
  parts.push('ebook_access:public');
  if (category && category !== 'diger') {
    const c = CATEGORIES.find((x) => x.key === category);
    if (c && c.en) parts.push(`subject:${c.en}`);
  }
  if (yearFrom || yearTo) parts.push(`first_publish_year:[${yearFrom || 0} TO ${yearTo || 2100}]`);
  const params = new URLSearchParams();
  params.set('q', parts.join(' '));
  params.set('fields', FIELDS);
  params.set('limit', String(CONFIG.pageSize));
  params.set('page', String(page));
  if (language) {
    const l = LANGUAGES.find((x) => x.code === language);
    params.set('language', l ? l.marc : language);
  }
  if (!q) params.set('sort', 'rating');

  const data = await fetchJson(`https://openlibrary.org/search.json?${params}`, { signal });
  if (!data || !Array.isArray(data.docs)) throw new HttpError(502, 'Open Library beklenmeyen bir yanıt döndürdü');
  const total = Number(data.numFound || data.num_found) || 0;
  return {
    items: data.docs.filter((d) => d && d.key && toArray(d.ia).length).map(mapOpenLibraryDoc),
    total,
    hasMore: page * CONFIG.pageSize < total
  };
}

// Eser ayrıntısı: açıklama + Internet Archive üzerinden okunabilir PDF
export async function getOpenLibraryItem(workKey, { signal, known } = {}) {
  let base = known;
  if (!base) {
    const params = new URLSearchParams({ q: `key:/works/${workKey}`, fields: FIELDS, limit: '1' });
    const data = await fetchJson(`https://openlibrary.org/search.json?${params}`, { signal });
    const doc = data && Array.isArray(data.docs) ? data.docs[0] : null;
    if (!doc) throw new HttpError(404, 'Bu eser Open Library üzerinde bulunamadı');
    base = mapOpenLibraryDoc(doc);
  }
  const book = { ...base };

  try {
    const work = await fetchJson(`https://openlibrary.org/works/${encodeURIComponent(workKey)}.json`, { signal, retries: 0 });
    if (work) {
      const d = typeof work.description === 'string' ? work.description : (work.description && work.description.value) || '';
      book.description = stripHtml(d);
    }
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    // açıklama olmadan devam
  }

  // Herkese açık PDF'i olan ilk Archive kaydını bul
  book.hasPdf = false;
  for (const iaId of (book.iaIds || []).slice(0, 4)) {
    try {
      const item = await getArchiveItem(iaId, { signal });
      if (item.hasPdf) {
        book.iaId = iaId;
        book.pdfUrl = item.pdfUrl;
        book.size = item.size;
        book.hasPdf = true;
        if (!book.description && item.description) book.description = item.description;
        if (item.license) book.license = item.license;
        break;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
    }
  }
  return book;
}
