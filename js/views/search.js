// Ana sayfa + arama sonuçları
import { CATEGORIES, LANGUAGES, SIZE_FILTERS, SORTS, SOURCES } from '../config.js';
import { esc, friendlyError, isAbort, isHttpUrl, readerLink, sourceShort, plural } from '../utils.js';
import { SearchSession, DEFAULT_SOURCES, sortBooks } from '../search/index.js';
import { searchCommunity } from '../store/remote.js';
import { getRecentReads } from '../store/local.js';
import { cardHtml, bindCards, appendCards } from '../ui/card.js';
import { emptyState, errorState, skeletonGrid } from '../ui/states.js';
import { toast } from '../ui/toast.js';

const SUGGESTIONS = ['Nutuk', 'Ömer Seyfettin', 'Sherlock Holmes', 'Shakespeare', 'Mesnevi', 'Darwin', 'Dostoyevski', 'matematik'];

const FILTER_KEY = 'kitapbul:filtersOpen';

export function readFilters(query) {
  const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
  const sources = (query.get('kaynak') || '').split(',').filter((s) => DEFAULT_SOURCES.includes(s));
  return {
    query: (query.get('q') || '').trim(),
    language: query.get('dil') || '',
    category: query.get('kat') || '',
    yearFrom: num(query.get('yil1')),
    yearTo: num(query.get('yil2')),
    size: query.get('boyut') || '',
    sort: query.get('sirala') || 'alaka',
    pdfOnly: query.get('pdf') === '1',
    sources: sources.length ? sources : [...DEFAULT_SOURCES]
  };
}

export function filtersToHash(f) {
  const p = new URLSearchParams();
  if (f.query) p.set('q', f.query);
  if (f.language) p.set('dil', f.language);
  if (f.category) p.set('kat', f.category);
  if (f.yearFrom) p.set('yil1', String(f.yearFrom));
  if (f.yearTo) p.set('yil2', String(f.yearTo));
  if (f.size) p.set('boyut', f.size);
  if (f.sort && f.sort !== 'alaka') p.set('sirala', f.sort);
  if (f.pdfOnly) p.set('pdf', '1');
  if (f.sources && f.sources.length && f.sources.length !== DEFAULT_SOURCES.length) p.set('kaynak', f.sources.join(','));
  const s = p.toString();
  return s ? `#/ara?${s}` : '#/';
}

function hasActiveSearch(f) {
  return !!(f.query || f.category || f.language || f.yearFrom || f.yearTo);
}

function searchBarHtml(f) {
  return `<form class="searchbar" id="searchForm" role="search">
    <label for="q" class="visually-hidden">Kitap, yazar veya konu ara</label>
    <input id="q" name="q" type="search" placeholder="Kitap, yazar veya konu ara…" value="${esc(f.query)}" autocomplete="off" enterkeyhint="search">
    <button class="btn btn--primary" type="submit">Ara</button>
  </form>`;
}

function filtersHtml(f) {
  const opt = (value, label, current) => `<option value="${esc(value)}"${String(current) === String(value) ? ' selected' : ''}>${esc(label)}</option>`;
  return `<form class="filters" id="filtersForm">
    <div class="field">
      <label for="fCat">Kategori</label>
      <select id="fCat" name="kat" class="select">
        ${opt('', 'Tümü', f.category)}
        ${CATEGORIES.map((c) => opt(c.key, c.label, f.category)).join('')}
      </select>
    </div>
    <div class="field">
      <label for="fLang">Dil</label>
      <select id="fLang" name="dil" class="select">
        ${opt('', 'Tümü', f.language)}
        ${LANGUAGES.map((l) => opt(l.code, l.label, f.language)).join('')}
      </select>
    </div>
    <div class="field">
      <span class="label" id="yearLabel">Yıl aralığı</span>
      <div class="year-range" role="group" aria-labelledby="yearLabel">
        <input class="input" name="yil1" type="number" inputmode="numeric" min="0" max="2100" placeholder="En eski" value="${esc(f.yearFrom || '')}" aria-label="Başlangıç yılı">
        <span aria-hidden="true">–</span>
        <input class="input" name="yil2" type="number" inputmode="numeric" min="0" max="2100" placeholder="En yeni" value="${esc(f.yearTo || '')}" aria-label="Bitiş yılı">
      </div>
    </div>
    <div class="field">
      <label for="fSize">Dosya boyutu</label>
      <select id="fSize" name="boyut" class="select">
        ${SIZE_FILTERS.map((s) => opt(s.key, s.label, f.size)).join('')}
      </select>
      <small>Boyutu bilinmeyen kayıtlar da gösterilir.</small>
    </div>
    <fieldset class="span-all">
      <legend>Kaynaklar</legend>
      <div class="source-list">
        ${DEFAULT_SOURCES.map((s) => `<label class="checkbox"><input type="checkbox" name="kaynak" value="${s}"${f.sources.includes(s) ? ' checked' : ''}> ${esc(SOURCES[s].label)}</label>`).join('')}
      </div>
    </fieldset>
    <label class="checkbox span-all"><input type="checkbox" name="pdf" value="1"${f.pdfOnly ? ' checked' : ''}> Yalnızca PDF olarak okunabilenleri göster</label>
    <div class="row span-all">
      <button class="btn btn--primary" type="submit">Filtreleri uygula</button>
      <button class="btn btn--ghost" type="button" id="clearFilters">Temizle</button>
    </div>
  </form>`;
}

