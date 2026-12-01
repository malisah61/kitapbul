// Tarayıcı içi PDF okuyucu sayfası
import { CONFIG } from '../config.js';
import { esc, friendlyError, isAbort, bookLink, debounce, formatBytes } from '../utils.js';
import { getBookById } from '../search/index.js';
import { getProgress, saveProgress } from '../store/local.js';
import { PdfReader, describePdfError } from '../reader/pdfReader.js';
import { loadingState, errorState } from '../ui/states.js';
import { toast } from '../ui/toast.js';

const ICON = {
  back: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  minus: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 12h12M12 6v12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  fit: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  full: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

function shellHtml(book) {
  return `<section class="reader" id="reader" aria-label="PDF okuyucu">
    <div class="reader__bar">
      <a class="icon-btn" href="${bookLink(book.id)}" aria-label="Kitap sayfasına dön" title="Geri">${ICON.back}</a>
      <div class="reader__title" title="${esc(book.title)}">${esc(book.title)}</div>
      <div class="reader__group">
        <button class="icon-btn" type="button" data-r="prev" aria-label="Önceki sayfa" title="Önceki sayfa (←)" disabled>${ICON.prev}</button>
        <form class="reader__page" id="pageForm">
          <label for="pageInput" class="visually-hidden">Sayfa numarası</label>
          <input class="input" id="pageInput" type="number" inputmode="numeric" min="1" value="1" disabled>
          <span>/ <span id="pageTotal">–</span></span>
        </form>
        <button class="icon-btn" type="button" data-r="next" aria-label="Sonraki sayfa" title="Sonraki sayfa (→)" disabled>${ICON.next}</button>
      </div>
      <div class="reader__group">
        <button class="icon-btn" type="button" data-r="zoomout" aria-label="Uzaklaştır" title="Uzaklaştır (-)" disabled>${ICON.minus}</button>
        <span class="reader__zoom" id="zoomLabel">–</span>
        <button class="icon-btn" type="button" data-r="zoomin" aria-label="Yakınlaştır" title="Yakınlaştır (+)" disabled>${ICON.plus}</button>
        <button class="icon-btn" type="button" data-r="fit" aria-label="Sığdır" title="Genişliğe / sayfaya sığdır" disabled>${ICON.fit}</button>
        <button class="icon-btn" type="button" data-r="full" aria-label="Tam ekran" title="Tam ekran (F)">${ICON.full}</button>
        <a class="icon-btn" href="${esc(book.pdfUrl)}" target="_blank" rel="noopener noreferrer" download aria-label="İndir" title="İndir">${ICON.download}</a>
      </div>
    </div>
    <div class="reader__progress" aria-hidden="true"><span id="readProgress" style="width:0%"></span></div>
    <div class="reader__stage" id="stage" tabindex="0">
      <div class="reader__canvas-wrap" id="canvasWrap"></div>
      <div class="reader__overlay" id="overlay">${loadingState('PDF açılıyor…')}</div>
    </div>
  </section>`;
}

export function renderReader(view, ctx) {
  const id = decodeURIComponent(ctx.path[1] || '');
  const ctrl = new AbortController();
  const cleanups = [() => ctrl.abort()];
  let reader = null;
  document.body.classList.add('reader-open');
  cleanups.push(() => document.body.classList.remove('reader-open'));

  view.innerHTML = loadingState('Kitap hazırlanıyor…');

  const showFatal = (title, text, book) => {
    const actions = [];
    actions.push('<button class="btn btn--primary" type="button" data-retry>Tekrar dene</button>');
    if (book && book.sourceUrl) actions.push(`<a class="btn" href="${esc(book.sourceUrl)}" target="_blank" rel="noopener noreferrer">Kaynağında aç</a>`);
    if (book && book.pdfUrl) actions.push(`<a class="btn" href="${esc(book.pdfUrl)}" target="_blank" rel="noopener noreferrer" download>PDF'i indir</a>`);
    if (book) actions.push(`<a class="btn btn--ghost" href="#/bildir?kitap=${encodeURIComponent(book.id)}&tur=bozuk-link">Bozuk link bildir</a>`);
    const html = errorState({ title, text, actions: actions.join('') });
    const overlay = view.querySelector('#overlay');
    if (overlay) {
      overlay.hidden = false;
      overlay.innerHTML = html;
    } else {
      view.innerHTML = html;
    }
    const retry = view.querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', () => ctx.rerender());
  };

  (async () => {
    let book;
    try {
      book = await getBookById(id, { signal: ctrl.signal });
    } catch (err) {
      if (isAbort(err) || !view.isConnected) return;
      showFatal('Kitap bulunamadı', friendlyError(err), null);
      return;
    }
    if (!view.isConnected || ctrl.signal.aborted) return;
    if (!book.hasPdf || !book.pdfUrl) {
      showFatal('Bu kitabın açılabilir PDF dosyası yok', 'Kitap sayfasından diğer okuma seçeneklerine bakabilirsin.', book);
      return;
    }
    document.title = `${book.title} — Okuyucu — kitapbul`;
    view.innerHTML = shellHtml(book);

    const $ = (sel) => view.querySelector(sel);
    const stage = $('#stage');
    const overlay = $('#overlay');
    const pageInput = $('#pageInput');
    const pageTotal = $('#pageTotal');
    const zoomLabel = $('#zoomLabel');
    const progressBar = $('#readProgress');
    const readerEl = $('#reader');

    const persist = debounce((page, total) => saveProgress(book, page, total), 400);

    reader = new PdfReader({
      stage,
      canvasWrap: $('#canvasWrap'),
      onPageChange: (page, total) => {
        pageInput.value = String(page);
        pageInput.max = String(total);
        pageTotal.textContent = String(total);
        progressBar.style.width = `${Math.round((page / total) * 100)}%`;
        $('[data-r="prev"]').disabled = page <= 1;
        $('[data-r="next"]').disabled = page >= total;
        persist(page, total);
      },
      onScaleChange: (scale) => { zoomLabel.textContent = `%${Math.round(scale * 100)}`; }
    });
    cleanups.push(() => { if (reader) reader.destroy(); });

    const onProgress = (loaded, total) => {
      const msg = total ? `PDF indiriliyor… %${Math.min(100, Math.round((loaded / total) * 100))}` : `PDF indiriliyor… ${formatBytes(loaded)}`;
      const p = overlay.querySelector('p');
      if (p) p.textContent = msg;
    };

    try {
      try {
        await reader.open(book.pdfUrl, { onProgress });
      } catch (firstErr) {
        // Doğrudan açılamadıysa ve bir aracı sunucu tanımlıysa onunla dene
        const info = describePdfError(firstErr);
        if (CONFIG.corsProxy && info.kind === 'cors' && !ctrl.signal.aborted) {
          await reader.destroy();
          reader = new PdfReader({ stage, canvasWrap: $('#canvasWrap'), onPageChange: reader.onPageChange, onScaleChange: reader.onScaleChange });
          $('#canvasWrap').innerHTML = '';
          $('#canvasWrap').appendChild(reader.canvas);
          await reader.open(`${CONFIG.corsProxy}${encodeURIComponent(book.pdfUrl)}`, { onProgress });
        } else {
          throw firstErr;
        }
      }
      if (ctrl.signal.aborted || !view.isConnected) return;
      const saved = getProgress(book.id);
      const start = saved && saved.page > 1 && saved.page <= reader.total ? saved.page : 1;
      await reader.render(start);
      overlay.hidden = true;
      view.querySelectorAll('.reader__bar [disabled]').forEach((b) => { b.disabled = false; });
      $('[data-r="prev"]').disabled = reader.page <= 1;
      $('[data-r="next"]').disabled = reader.page >= reader.total;
      if (start > 1) toast(`Kaldığın yerden devam: sayfa ${start}`, 'ok', 2600);
      stage.focus({ preventScroll: true });
    } catch (err) {
      if (ctrl.signal.aborted || !view.isConnected) return;
      const info = describePdfError(err);
      showFatal(info.title, info.text, book);
      return;
    }

    /* ---------- Kontroller ---------- */
    const safe = (p) => Promise.resolve(p).catch((err) => toast(`Sayfa çizilemedi: ${err && err.message ? err.message : 'bilinmeyen hata'}`, 'error'));

    view.querySelector('.reader__bar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-r]');
      if (!btn || !reader) return;
      const act = btn.dataset.r;
      if (act === 'prev') safe(reader.prev());
      else if (act === 'next') safe(reader.next());
      else if (act === 'zoomin') safe(reader.zoom(1.2));
      else if (act === 'zoomout') safe(reader.zoom(1 / 1.2));
      else if (act === 'fit') safe(reader.fit(reader.fitMode === 'width' ? 'page' : 'width'));
      else if (act === 'full') toggleFullscreen();
    });

    $('#pageForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const n = parseInt(pageInput.value, 10);
      if (!Number.isFinite(n) || n < 1 || n > reader.total) {
        toast(`1 ile ${reader.total} arasında bir sayfa gir`, 'error');
        pageInput.value = String(reader.page);
        return;
      }
      safe(reader.goTo(n));
      pageInput.blur();
    });
    pageInput.addEventListener('change', () => $('#pageForm').requestSubmit());

    function toggleFullscreen() {
      const doc = document;
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
        return;
      }
      if (readerEl.classList.contains('reader--pseudo-fs')) {
        readerEl.classList.remove('reader--pseudo-fs');
        safe(reader.render());
        return;
      }
      const req = readerEl.requestFullscreen || readerEl.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(readerEl)).catch(() => {
          readerEl.classList.add('reader--pseudo-fs');
          safe(reader.render());
        });
      } else {
        // iPhone Safari öğe tam ekranını desteklemez: CSS ile tam ekran
        readerEl.classList.add('reader--pseudo-fs');
        safe(reader.render());
      }
    }

    const onFsChange = () => safe(reader.render());
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    cleanups.push(() => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    });

    const onKey = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
      if (e.altKey || e.metaKey) return;
      if (e.ctrlKey && e.key !== '+' && e.key !== '-' && e.key !== '=') return;
      switch (e.key) {
        case 'ArrowRight': case 'PageDown': e.preventDefault(); safe(reader.next()); break;
        case 'ArrowLeft': case 'PageUp': e.preventDefault(); safe(reader.prev()); break;
        case 'Home': e.preventDefault(); safe(reader.goTo(1)); break;
        case 'End': e.preventDefault(); safe(reader.goTo(reader.total)); break;
        case '+': case '=': e.preventDefault(); safe(reader.zoom(1.2)); break;
        case '-': e.preventDefault(); safe(reader.zoom(1 / 1.2)); break;
        case 'f': case 'F': toggleFullscreen(); break;
        case 'Escape':
          if (readerEl.classList.contains('reader--pseudo-fs')) { readerEl.classList.remove('reader--pseudo-fs'); safe(reader.render()); }
          break;
        default: break;
      }
    };
    document.addEventListener('keydown', onKey);
    cleanups.push(() => document.removeEventListener('keydown', onKey));

    // Kaydırma hareketiyle sayfa çevirme (yakınlaştırılmamışken)
    let touchStart = null;
    stage.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { touchStart = null; return; }
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (!touchStart || reader.isZoomedIn()) { touchStart = null; return; }
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      const fast = Date.now() - touchStart.t < 600;
      touchStart = null;
      if (fast && Math.abs(dx) > 60 && Math.abs(dy) < 60) {
        safe(dx < 0 ? reader.next() : reader.prev());
      }
    }, { passive: true });

    // Ctrl + tekerlek ile yakınlaştırma
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      safe(reader.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });

    const onResize = debounce(() => { if (reader && reader.fitMode !== 'custom') safe(reader.render()); }, 250);
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));
  })();

  return () => cleanups.forEach((fn) => { try { fn(); } catch (e) { /* temizlik hatası yok sayılır */ } });
}
