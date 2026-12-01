// Tarayıcıda saklanan veriler: favoriler, okuma listesi, okuma ilerlemesi.
// localStorage kapalıysa (gizli mod vb.) bellekte tutulur, uygulama çökmez.

const KEYS = {
  favs: 'kitapbul:favs',
  list: 'kitapbul:list',
  progress: 'kitapbul:progress'
};

const memory = new Map();
const listeners = new Set();

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return memory.has(key) ? memory.get(key) : fallback;
    return JSON.parse(raw);
  } catch (e) {
    return memory.has(key) ? memory.get(key) : fallback;
  }
}

function write(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // depolama dolu veya kapalı: bellekte kalır
  }
  listeners.forEach((fn) => { try { fn(key); } catch (err) { /* dinleyici hatası uygulamayı durdurmasın */ } });
}

export function onStoreChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Saklanacak kitap özeti (gereksiz alanlar olmadan)
export function snapshot(book) {
  return {
    id: book.id,
    source: book.source,
    title: book.title,
    authors: book.authors || [],
    cover: book.cover || '',
    year: book.year || null,
    language: book.language || '',
    hasPdf: book.hasPdf,
    size: book.size || null,
    pdfUrl: book.pdfUrl || '',
    sourceUrl: book.sourceUrl || ''
  };
}

/* ---------- Favoriler ---------- */
export function getFavorites() {
  const v = read(KEYS.favs, []);
  return Array.isArray(v) ? v : [];
}

export function isFavorite(id) {
  return getFavorites().some((b) => b.id === id);
}

export function toggleFavorite(book) {
  const favs = getFavorites();
  const idx = favs.findIndex((b) => b.id === book.id);
  if (idx >= 0) {
    favs.splice(idx, 1);
    write(KEYS.favs, favs);
    return false;
  }
  favs.unshift({ ...snapshot(book), addedAt: Date.now() });
  write(KEYS.favs, favs);
  return true;
}

export function removeFavorite(id) {
  write(KEYS.favs, getFavorites().filter((b) => b.id !== id));
}

/* ---------- Okuma listesi ---------- */
export function getReadingList() {
  const v = read(KEYS.list, []);
  return Array.isArray(v) ? v : [];
}

export function inReadingList(id) {
  return getReadingList().some((b) => b.id === id);
}

export function toggleReadingList(book) {
  const list = getReadingList();
  const idx = list.findIndex((b) => b.id === book.id);
  if (idx >= 0) {
    list.splice(idx, 1);
    write(KEYS.list, list);
    return false;
  }
  list.push({ ...snapshot(book), addedAt: Date.now(), done: false });
  write(KEYS.list, list);
  return true;
}

export function setReadingDone(id, done) {
  const list = getReadingList().map((b) => (b.id === id ? { ...b, done: !!done } : b));
  write(KEYS.list, list);
}

export function moveInReadingList(id, dir) {
  const list = getReadingList();
  const i = list.findIndex((b) => b.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  write(KEYS.list, list);
}

export function removeFromReadingList(id) {
  write(KEYS.list, getReadingList().filter((b) => b.id !== id));
}

/* ---------- Okuma ilerlemesi ---------- */
function getProgressMap() {
  const v = read(KEYS.progress, {});
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

export function getProgress(id) {
  return getProgressMap()[id] || null;
}

export function saveProgress(book, page, total) {
  const map = getProgressMap();
  map[book.id] = { page, total, updatedAt: Date.now(), book: snapshot(book) };
  // En fazla 200 kayıt tut
  const entries = Object.entries(map).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 200);
  write(KEYS.progress, Object.fromEntries(entries));
}

export function getRecentReads(limit = 50) {
  return Object.values(getProgressMap())
    .filter((p) => p && p.book)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
}

export function removeProgress(id) {
  const map = getProgressMap();
  delete map[id];
  write(KEYS.progress, map);
}

/* ---------- Yedekleme ---------- */
export function exportData() {
  return {
    app: 'kitapbul',
    version: 1,
    exportedAt: new Date().toISOString(),
    favorites: getFavorites(),
    readingList: getReadingList(),
    progress: getProgressMap()
  };
}

export function importData(data) {
  if (!data || data.app !== 'kitapbul') throw new Error('Bu dosya bir kitapbul yedeği değil.');
  const mergeById = (current, incoming) => {
    const map = new Map(current.map((b) => [b.id, b]));
    (Array.isArray(incoming) ? incoming : []).forEach((b) => {
      if (b && typeof b.id === 'string' && typeof b.title === 'string' && !map.has(b.id)) map.set(b.id, b);
    });
    return [...map.values()];
  };
  write(KEYS.favs, mergeById(getFavorites(), data.favorites));
  write(KEYS.list, mergeById(getReadingList(), data.readingList));
  const prog = getProgressMap();
  if (data.progress && typeof data.progress === 'object') {
    Object.entries(data.progress).forEach(([id, p]) => {
      if (p && p.book && (!prog[id] || prog[id].updatedAt < p.updatedAt)) prog[id] = p;
    });
  }
  write(KEYS.progress, prog);
}