function homeHtml(f) {
  const recent = getRecentReads(6);
  return `<section class="hero">
      <h1>Açık erişimli kitapları bul, hemen oku</h1>
      <p>Internet Archive, Open Library, Project Gutenberg ve topluluk paylaşımlarında telifsiz PDF'leri ara; indirmeden tarayıcında oku.</p>
      ${searchBarHtml(f)}
      <div class="chips" aria-label="Örnek aramalar">
        ${SUGGESTIONS.map((s) => `<button class="chip" type="button" data-suggest="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>
    </section>

    ${recent.length ? `<section class="section" aria-labelledby="contTitle">
      <div class="section__head"><h2 id="contTitle">Okumaya devam et</h2><a href="#/koleksiyon">Tümü</a></div>
      <div class="grid" id="recentGrid">${recent.map((r) => cardHtml(r.book)).join('')}</div>
    </section>` : ''}

    <section class="section" aria-labelledby="catTitle">
      <div class="section__head"><h2 id="catTitle">Kategorilere göz at</h2></div>
      <div class="chips" style="justify-content:flex-start">
        ${CATEGORIES.filter((c) => c.key !== 'diger').map((c) => `<a class="chip" href="#/ara?kat=${c.key}">${esc(c.label)}</a>`).join('')}
      </div>
    </section>

    <section class="section" aria-labelledby="cmTitle">
      <div class="section__head"><h2 id="cmTitle">Toplulukta son paylaşılanlar</h2><a href="#/topluluk">Tümü</a></div>
      <div id="communityLatest">${skeletonGrid(4)}</div>
    </section>

    <section class="section panel" aria-labelledby="urlTitle">
      <h2 id="urlTitle">Elinde bir PDF bağlantısı mı var?</h2>
      <p class="toolbar__info">Herhangi bir açık PDF bağlantısını yapıştır, kitapbul okuyucusunda aç.</p>
      <form class="row" id="urlForm">
        <label for="pdfUrl" class="visually-hidden">PDF bağlantısı</label>
        <input class="input" id="pdfUrl" type="url" inputmode="url" placeholder="https://…/kitap.pdf" style="flex:1;min-width:200px" required>
        <button class="btn" type="submit">Okuyucuda aç</button>
      </form>
    </section>`;
}

function resultsHtml(f, filtersOpen) {
  const activeCount = [f.category, f.language, f.yearFrom, f.yearTo, f.size, f.pdfOnly, f.sources.length !== DEFAULT_SOURCES.length].filter(Boolean).length;
  return `<div class="page-head">${searchBarHtml(f)}</div>
    <div class="toolbar">
      <span class="toolbar__info" id="resultInfo" aria-live="polite">Aranıyor…</span>
      <div class="row">
        <button class="btn btn--sm${filtersOpen ? ' is-on' : ''}" type="button" id="toggleFilters" aria-expanded="${filtersOpen}" aria-controls="filtersWrap">Filtreler${activeCount ? ` (${activeCount})` : ''}</button>
        <label for="sortSel" class="visually-hidden">Sırala</label>
        <select id="sortSel" class="select" style="min-height:34px;padding:4px 10px;width:auto">
          ${SORTS.map((s) => `<option value="${s.key}"${f.sort === s.key ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div id="filtersWrap"${filtersOpen ? '' : ' hidden'}>${filtersHtml(f)}</div>
    <div class="source-status" id="sourceStatus"></div>
    <div id="results">${skeletonGrid(8)}</div>
    <div class="row" style="justify-content:center;margin-top:20px">
      <button class="btn" type="button" id="moreBtn" hidden>Daha fazla yükle</button>
    </div>
    <div id="sentinel" aria-hidden="true" style="height:1px"></div>`;
}

export function renderSearch(view, ctx) {
  const f = readFilters(ctx.query);
  const cleanups = [];
  let filtersOpen = false;
  try { filtersOpen = sessionStorage.getItem(FILTER_KEY) === '1'; } catch (e) { filtersOpen = false; }

  const isResults = ctx.path[0] === 'ara' && hasActiveSearch(f);
  view.innerHTML = isResults ? resultsHtml(f, filtersOpen) : homeHtml(f);

  const go = (filters) => { location.hash = filtersToHash(filters); };

  view.querySelector('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = view.querySelector('#q').value.trim();
    if (!q && !isResults) {
      view.querySelector('#q').focus();
      toast('Aramak için bir kelime yaz', 'info', 2000);
      return;
    }
    go({ ...f, query: q });
  });

  if (!isResults) {
    view.querySelectorAll('[data-suggest]').forEach((b) => b.addEventListener('click', () => go({ ...f, query: b.dataset.suggest })));

    view.querySelector('#urlForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const url = view.querySelector('#pdfUrl').value.trim();
      if (!isHttpUrl(url)) { toast('Geçerli bir http(s) bağlantısı gir', 'error'); return; }
      location.hash = readerLink(`url:${url}`);
    });

    const recentGrid = view.querySelector('#recentGrid');
    if (recentGrid) bindCards(recentGrid, getRecentReads(6).map((r) => r.book));

    const latest = view.querySelector('#communityLatest');
    const ctrl = new AbortController();
    cleanups.push(() => ctrl.abort());
    searchCommunity({ query: '', page: 1, limit: 8, signal: ctrl.signal })
      .then((res) => {
        if (!latest.isConnected) return;
        if (!res.items.length) {
          latest.innerHTML = emptyState({ icon: '✨', title: 'Henüz paylaşım yok', text: 'Telifsiz bir PDF biliyorsan ilk paylaşan sen ol.', actions: '<a class="btn btn--primary" href="#/ekle">PDF paylaş</a>' });
          return;
        }
        latest.innerHTML = `<div class="grid">${res.items.map(cardHtml).join('')}</div>`;
        bindCards(latest, res.items);
      })
      .catch((err) => {
        if (isAbort(err) || !latest.isConnected) return;
        latest.innerHTML = errorState({ title: 'Topluluk listesi yüklenemedi', text: friendlyError(err) });
      });
    return () => cleanups.forEach((fn) => fn());
  }

  /* ---------- Sonuç sayfası ---------- */
  const resultsEl = view.querySelector('#results');
  const info = view.querySelector('#resultInfo');
  const statusEl = view.querySelector('#sourceStatus');
  const moreBtn = view.querySelector('#moreBtn');
  const filtersWrap = view.querySelector('#filtersWrap');
  const toggleBtn = view.querySelector('#toggleFilters');

  toggleBtn.addEventListener('click', () => {
    const open = filtersWrap.hidden;
    filtersWrap.hidden = !open;
    toggleBtn.classList.toggle('is-on', open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    try { sessionStorage.setItem(FILTER_KEY, open ? '1' : '0'); } catch (e) { /* yok say */ }
  });

  const filtersForm = view.querySelector('#filtersForm');
  filtersForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(filtersForm);
    const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
    let y1 = num(fd.get('yil1'));
    let y2 = num(fd.get('yil2'));
    if (y1 && y2 && y1 > y2) [y1, y2] = [y2, y1];
    const sources = fd.getAll('kaynak').map(String);
    if (!sources.length) { toast('En az bir kaynak seçmelisin', 'error'); return; }
    go({
      ...f,
      category: String(fd.get('kat') || ''),
      language: String(fd.get('dil') || ''),
      yearFrom: y1,
      yearTo: y2,
      size: String(fd.get('boyut') || ''),
      pdfOnly: fd.get('pdf') === '1',
      sources
    });
  });
  view.querySelector('#clearFilters').addEventListener('click', () => go({ query: f.query, sort: f.sort, sources: [...DEFAULT_SOURCES] }));
  view.querySelector('#sortSel').addEventListener('change', (e) => go({ ...f, sort: e.target.value }));

  const session = new SearchSession(f);
  cleanups.push(() => session.abort());
  let registry = null;
  let loading = false;
  let emptyStreak = 0;

  const renderStatus = () => {
    statusEl.innerHTML = session.sources.map((s) => {
      const st = session.state[s];
      if (st.error) return `<span class="pill pill--err" title="${esc(friendlyError(st.error))}">${esc(sourceShort(s))}: ulaşılamadı</span>`;
      if (st.page === 0) return `<span class="pill">${esc(sourceShort(s))}…</span>`;
      return `<span class="pill pill--ok">${esc(sourceShort(s))}: ${st.total.toLocaleString('tr-TR')}</span>`;
    }).join('');
  };

  const renderAll = () => {
    const list = sortBooks(session.items, f.sort);
    resultsEl.innerHTML = `<div class="grid" id="resultGrid">${list.map(cardHtml).join('')}</div>`;
    registry = bindCards(resultsEl.querySelector('#resultGrid'), list);
  };

  const updateInfo = () => {
    const shown = session.items.length;
    const label = f.query ? `“${f.query}” için` : 'Göz atılıyor:';
    info.textContent = `${label} ${plural(shown, 'kitap gösteriliyor')}${session.total ? ` · kaynaklarda toplam ~${session.total.toLocaleString('tr-TR')}` : ''}`;
    moreBtn.hidden = !session.hasMore;
  };

  const load = async (first) => {
    if (loading) return;
    loading = true;
    moreBtn.disabled = true;
    moreBtn.textContent = 'Yükleniyor…';
    try {
      const { fresh, allFailed, errors } = await session.next();
      if (!view.isConnected) return;
      renderStatus();
      if (first && allFailed) {
        resultsEl.innerHTML = errorState({
          title: 'Kaynaklara ulaşılamadı',
          text: friendlyError(errors[0]),
          actions: '<button class="btn btn--primary" type="button" data-retry>Tekrar dene</button>'
        });
        resultsEl.querySelector('[data-retry]').addEventListener('click', () => ctx.rerender());
        moreBtn.hidden = true;
        info.textContent = 'Arama başarısız oldu';
        return;
      }
      if (first || f.sort !== 'alaka') {
        renderAll();
      } else if (fresh.length) {
        appendCards(resultsEl.querySelector('#resultGrid'), fresh, registry);
      }
      if (!session.items.length && !session.hasMore) {
        resultsEl.innerHTML = emptyState({
          icon: '🔎',
          title: 'Sonuç bulunamadı',
          text: 'Farklı bir kelime dene, filtreleri gevşet ya da yazım hatası olup olmadığını kontrol et.',
          actions: '<button class="btn" type="button" data-clear>Filtreleri temizle</button><a class="btn btn--primary" href="#/ekle">Bu kitabı sen paylaş</a>'
        });
        const c = resultsEl.querySelector('[data-clear]');
        if (c) c.addEventListener('click', () => go({ query: f.query, sources: [...DEFAULT_SOURCES] }));
      }
      updateInfo();
      // Filtreler her şeyi elediyse birkaç sayfa daha otomatik dene
      emptyStreak = fresh.length ? 0 : emptyStreak + 1;
      if (session.items.length < 8 && session.hasMore && emptyStreak < 3) {
        loading = false;
        await load(false);
      }
    } catch (err) {
      if (isAbort(err) || !view.isConnected) return;
      if (first) {
        resultsEl.innerHTML = errorState({ title: 'Arama yapılamadı', text: friendlyError(err), actions: '<button class="btn btn--primary" type="button" data-retry>Tekrar dene</button>' });
        resultsEl.querySelector('[data-retry]').addEventListener('click', () => ctx.rerender());
      } else {
        toast(friendlyError(err), 'error');
      }
    } finally {
      loading = false;
      moreBtn.disabled = false;
      moreBtn.textContent = 'Daha fazla yükle';
    }
  };

  moreBtn.addEventListener('click', () => load(false));

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting) && !loading && session.hasMore && session.items.length) load(false);
    }, { rootMargin: '600px' });
    io.observe(view.querySelector('#sentinel'));
    cleanups.push(() => io.disconnect());
  }

  renderStatus();
  load(true);
  return () => cleanups.forEach((fn) => fn());
}

