// Kitap ayrıntı sayfası
import { esc, friendlyError, isAbort, formatBytes, langLabel, categoryLabel, licenseLabel, sourceLabel, readerLink, bookLink, absoluteLink, copyText, truncate } from '../utils.js';
import { getBookById, getCachedBook } from '../search/index.js';
import { isFavorite, toggleFavorite, inReadingList, toggleReadingList, getProgress } from '../store/local.js';
import { coverHtml, bindCoverFallbacks } from '../ui/card.js';
import { loadingState, errorState } from '../ui/states.js';
import { toast } from '../ui/toast.js';

export async function shareBook(book) {
  const url = absoluteLink(bookLink(book.id));
  const title = `${book.title} — kitapbul`;
  if (navigator.share) {
    try {
      await navigator.share({ title, text: book.title, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  const ok = await copyText(url);
  toast(ok ? 'Bağlantı kopyalandı' : 'Bağlantı kopyalanamadı', ok ? 'ok' : 'error');
}

function licenseText(book) {
  if (!book.license) return '';
  if (/^https?:\/\//.test(book.license)) {
    return `<a href="${esc(book.license)}" target="_blank" rel="noopener noreferrer">${esc(book.license.replace(/^https?:\/\//, ''))}</a>`;
  }
  return esc(licenseLabel(book.license));
}

function detailHtml(book, resolving) {
  const progress = getProgress(book.id);
  const fav = isFavorite(book.id);
  const listed = inReadingList(book.id);
  const meta = [];
  meta.push(['Kaynak', book.sourceUrl ? `<a href="${esc(book.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel(book.source))}</a>` : esc(sourceLabel(book.source))]);
  if (book.year) meta.push(['Yıl', esc(book.year)]);
  if (book.language) meta.push(['Dil', esc(langLabel(book.language))]);
  if (book.category) meta.push(['Kategori', esc(categoryLabel(book.category))]);
  if (book.size) meta.push(['Dosya boyutu', esc(formatBytes(book.size))]);
  if (book.publisher) meta.push(['Yayıncı', esc(book.publisher)]);
  const lic = licenseText(book);
  if (lic) meta.push(['Lisans', lic]);
  if (book.submitter) meta.push(['Paylaşan', esc(book.submitter)]);

  let readArea = '';
  if (resolving) {
    readArea = `<button class="btn btn--primary" type="button" disabled>PDF kontrol ediliyor…</button>`;
  } else if (book.hasPdf && book.pdfUrl) {
    readArea = `<a class="btn btn--primary" href="${readerLink(book.id)}">${progress ? `Okumaya devam et (s. ${progress.page})` : 'Tarayıcıda oku'}</a>
      <a class="btn" href="${esc(book.pdfUrl)}" target="_blank" rel="noopener noreferrer" download>İndir</a>`;
  } else if (book.htmlUrl || book.epubUrl) {
    readArea = `${book.htmlUrl ? `<a class="btn btn--primary" href="${esc(book.htmlUrl)}" target="_blank" rel="noopener noreferrer">Kaynağında oku (HTML)</a>` : ''}
      ${book.epubUrl ? `<a class="btn" href="${esc(book.epubUrl)}" target="_blank" rel="noopener noreferrer">EPUB indir</a>` : ''}`;
  } else if (book.sourceUrl) {
    readArea = `<a class="btn btn--primary" href="${esc(book.sourceUrl)}" target="_blank" rel="noopener noreferrer">Kaynağında aç</a>`;
  }

  let notice = '';
  if (!resolving && book.restricted) {
    notice = '<p class="notice">Bu öğe kaynakta ödünç verme kısıtlıdır; kitapbul yalnızca serbest erişimli dosyaları açar.</p>';
  } else if (!resolving && !book.hasPdf) {
    notice = '<p class="notice">Bu kitabın serbest erişimli bir PDF dosyası bulunamadı. Varsa diğer biçimlerini kaynağında okuyabilirsin.</p>';
  }

  const tags = (book.tags && book.tags.length ? book.tags : book.subjects || []).slice(0, 8);
  const reportHref = `#/bildir?kitap=${encodeURIComponent(book.id)}`;

  return `<article class="detail" data-id="${esc(book.id)}">
    <div class="detail__cover">${coverHtml(book, { eager: true })}</div>
    <div>
      <h1>${esc(book.title)}</h1>
      ${book.authors && book.authors.length ? `<p class="detail__author">${esc(book.authors.join(', '))}</p>` : ''}
      <div class="actions">${readArea}</div>
      ${notice}
      <div class="actions">
        <button class="btn btn--sm${fav ? ' is-on' : ''}" type="button" data-act="fav" aria-pressed="${fav}">${fav ? '♥ Favorilerde' : '♡ Favorilere ekle'}</button>
        <button class="btn btn--sm${listed ? ' is-on' : ''}" type="button" data-act="list" aria-pressed="${listed}">${listed ? '✓ Okuma listemde' : '+ Okuma listesine ekle'}</button>
        <button class="btn btn--sm" type="button" data-act="share">Bağlantıyı paylaş</button>
      </div>
      <dl class="meta-list">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
      ${book.description ? `<h2>Açıklama</h2><p class="detail__desc">${esc(truncate(book.description, 2500))}</p>` : ''}
      ${tags.length ? `<div class="tags">${tags.map((t) => `<a class="chip" href="#/ara?q=${encodeURIComponent(t)}">${esc(t)}</a>`).join('')}</div>` : ''}
      <div class="actions" style="margin-top:24px">
        <a class="btn btn--sm btn--ghost" href="${reportHref}&tur=bozuk-link">Bozuk bağlantı bildir</a>
        <a class="btn btn--sm btn--ghost btn--danger" href="${reportHref}&tur=telif-dmca">Telif / kaldırma talebi</a>
      </div>
    </div>
  </article>`;
}

export function renderDetail(view, ctx) {
  const id = decodeURIComponent(ctx.path[1] || '');
  const ctrl = new AbortController();
  let current = null;

  const paint = (book, resolving) => {
    current = book;
    view.innerHTML = `<p><a href="#/" data-back>← Geri</a></p>${detailHtml(book, resolving)}`;
    document.title = `${book.title} — kitapbul`;
    bindCoverFallbacks(view, [book]);
    view.querySelector('[data-back]').addEventListener('click', (e) => {
      e.preventDefault();
      if (history.length > 1) history.back(); else location.hash = '#/';
    });
  };

  const onClick = async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || !current) return;
    if (btn.dataset.act === 'fav') {
      const on = toggleFavorite(current);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? '♥ Favorilerde' : '♡ Favorilere ekle';
      toast(on ? 'Favorilere eklendi' : 'Favorilerden çıkarıldı', on ? 'ok' : 'info', 1800);
    } else if (btn.dataset.act === 'list') {
      const on = toggleReadingList(current);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? '✓ Okuma listemde' : '+ Okuma listesine ekle';
      toast(on ? 'Okuma listesine eklendi' : 'Okuma listesinden çıkarıldı', on ? 'ok' : 'info', 1800);
    } else if (btn.dataset.act === 'share') {
      await shareBook(current);
    }
  };
  view.addEventListener('click', onClick);

  const cached = getCachedBook(id);
  if (cached && !cached.resolved) paint(cached, true);
  else if (!cached) view.innerHTML = loadingState('Kitap bilgileri getiriliyor…');

  getBookById(id, { signal: ctrl.signal })
    .then((book) => { if (view.isConnected) paint(book, false); })
    .catch((err) => {
      if (isAbort(err) || !view.isConnected) return;
      if (cached) {
        paint({ ...cached, hasPdf: cached.source === 'cm' || cached.source === 'gx' ? cached.hasPdf : false }, false);
        toast(`PDF bilgisi alınamadı: ${friendlyError(err)}`, 'error', 4500);
        return;
      }
      view.innerHTML = errorState({
        title: 'Kitap açılamadı',
        text: friendlyError(err),
        actions: '<button class="btn btn--primary" type="button" data-retry>Tekrar dene</button><a class="btn" href="#/">Aramaya dön</a>'
      });
      view.querySelector('[data-retry]').addEventListener('click', () => ctx.rerender());
    });

  return () => {
    ctrl.abort();
    view.removeEventListener('click', onClick);
  };
}
