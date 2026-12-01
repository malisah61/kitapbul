// Topluluk veritabanı (Supabase REST API). SDK yerine doğrudan fetch kullanılır.
import { CONFIG } from '../config.js';
import { fetchJson, HttpError, TimeoutError, normalizeLang } from '../utils.js';

const REST = `${CONFIG.supabaseUrl}/rest/v1`;
const COLUMNS = 'id,title,author,description,cover_url,pdf_url,source_url,category,tags,language,year,license,submitter_name,file_size,created_at';

function headers(extra = {}) {
  return {
    apikey: CONFIG.supabaseKey,
    Authorization: `Bearer ${CONFIG.supabaseKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

export function isRemoteConfigured() {
  return !!(CONFIG.supabaseUrl && CONFIG.supabaseKey);
}

export function mapCommunityRow(row) {
  return {
    id: `cm:${row.id}`,
    source: 'cm',
    cmId: row.id,
    title: row.title,
    authors: row.author ? [row.author] : [],
    year: row.year || null,
    language: normalizeLang(row.language) || row.language || '',
    cover: row.cover_url || '',
    description: row.description || '',
    subjects: Array.isArray(row.tags) ? row.tags : [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    category: row.category || 'diger',
    license: row.license || '',
    downloads: 0,
    hasPdf: true,
    pdfUrl: row.pdf_url,
    size: row.file_size || null,
    sourceUrl: row.source_url || '',
    submitter: row.submitter_name || '',
    createdAt: row.created_at
  };
}

// PostgREST "or" filtresini bozabilecek karakterleri temizler
function cleanTerm(q) {
  return String(q || '').replace(/[,()*%\\:."']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export async function searchCommunity({ query, page = 1, language, category, yearFrom, yearTo, signal, limit = CONFIG.pageSize }) {
  if (!isRemoteConfigured()) return { items: [], total: 0, hasMore: false };
  const params = new URLSearchParams();
  params.set('select', COLUMNS);
  params.set('order', 'created_at.desc');
  params.set('limit', String(limit));
  params.set('offset', String((page - 1) * limit));
  const term = cleanTerm(query);
  if (term) {
    const like = `*${term}*`;
    params.set('or', `(title.ilike.${like},author.ilike.${like},description.ilike.${like})`);
  }
  if (language) params.set('language', `eq.${language}`);
  if (category) params.set('category', `eq.${category}`);
  if (yearFrom) params.append('year', `gte.${yearFrom}`);
  if (yearTo) params.append('year', `lte.${yearTo}`);

  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, CONFIG.requestTimeout);
  const onAbort = () => ctrl.abort();
  if (signal) signal.addEventListener('abort', onAbort, { once: true });
  let res;
  try {
    res = await fetch(`${REST}/books?${params}`, { headers: headers({ Prefer: 'count=exact' }), signal: ctrl.signal });
  } catch (e) {
    if (timedOut) throw new TimeoutError();
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch (e) { msg = ''; }
    throw new HttpError(res.status, msg || 'Topluluk veritabanına ulaşılamadı');
  }
  const rows = await res.json();
  const range = res.headers.get('content-range') || '';
  const total = Number(range.split('/')[1]) || rows.length;
  return {
    items: (Array.isArray(rows) ? rows : []).map(mapCommunityRow),
    total,
    hasMore: page * limit < total
  };
}

export async function getCommunityItem(uuid, { signal } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(uuid)) throw new HttpError(404, 'Geçersiz kayıt numarası');
  const params = new URLSearchParams({ select: COLUMNS, id: `eq.${uuid}`, limit: '1' });
  const rows = await fetchJson(`${REST}/books?${params}`, { signal, headers: headers() });
  if (!Array.isArray(rows) || !rows[0]) throw new HttpError(404, 'Bu paylaşım bulunamadı ya da kaldırılmış');
  return mapCommunityRow(rows[0]);
}

export async function findCommunityByPdfUrl(pdfUrl, { signal } = {}) {
  const params = new URLSearchParams({ select: 'id,title', pdf_url: `eq.${pdfUrl}`, limit: '1' });
  const rows = await fetchJson(`${REST}/books?${params}`, { signal, headers: headers(), retries: 0 });
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

export async function addCommunityBook(data) {
  const rows = await fetchJson(`${REST}/books`, {
    method: 'POST',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify(data),
    retries: 0
  });
  if (!Array.isArray(rows) || !rows[0]) throw new Error('Kayıt oluşturulamadı');
  return mapCommunityRow(rows[0]);
}

export async function sendReport({ bookId = null, targetRef = '', kind, message = '', email = '' }) {
  await fetchJson(`${REST}/reports`, {
    method: 'POST',
    headers: headers({ Prefer: 'return=minimal' }),
    body: JSON.stringify({
      book_id: bookId,
      target_ref: targetRef || null,
      kind,
      message: message || null,
      contact_email: email || null
    }),
    retries: 0
  });
  return true;
}
