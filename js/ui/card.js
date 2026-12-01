import { esc, coverGradient, bookLink, sourceShort, langLabel, formatBytes } from '../utils.js';
import { isFavorite, toggleFavorite, getProgress } from '../store/local.js';
import { rememberBook } from '../search/index.js';
import { toast } from './toast.js';

const HEART = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3 5 6.4 5c2 0 3.3 1.1 4.1 2.3h3C14.3 6.1 15.6 5 17.6 5 21 5 22.7 8.4 21.2 11.4 19 15.6 12 20 12 20z" fill="currentColor"/></svg>';
const HEART_O = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3 5 6.4 5c2 0 3.3 1.1 4.1 2.3h3C14.3 6.1 15.6 5 17.6 5 21 5 22.7 8.4 21.2 11.4 19 15.6 12 20 12 20z" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

export function fallbackCover(book) {
  const author = (book.authors && book.authors[0]) || '';
  return `<div class="fallback-cover" style="background:${coverGradient(book.id + book.title)}">
    <strong>${esc(book.title)}</strong>
    <span>${esc(author)}</span>
  </div>`;
}

export function coverHtml(book, { eager = false } = {}) {
  if (book.cover) {
    return `<img src="${esc(book.cover)}" alt="" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" data-fallback="1">`;
  }
  return fallbackCover(book);
}

// Kapak resmi yüklenemezse renkli yedek kapak göster
export function bindCoverFallbacks(root, books) {
  const byId = new Map(books.map((b) => [b.id, b]));
  root.querySelectorAll('img[data-fallback]').forEach((img) => {
    if (img.dataset.bound) return;
    img.dataset.bound = '1';
    const handle = () => {
      const holder = img.closest('[data-id]');
      const book = holder ? byId.get(holder.dataset.id) : null;
      const wrap = img.parentElement;
      if (book && wrap) wrap.innerHTML = fallbackCover(book);
    };
    // Resim bağlanmadan önce yüklenmiş ya da hata vermiş olabilir
    if (img.complete) {
      if (img.naturalWidth <= 2) handle();
      return;
    }
    img.addEventListener('error', handle, { once: true });
    // Open Library bazen 1x1 boş resim döndürür
    img.addEventListener('load', () => { if (img.naturalWidth <= 2) handle(); }, { once: true });
  });
}

export function cardHtml(book) {
  const fav = isFavorite(book.id);
  const progress = getProgress(book.id);
  const pct = progress && progress.total ? Math.min(100, Math.round((progress.page / progress.total) * 100)) : 0;
  const author = (book.authors || []).join(', ');
  const badges = [];
  if (book.hasPdf === true) badges.push('<span class="badge badge--pdf">PDF</span>');
  else if (book.hasPdf === false) badges.push('<span class="badge">HTML/EPUB</span>');
  if (book.year) badges.push(`<span class="badge">${esc(book.year)}</span>`);
  if (book.language) badges.push(`<span class="badge">${esc(langLabel(book.language))}</span>`);
  if (book.size) badges.push(`<span class="badge">${esc(formatBytes(book.size))}</span>`);
  badges.push(`<span class="badge badge--src">${esc(sourceShort(book.source))}</span>`);

  return `<article class="card" data-id="${esc(book.id)}">
    <button class="card__fav${fav ? ' is-on' : ''}" type="button" data-fav="${esc(book.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Favorilerden çıkar' : 'Favorilere ekle'}">${fav ? HEART : HEART_O}</button>
    <a class="card__link" href="${bookLink(book.id)}">
      <div class="card__cover">${coverHtml(book)}</div>
      ${pct ? `<div class="card__progress" title="%${pct} okundu"><span style="width:${pct}%"></span></div>` : ''}
      <div class="card__body">
        <div class="card__title">${esc(book.title)}</div>
        ${author ? `<div class="card__author">${esc(author)}</div>` : ''}
        <div class="card__meta">${badges.join('')}</div>
      </div>
    </a>
  </article>`;
}

export function gridHtml(books) {
  return `<div class="grid">${books.map(cardHtml).join('')}</div>`;
}

// Bir kapsayıcıdaki kartların favori düğmelerini, yedek kapaklarını ve önbelleğe almayı bağlar.
// Dönen kayıt defteri (Map), sonradan appendCards ile genişletilebilir.
export function bindCards(root, books) {
  const registry = new Map();
  books.forEach((b) => { registry.set(b.id, b); rememberBook(b); });
  bindCardRegistry(root, registry);
  return registry;
}

// Sonradan eklenen kartlar için (daha fazla yükle) aynı kayıt defterini genişletir
export function appendCards(gridEl, books, registry) {
  books.forEach((b) => { registry.set(b.id, b); rememberBook(b); });
  gridEl.insertAdjacentHTML('beforeend', books.map(cardHtml).join(''));
  bindCoverFallbacks(gridEl, [...registry.values()]);
}

function bindCardRegistry(root, registry) {
  bindCoverFallbacks(root, [...registry.values()]);
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fav]');
    if (!btn || !root.contains(btn)) return;
    e.preventDefault();
    e.stopPropagation();
    const book = registry.get(btn.dataset.fav);
    if (!book) return;
    const on = toggleFavorite(book);
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Favorilerden çıkar' : 'Favorilere ekle');
    btn.innerHTML = on ? HEART : HEART_O;
    toast(on ? 'Favorilere eklendi' : 'Favorilerden çıkarıldı', on ? 'ok' : 'info', 1800);
  });
}
