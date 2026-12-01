// Uygulama girişi: yönlendirme, tema, çevrimdışı durumu, PWA
import { initTheme } from './ui/theme.js';
import { errorState } from './ui/states.js';
import { toast } from './ui/toast.js';
import { renderSearch } from './views/search.js';
import { renderDetail } from './views/detail.js';
import { renderReader } from './views/reader.js';
import { renderCommunity } from './views/community.js';
import { renderAdd } from './views/add.js';
import { renderCollection } from './views/collection.js';
import { renderReport } from './views/report.js';
import { renderAbout } from './views/about.js';

const view = document.getElementById('view');
let cleanup = null;
let lastPath = '';

const ROUTES = {
  '': { render: renderSearch, nav: 'ara', title: 'kitapbul — Açık erişimli kitap ve PDF arama' },
  ara: { render: renderSearch, nav: 'ara', title: 'Arama — kitapbul' },
  kitap: { render: renderDetail, nav: '', title: 'Kitap — kitapbul' },
  oku: { render: renderReader, nav: '', title: 'Okuyucu — kitapbul' },
  topluluk: { render: renderCommunity, nav: 'topluluk', title: 'Topluluk — kitapbul' },
  ekle: { render: renderAdd, nav: 'ekle', title: 'PDF paylaş — kitapbul' },
  koleksiyon: { render: renderCollection, nav: 'koleksiyon', title: 'Koleksiyonum — kitapbul' },
  bildir: { render: renderReport, nav: '', title: 'Bildirim — kitapbul' },
  hakkinda: { render: renderAbout, nav: '', title: 'Hakkında — kitapbul' }
};

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const qIndex = raw.indexOf('?');
  const pathPart = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const queryPart = qIndex >= 0 ? raw.slice(qIndex + 1) : '';
  // İlk bölüm rota adı, kalanı tek parça kimlik (kimlik içinde "/" olabilir)
  const slash = pathPart.indexOf('/');
  const path = slash >= 0 ? [pathPart.slice(0, slash), pathPart.slice(slash + 1)] : [pathPart];
  return { path, query: new URLSearchParams(queryPart), pathKey: pathPart };
}

function setActiveNav(nav) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === nav;
    a.classList.toggle('is-active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function route() {
  const { path, query, pathKey } = parseHash();
  const def = ROUTES[path[0]];

  if (typeof cleanup === 'function') {
    try { cleanup(); } catch (e) { /* önceki görünüm temizliği hatası yok sayılır */ }
  }
  cleanup = null;
  document.body.classList.remove('reader-open');

  if (!def) {
    setActiveNav('');
    document.title = 'Sayfa bulunamadı — kitapbul';
    view.innerHTML = errorState({ title: 'Sayfa bulunamadı', text: 'Aradığın sayfa taşınmış ya da hiç var olmamış olabilir.', actions: '<a class="btn btn--primary" href="#/">Ana sayfaya dön</a>' });
    return;
  }

  setActiveNav(def.nav);
  document.title = def.title;
  const ctx = { path, query, rerender: route };
  try {
    cleanup = def.render(view, ctx) || null;
  } catch (err) {
    console.error(err);
    view.innerHTML = errorState({ title: 'Bu sayfa açılırken bir hata oluştu', text: err && err.message ? err.message : '', actions: '<button class="btn btn--primary" type="button" data-retry>Tekrar dene</button><a class="btn" href="#/">Ana sayfa</a>' });
    const r = view.querySelector('[data-retry]');
    if (r) r.addEventListener('click', route);
  }

  // Aynı sayfada yalnızca sorgu değiştiyse kaydırma konumunu koru
  if (pathKey !== lastPath) {
    window.scrollTo(0, 0);
    if (path[0] !== 'oku') view.focus({ preventScroll: true });
  }
  lastPath = pathKey;
}

function initOffline() {
  const bar = document.getElementById('offlineBar');
  const update = () => { bar.hidden = navigator.onLine; };
  window.addEventListener('online', () => { update(); toast('Bağlantı geri geldi', 'ok', 2000); });
  window.addEventListener('offline', update);
  update();
}

function initServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            toast('kitapbul güncellendi. Yeni sürüm için sayfayı yenile.', 'info', 6000);
          }
        });
      });
    }).catch(() => { /* PWA desteği olmadan devam */ });
  });
}

window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason;
  if (reason && reason.name === 'AbortError') { e.preventDefault(); return; }
  console.error(reason);
});

initTheme(document.getElementById('themeToggle'));
initOffline();
initServiceWorker();
window.addEventListener('hashchange', route);
route();
