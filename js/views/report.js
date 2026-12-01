// Bozuk link / telif (DMCA) / yanlış bilgi bildirimi
import { esc, friendlyError, bookLink, absoluteLink } from '../utils.js';
import { getCachedBook } from '../search/index.js';
import { sendReport } from '../store/remote.js';
import { toast } from '../ui/toast.js';

const KINDS = [
  { key: 'bozuk-link', label: 'Bozuk bağlantı / dosya açılmıyor' },
  { key: 'telif-dmca', label: 'Telif hakkı ihlali / içerik kaldırma talebi (DMCA)' },
  { key: 'yanlis-bilgi', label: 'Yanlış ya da yanıltıcı bilgi' },
  { key: 'diger', label: 'Diğer' }
];

const LAST_KEY = 'kitapbul:lastReport';

export function renderReport(view, ctx) {
  const bookId = ctx.query.get('kitap') || '';
  const kind = KINDS.some((k) => k.key === ctx.query.get('tur')) ? ctx.query.get('tur') : 'bozuk-link';
  const book = bookId ? getCachedBook(bookId) : null;
  const isDmca = kind === 'telif-dmca';

  view.innerHTML = `<div class="page-head">
      <h1>${isDmca ? 'Telif / içerik kaldırma bildirimi' : 'Sorun bildir'}</h1>
      <p>${isDmca
        ? 'Hak sahibi ya da yetkili temsilcisiysen, eserinin izinsiz listelendiğini buradan bildirebilirsin. Topluluk paylaşımları inceleme süresince otomatik olarak gizlenebilir. Dış kaynaklardaki (Internet Archive, Open Library, Gutenberg) dosyalar için ayrıca ilgili kaynağa da başvurmalısın.'
        : 'Bildirimin moderasyon ekibine iletilir. Çok sayıda bildirim alan topluluk paylaşımları otomatik olarak gizlenir.'}</p>
    </div>
    <form class="panel" id="reportForm" novalidate>
      <div class="form-grid">
        ${book ? `<p>İlgili kitap: <a href="${bookLink(book.id)}"><strong>${esc(book.title)}</strong></a></p>` : ''}
        <div class="field">
          <label for="rKind">Bildirim türü *</label>
          <select class="select" id="rKind" name="kind">${KINDS.map((k) => `<option value="${k.key}"${k.key === kind ? ' selected' : ''}>${esc(k.label)}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="rTarget">İlgili sayfa veya bağlantı${book ? '' : ' *'}</label>
          <input class="input" id="rTarget" name="target" maxlength="1000" value="${esc(book ? absoluteLink(bookLink(book.id)) : (bookId ? absoluteLink(bookLink(bookId)) : ''))}" placeholder="kitapbul sayfasının ya da PDF'in bağlantısı">
          <span class="err" data-err="target"></span>
        </div>
        <div class="field">
          <label for="rMsg">Açıklama${isDmca ? ' *' : ''}</label>
          <textarea class="textarea" id="rMsg" name="message" maxlength="3000" placeholder="${isDmca ? 'Eserin adı, hak sahipliğini gösteren bilgi ve kaldırılmasını istediğin içerik' : 'Sorunu kısaca açıkla'}"></textarea>
          <span class="err" data-err="message"></span>
        </div>
        <div class="field">
          <label for="rEmail">E-posta${isDmca ? ' *' : ' (isteğe bağlı)'}</label>
          <input class="input" id="rEmail" name="email" type="email" maxlength="200" autocomplete="email" placeholder="geri dönüş için">
          <span class="err" data-err="email"></span>
        </div>
        ${isDmca ? `<label class="checkbox"><input type="checkbox" name="oath"> <span>Bu bildirimdeki bilgilerin doğru olduğunu ve eserin hak sahibi ya da yetkili temsilcisi olduğumu beyan ederim.</span></label>
        <span class="err" data-err="oath"></span>` : ''}
      </div>
      <div class="row" style="margin-top:18px">
        <button class="btn btn--primary" type="submit" id="rSubmit">Gönder</button>
        <a class="btn btn--ghost" href="${book ? bookLink(book.id) : '#/'}">Vazgeç</a>
      </div>
    </form>`;

  const form = view.querySelector('#reportForm');
  form.querySelector('#rKind').addEventListener('change', (e) => {
    const p = new URLSearchParams(ctx.query);
    p.set('tur', e.target.value);
    location.hash = `#/bildir?${p}`;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const get = (k) => String(fd.get(k) || '').trim();
    const setError = (k, msg) => { const el = form.querySelector(`[data-err="${k}"]`); if (el) el.textContent = msg || ''; };
    ['target', 'message', 'email', 'oath'].forEach((k) => setError(k, ''));
    let ok = true;
    const target = get('target');
    if (!book && !target) { setError('target', 'İlgili bağlantıyı yazmalısın.'); ok = false; }
    const email = get('email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('email', 'Geçerli bir e-posta adresi gir.'); ok = false; }
    if (isDmca) {
      if (get('message').length < 20) { setError('message', 'Lütfen eseri ve hak sahipliğini açıklayan en az 20 karakter yaz.'); ok = false; }
      if (!email) { setError('email', 'Telif bildirimleri için e-posta zorunludur.'); ok = false; }
      if (!fd.get('oath')) { setError('oath', 'Beyanı onaylamalısın.'); ok = false; }
    }
    if (!ok) return;

    let last = 0;
    try { last = Number(localStorage.getItem(LAST_KEY)) || 0; } catch (err) { last = 0; }
    if (Date.now() - last < 20000) { toast('Lütfen birkaç saniye bekleyip tekrar gönder.', 'error'); return; }

    const btn = form.querySelector('#rSubmit');
    btn.disabled = true;
    btn.textContent = 'Gönderiliyor…';
    try {
      const cmId = bookId.startsWith('cm:') ? bookId.slice(3) : null;
      await sendReport({
        bookId: cmId,
        targetRef: target || bookId,
        kind: get('kind') || kind,
        message: get('message'),
        email
      });
      try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (err) { /* yok say */ }
      view.innerHTML = `<div class="state">
        <div class="state__icon" aria-hidden="true">✅</div>
        <h2>Bildirimin alındı</h2>
        <p>Katkın için teşekkürler. ${isDmca ? 'Telif talepleri öncelikli olarak incelenir.' : 'Bağlantı kontrol edilecek.'}</p>
        <div class="row"><a class="btn btn--primary" href="${book ? bookLink(book.id) : '#/'}">${book ? 'Kitaba dön' : 'Ana sayfa'}</a></div>
      </div>`;
    } catch (err) {
      toast(`Bildirim gönderilemedi: ${friendlyError(err)}`, 'error', 5000);
      btn.disabled = false;
      btn.textContent = 'Gönder';
    }
  });
}
