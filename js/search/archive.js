// Internet Archive arama adaptörü
import { CONFIG, LANGUAGES, CATEGORIES } from '../config.js';
import { fetchJson, normalizeLang, parseYear, toArray, firstOf, stripHtml, HttpError } from '../utils.js';

const SEARCH_URL = 'https://archive.org/advancedsearch.php';
const FIELDS = ['identifier', 'title', 'creator', 'year', 'date', 'language', 'downloads', 'licenseurl', 'subject', 'description'];

// Ödünç verme (kısıtlı) koleksiyonları hariç tutulur
const RESTRICTED = 'NOT collection:(inlibrary OR printdisabled OR lendinglibrary OR internetarchivebooks)';

function escapeQuery(q) {
  return q.replace(/[\\+\-!(){}[\]^"~*?:/]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function mapArchiveDoc(doc) {
  const id = doc.identifier;
  const year = parseYear(firstOf(doc.year)) || parseYear(firstOf(doc.date));
  const creators = toArray(doc.creator).map(String).slice(0, 3);
  return {
    id: `ia:${id}`,
    source: 'ia',
    iaId: id,
    title: String(firstOf(doc.title) || id),
    authors: creators,
    year,
    language: normalizeLang(firstOf(doc.language)),
    cover: `https://archive.org/services/img/${encodeURIComponent(id)}`,
    description: stripHtml(firstOf(doc.description) || ''),
    subjects: toArray(doc.subject).map(String).slice(0, 8),
    license: doc.licenseurl ? String(firstOf(doc.licenseurl)) : '',
    downloads: Number(doc.downloads) || 0,
    hasPdf: true,
    pdfUrl: '',
    size: null,
    sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`
  };
}

export async function searchArchive({ query, page = 1, language, category, yearFrom, yearTo, signal }) {
  const parts = [];
  const q = escapeQuery(query || '');
  parts.push(q ? `(${q})` : '*:*');
  parts.push('mediatype:texts');
  parts.push('format:(PDF OR "Text PDF")');
  parts.push(RESTRICTED);
  if (language) {
    const l = LANGUAGES.find((x) => x.code === language);
    const values = l ? l.ia : [language];
    parts.push(`language:(${values.map((v) => `"${v}"`).join(' OR ')})`);
  }
  if (category && category !== 'diger') {
    const c = CATEGORIES.find((x) => x.key === category);
    if (c && c.en) parts.push(`subject:(${c.en})`);
  }
  if (yearFrom || yearTo) {
    parts.push(`year:[${yearFrom || 0} TO ${yearTo || 2100}]`);
  }
  const params = new URLSearchParams();
  params.set('q', parts.join(' AND '));
  FIELDS.forEach((f) => params.append('fl[]', f));
  params.set('rows', String(CONFIG.pageSize));
  params.set('page', String(page));
  params.set('output', 'json');
  if (!q) params.append('sort[]', 'downloads desc');

  const data = await fetchJson(`${SEARCH_URL}?${params}`, { signal });
  const res = data && data.response;
  if (!res) throw new HttpError(502, 'Internet Archive beklenmeyen bir yanıt döndürdü');
  const docs = Array.isArray(res.docs) ? res.docs : [];
  return {
    items: docs.filter((d) => d && d.identifier).map(mapArchiveDoc),
    total: Number(res.numFound) || 0,
    hasMore: page * CONFIG.pageSize < (Number(res.numFound) || 0)
  };
}

// Bir Internet Archive öğesinin üst verisini ve okunabilir PDF dosyasını bulur
export async function getArchiveItem(identifier, { signal } = {}) {
  const data = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, { signal });
  if (!data || !data.metadata) throw new HttpError(404, 'Bu öğe Internet Archive üzerinde bulunamadı');
  const m = data.metadata;
  const restricted = String(m['access-restricted-item'] || '').toLowerCase() === 'true';
  const files = Array.isArray(data.files) ? data.files : [];
  const pdfs = files.filter((f) => f && typeof f.name === 'string' && /\.pdf$/i.test(f.name) && String(f.private || '') !== 'true');
  const rank = (f) => {
    if (f.format === 'Text PDF') return 0;
    if (f.format === 'Image Container PDF') return 1;
    if (f.format === 'Additional Text PDF') return 2;
    return 3;
  };
  pdfs.sort((a, b) => rank(a) - rank(b) || (Number(a.size) || 0) - (Number(b.size) || 0));
  const pdf = restricted ? null : pdfs[0] || null;
  const book = mapArchiveDoc({
    identifier: identifier,
    title: m.title,
    creator: m.creator,
    year: m.year,
    date: m.date,
    language: m.language,
    licenseurl: m.licenseurl,
    subject: m.subject,
    description: m.description,
    downloads: m.downloads
  });
  book.hasPdf = !!pdf;
  book.restricted = restricted;
  book.pdfUrl = pdf ? `https://archive.org/download/${encodeURIComponent(identifier)}/${pdf.name.split('/').map(encodeURIComponent).join('/')}` : '';
  book.size = pdf && pdf.size ? Number(pdf.size) : null;
  book.publisher = m.publisher ? String(firstOf(m.publisher)) : '';
  book.rights = m.rights ? stripHtml(String(firstOf(m.rights))) : '';
  return book;
}
