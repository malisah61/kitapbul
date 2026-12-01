// Topluluk paylaşımları listesi
import { CATEGORIES } from '../config.js';
import { esc, friendlyError, isAbort, plural } from '../utils.js';
import { searchCommunity } from '../store/remote.js';
import { cardHtml, bindCards, appendCards } from '../ui/card.js';
import { emptyState, errorState, skeletonGrid } from '../ui/states.js';
import { toast } from '../ui/toast.js';

export function renderCommunity(view, ctx) {
  const q = (ctx.query.get('q') || '').trim();
  const cat = ctx.query.get('kat') || '';
  const ctrl = new AbortController();
  let page = 1;
  let registry = null;
  let hasMore = false;
  let loading = false;

  const go = (params) => {
    const p = new URLSearchParams();
    if (params.q) p.set('q', params.q);
    if (params.kat) p.set('kat', params.kat);
    const s = p.toString();
    location.hash = s ? `#/topluluk?${s}` : '#/topluluk';
  };

  view.innerHTML = `<div class="page-head">
      <h1>Topluluk paylaşımları</h1>
      <p>Kullanıcıların paylaştığı telifsiz, Creative Commons lisanslı veya açık erişimli PDF'ler.</p>
    </div>
    <form class="searchbar" id="cmSearch" role="search" style="margin:0 0 14px">
      <label for="cmQ" class="visually-hidden">Topluluk paylaşımlarında ara</label>
      <input id="cmQ" type="search" placeholder="Paylaşımlarda ara…" value="${esc(q)}" enterkeyhint="search">
      <button class="btn btn--primary" type="submit">Ara</button>
    </form>
    <div class="chips" style="justify-content:flex-start;margin-bottom:16px">
      <button class="chip${!cat ? ' is-on' : ''}" type="button" data-cat="">Tümü</button>
      ${CATEGORIES.map((c) => `<button class="chip${cat === c.key ? ' is-on' : ''}" type="button" data-cat="${c.key}">${esc(c.label)}</button>`).join('')}
    </div>
    <div class="toolbar" style="margin-top:0">
      <span class="toolbar__info" id="cmInfo" aria-live="polite">Yükleniyor…</span>
      <a class="btn btn--sm btn--primary" href="#/ekle">+ PDF paylaş</a>
    </div>
    <div id="cmResults">${skeletonGrid(8)}</div>
    <div class="row" style="justify-content:center;margin-top:20px">
      <button class="btn" type="button" id="cmMore" hidden>Daha fazla yükle</button>
    </div>`;

  view.querySelector('#cmSearch').addEventListener('submit', (e) => {
    e.preventDefault();
    go({ q: view.querySelector('#cmQ').value.trim(), kat: cat });
  });
  view.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => go({ q, kat: b.dataset.cat })));

  const results = view.querySelector('#cmResults');
  const info = view.querySelector('#cmInfo');
  const more = view.querySelector('#cmMore');

  const load = async () => {
    if (loading) return;
    loading = true;
    more.disabled = true;
    try {
      const res = await searchCommunity({ query: q, category: cat, page, signal: ctrl.signal });
      if (!view.isConnected) return;
      if (page === 1) {
        if (!res.items.length) {
          results.innerHTML = emptyState({
            icon: '📭',
            title: q || cat ? 'Bu aramaya uygun paylaşım yok' : 'Henüz paylaşım yok',
            text: 'Telifsiz ya da açık lisanslı bir PDF biliyorsan topluluğa ekleyebilirsin.',
            actions: '<a class="btn btn--primary" href="#/ekle">PDF paylaş</a>'
          });
        } else {
          results.innerHTML = `<div class="grid" id="cmGrid">${res.items.map(cardHtml).join('')}</div>`;
          registry = bindCards(results.querySelector('#cmGrid'), res.items);
        }
      } else if (res.items.length) {
        appendCards(results.querySelector('#cmGrid'), res.items, registry);
      }
      info.textContent = plural(res.total, 'paylaşım');
      hasMore = res.hasMore;
      more.hidden = !hasMore;
      page += 1;
    } catch (err) {
      if (isAbort(err) || !view.isConnected) return;
      if (page === 1) {
        info.textContent = '';
        results.innerHTML = errorState({ title: 'Paylaşımlar yüklenemedi', text: friendlyError(err), actions: '<button class="btn btn--primary" type="button" data-retry>Tekrar dene</button>' });
        results.querySelector('[data-retry]').addEventListener('click', () => ctx.rerender());
      } else {
        toast(friendlyError(err), 'error');
      }
    } finally {
      loading = false;
      more.disabled = false;
    }
  };

  more.addEventListener('click', load);
  load();
  return () => ctrl.abort();
}
