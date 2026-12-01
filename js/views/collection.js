// Kişisel koleksiyon: okumaya devam, favoriler, okuma listesi
import { esc, bookLink, readerLink } from '../utils.js';
import {
  getRecentReads, getFavorites, getReadingList, removeFavorite, removeFromReadingList,
  setReadingDone, moveInReadingList, removeProgress, exportData, importData
} from '../store/local.js';
import { cardHtml, bindCards, coverHtml, bindCoverFallbacks } from '../ui/card.js';
import { emptyState } from '../ui/states.js';
import { shareBook } from './detail.js';
import { toast } from '../ui/toast.js';

const TABS = [
  { key: 'devam', label: 'Okumaya devam' },
  { key: 'favoriler', label: 'Favoriler' },
  { key: 'liste', label: 'Okuma listesi' }
];

function rowHtml(book, { sub = '', actions = '', done = false } = {}) {
  return `<div class="list-row${done ? ' is-done' : ''}" data-id="${esc(book.id)}">
    <a class="list-row__cover" href="${bookLink(book.id)}" tabindex="-1" aria-hidden="true">${coverHtml(book)}</a>
    <div>
      <a class="list-row__title" href="${bookLink(book.id)}">${esc(book.title)}</a>
      <div class="list-row__sub">${esc((book.authors || []).join(', '))}${sub ? ` · ${sub}` : ''}</div>
      <div class="list-row__actions">${actions}</div>
    </div>
  </div>`;
}

export function renderCollection(view, ctx) {
  const tab = TABS.some((t) => t.key === ctx.query.get('sekme')) ? ctx.query.get('sekme') : 'devam';

  const paint = () => {
    const recent = getRecentReads();
    const favs = getFavorites();
    const list = getReadingList();
    const counts = { devam: recent.length, favoriler: favs.length, liste: list.length };

    let body = '';
    if (tab === 'devam') {
      body = recent.length
        ? `<div class="list-rows">${recent.map((r) => {
          const pct = r.total ? Math.round((r.page / r.total) * 100) : 0;
          const when = new Date(r.updatedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
          return rowHtml(r.book, {
            sub: `Sayfa ${r.page}/${r.total} (%${pct}) · ${when}`,
            actions: `<a class="btn btn--sm btn--primary" href="${readerLink(r.book.id)}">Devam et</a>
              <button class="btn btn--sm btn--ghost" type="button" data-act="share">Paylaş</button>
              <button class="btn btn--sm btn--ghost btn--danger" type="button" data-act="forget">Geçmişten kaldır</button>`
          });
        }).join('')}</div>`
        : emptyState({ icon: '📖', title: 'Henüz bir şey okumadın', text: 'Okuyucuda açtığın kitaplar, kaldığın sayfayla birlikte burada görünür.', actions: '<a class="btn btn--primary" href="#/">Kitap ara</a>' });
    } else if (tab === 'favoriler') {
      body = favs.length
        ? `<div class="grid" id="favGrid">${favs.map(cardHtml).join('')}</div>`
        : emptyState({ icon: '♡', title: 'Favori kitabın yok', text: 'Kitap kartlarındaki kalp simgesine dokunarak favorilerine ekleyebilirsin.', actions: '<a class="btn btn--primary" href="#/">Kitap ara</a>' });
    } else {
      body = list.length
        ? `<div class="list-rows">${list.map((b, i) => rowHtml(b, {
          done: b.done,
          sub: b.done ? 'Okundu' : `${i + 1}. sırada`,
          actions: `${b.hasPdf !== false ? `<a class="btn btn--sm btn--primary" href="${readerLink(b.id)}">Oku</a>` : ''}
            <button class="btn btn--sm" type="button" data-act="done">${b.done ? 'Okunmadı yap' : 'Okundu ✓'}</button>
            <button class="btn btn--sm btn--ghost" type="button" data-act="up" aria-label="Yukarı taşı"${i === 0 ? ' disabled' : ''}>↑</button>
            <button class="btn btn--sm btn--ghost" type="button" data-act="down" aria-label="Aşağı taşı"${i === list.length - 1 ? ' disabled' : ''}>↓</button>
            <button class="btn btn--sm btn--ghost btn--danger" type="button" data-act="remove-list">Çıkar</button>`
        })).join('')}</div>`
        : emptyState({ icon: '🗒️', title: 'Okuma listen boş', text: 'Kitap sayfasındaki “Okuma listesine ekle” düğmesiyle daha sonra okuyacaklarını burada topla.', actions: '<a class="btn btn--primary" href="#/">Kitap ara</a>' });
    }

    view.innerHTML = `<div class="page-head">
        <h1>Koleksiyonum</h1>
        <p>Favorilerin, okuma listen ve okuma geçmişin bu cihazda saklanır. Başka cihaza taşımak için yedeğini al.</p>
      </div>
      <div class="tabs" role="tablist">
        ${TABS.map((t) => `<a class="tab${t.key === tab ? ' is-on' : ''}" role="tab" aria-selected="${t.key === tab}" href="#/koleksiyon?sekme=${t.key}">${esc(t.label)}<span class="count">${counts[t.key]}</span></a>`).join('')}
      </div>
      <div id="colBody">${body}</div>
      <div class="panel section">
        <h2>Yedekle / geri yükle</h2>
        <div class="row">
          <button class="btn btn--sm" type="button" id="exportBtn">Yedeği indir (.json)</button>
          <label class="btn btn--sm" for="importInput">Yedekten geri yükle</label>
          <input id="importInput" type="file" accept="application/json,.json" class="visually-hidden">
        </div>
      </div>`;

    const favGrid = view.querySelector('#favGrid');
    if (favGrid) bindCards(favGrid, favs);
    bindCoverFallbacks(view, [...recent.map((r) => r.book), ...list]);
  };

  const onClick = async (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn) {
      const row = btn.closest('[data-id]');
      const id = row ? row.dataset.id : '';
      const act = btn.dataset.act;
      if (act === 'forget') { removeProgress(id); toast('Okuma geçmişinden kaldırıldı', 'info', 1800); }
      else if (act === 'share') {
        const r = getRecentReads().find((x) => x.book.id === id);
        if (r) await shareBook(r.book);
        return;
      }
      else if (act === 'remove-list') { removeFromReadingList(id); toast('Okuma listesinden çıkarıldı', 'info', 1800); }
      else if (act === 'done') {
        const item = getReadingList().find((b) => b.id === id);
        setReadingDone(id, !(item && item.done));
      }
      else if (act === 'up') moveInReadingList(id, -1);
      else if (act === 'down') moveInReadingList(id, 1);
      else if (act === 'unfav') removeFavorite(id);
      else return;
      paint();
      return;
    }
    if (e.target.closest('#exportBtn')) {
      const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `kitapbul-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Yedek indirildi', 'ok');
    }
  };

  const onChange = async (e) => {
    if (e.target.id !== 'importInput') return;
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Yedek dosyası çok büyük.');
      const data = JSON.parse(await file.text());
      importData(data);
      toast('Yedek geri yüklendi', 'ok');
      paint();
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Dosya okunamadı: geçerli bir JSON değil.' : (err.message || 'Yedek yüklenemedi'), 'error', 4500);
    }
  };

  view.addEventListener('click', onClick);
  view.addEventListener('change', onChange);
  paint();
  return () => {
    view.removeEventListener('click', onClick);
    view.removeEventListener('change', onChange);
  };
}
