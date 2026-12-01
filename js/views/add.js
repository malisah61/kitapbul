// Topluluğa PDF paylaşma formu
import { CATEGORIES, LANGUAGES, LICENSES } from '../config.js';
import { esc, friendlyError, isHttpUrl, formatBytes, bookLink } from '../utils.js';
import { addCommunityBook, findCommunityByPdfUrl } from '../store/remote.js';
import { rememberBook } from '../search/index.js';
import { loadPdfJs } from '../reader/pdfReader.js';
import { toast } from '../ui/toast.js';

const LAST_SUBMIT = 'kitapbul:lastSubmit';

// Bağlantının erişilebilir bir PDF olup olmadığını kontrol eder
async function checkPdfLink(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-1023' }, signal: ctrl.signal, mode: 'cors', credentials: 'omit' });
    if (!res.ok && res.status !== 206) {
      return { level: 'err', blocking: res.status === 404 || res.status === 410, text: `Kaynak sunucu ${res.status} hatası döndürdü. Bağlantı çalışmıyor olabilir.` };
    }
    const type = res.headers.get('content-type') || '';
    const range = res.headers.get('content-range') || '';
    const len = res.headers.get('content-length');
    let size = null;
    if (range.includes('/')) size = Number(range.split('/')[1]) || null;
    else if (res.status === 200 && len) size = Number(len) || null;
    const buf = new Uint8Array(await res.arrayBuffer()).slice(0, 5);
    const signature = String.fromCharCode(...buf);
    if (signature !== '%PDF-' && !/pdf/i.test(type)) {
      return { level: 'warn', blocking: false, size, text: 'Bağlantı açılıyor ama bir PDF dosyası gibi görünmüyor (HTML sayfası olabilir). Doğrudan .pdf dosyasının bağlantısını kullanmaya çalış.' };
    }
    return { level: 'ok', blocking: false, size, canPreview: true, text: `Bağlantı çalışıyor ve kitapbul okuyucusunda açılabilir${size ? ` (${formatBytes(size)})` : ''}.` };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { level: 'warn', blocking: false, text: 'Kaynak zamanında yanıt vermedi. Bağlantıyı yine de paylaşabilirsin ama okuyucuda yavaş açılabilir.' };
    }
    return { level: 'warn', blocking: false, text: 'Kaynak site, dosyasının başka sitelerde açılmasına izin vermiyor olabilir. Paylaşabilirsin; okuyucuda açılmazsa ziyaretçiler dosyayı kaynağında açar.' };
  } finally {
    clearTimeout(timer);
  }
}

async function renderPreview(url, canvas) {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ url, disableAutoFetch: true });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = 320 / vp1.width;
    const vp = page.getViewport({ scale });
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    return doc.numPages;
  } finally {
    task.destroy();
  }
}

function formHtml() {
  const opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
  return `<div class="page-head">
      <h1>PDF paylaş</h1>
      <p>Yalnızca telif süresi dolmuş (kamu malı), Creative Commons lisanslı, açık erişimli ya da kendi hazırladığın içerikleri paylaş. Dosya kitapbul'a yüklenmez; kaynak bağlantısı listelenir.</p>
    </div>
    <form class="panel" id="addForm" novalidate>
      <div class="form-grid form-grid--2">
        <div class="field span-2">
          <label for="aPdf">PDF bağlantısı *</label>
          <div class="row">
            <input class="input" id="aPdf" name="pdf_url" type="url" inputmode="url" required placeholder="https://…/kitap.pdf" style="flex:1;min-width:200px">
            <button class="btn" type="button" id="checkBtn">Bağlantıyı kontrol et</button>
          </div>
          <small>Doğrudan .pdf dosyasına giden https bağlantısı en iyi sonucu verir.</small>
          <span class="err" data-err="pdf_url"></span>
        </div>
        <div class="span-2" id="checkArea" hidden>
          <div class="check-result" id="checkResult"></div>
          <div class="row" style="margin-top:10px;align-items:flex-start">
            <canvas class="preview-canvas" id="previewCanvas" hidden aria-label="İlk sayfa önizlemesi"></canvas>
            <small id="previewInfo"></small>
          </div>
        </div>
        <div class="field span-2">
          <label for="aTitle">Başlık *</label>
          <input class="input" id="aTitle" name="title" required maxlength="200">
          <span class="err" data-err="title"></span>
        </div>
        <div class="field">
          <label for="aAuthor">Yazar</label>
          <input class="input" id="aAuthor" name="author" maxlength="150">
        </div>
        <div class="field">
          <label for="aYear">Yayın yılı</label>
          <input class="input" id="aYear" name="year" type="number" inputmode="numeric" min="0" max="2100">
          <span class="err" data-err="year"></span>
        </div>
        <div class="field">
          <label for="aCat">Kategori *</label>
          <select class="select" id="aCat" name="category" required>${CATEGORIES.map((c) => opt(c.key, c.label)).join('')}</select>
        </div>
        <div class="field">
          <label for="aLang">Dil *</label>
          <select class="select" id="aLang" name="language" required>${LANGUAGES.map((l) => opt(l.code, l.label)).join('')}</select>
        </div>
        <div class="field span-2">
          <label for="aLicense">Lisans / paylaşım dayanağı *</label>
          <select class="select" id="aLicense" name="license" required>
            <option value="">Seç…</option>
            ${LICENSES.map((l) => opt(l.key, l.label)).join('')}
          </select>
          <span class="err" data-err="license"></span>
        </div>
        <div class="field span-2">
          <label for="aDesc">Açıklama</label>
          <textarea class="textarea" id="aDesc" name="description" maxlength="2000" placeholder="Kitap hakkında kısa bilgi, baskı, çeviri vb."></textarea>
        </div>
        <div class="field">
          <label for="aCover">Kapak resmi bağlantısı</label>
          <input class="input" id="aCover" name="cover_url" type="url" inputmode="url" placeholder="https://…/kapak.jpg">
          <small>Boş bırakırsan otomatik renkli kapak oluşturulur.</small>
          <span class="err" data-err="cover_url"></span>
        </div>
        <div class="field">
          <label for="aSource">Kaynak sayfa bağlantısı</label>
          <input class="input" id="aSource" name="source_url" type="url" inputmode="url" placeholder="https://… (yayıncı / kütüphane sayfası)">
          <span class="err" data-err="source_url"></span>
        </div>
        <div class="field">
          <label for="aTags">Etiketler</label>
          <input class="input" id="aTags" name="tags" placeholder="roman, klasik, 19. yüzyıl">
          <small>Virgülle ayır, en fazla 10 etiket.</small>
        </div>
        <div class="field">
          <label for="aName">Adın (isteğe bağlı)</label>
          <input class="input" id="aName" name="submitter_name" maxlength="60" placeholder="Paylaşan olarak görünür">
        </div>
        <div class="visually-hidden" aria-hidden="true">
          <label for="aWebsite">Web sitesi</label>
          <input id="aWebsite" name="website" tabindex="-1" autocomplete="off">
        </div>
        <label class="checkbox span-2">
          <input type="checkbox" name="confirm" id="aConfirm" required>
          <span>Bu içeriğin telif hakkı ihlali oluşturmadığını; kamu malı, açık lisanslı ya da paylaşım iznim olan bir eser olduğunu onaylıyorum. Hak sahiplerinin kaldırma talebi üzerine kaydın kaldırılabileceğini biliyorum.</span>
        </label>
        <span class="err span-2" data-err="confirm"></span>
      </div>
      <div class="row" style="margin-top:18px">
        <button class="btn btn--primary" type="submit" id="submitBtn">Paylaş</button>
        <a class="btn btn--ghost" href="#/topluluk">Vazgeç</a>
      </div>
    </form>`;
}

export function renderAdd(view) {
  view.innerHTML = formHtml();
  const form = view.querySelector('#addForm');
  const pdfInput = view.querySelector('#aPdf');
  const checkBtn = view.querySelector('#checkBtn');
  const checkArea = view.querySelector('#checkArea');
  const checkResult = view.querySelector('#checkResult');
  const previewCanvas = view.querySelector('#previewCanvas');
  const previewInfo = view.querySelector('#previewInfo');
  const submitBtn = view.querySelector('#submitBtn');
  let lastCheck = null;
  let detectedSize = null;

  const setError = (name, msg) => {
    const el = form.querySelector(`[data-err="${name}"]`);
    if (el) el.textContent = msg || '';
    const input = form.querySelector(`[name="${name}"]`);
    if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };

  // Başlığı dosya adından tahmin et
  pdfInput.addEventListener('change', () => {
    lastCheck = null;
    const titleEl = form.querySelector('#aTitle');
    if (titleEl.value || !isHttpUrl(pdfInput.value)) return;
    try {
      const name = decodeURIComponent(new URL(pdfInput.value).pathname.split('/').pop() || '');
      if (/\.pdf$/i.test(name)) titleEl.value = name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, 200);
    } catch (e) {
      // tahmin edilemedi
    }
  });

  const runCheck = async () => {
    const url = pdfInput.value.trim();
    if (!isHttpUrl(url)) { setError('pdf_url', 'Geçerli bir http(s) bağlantısı gir.'); return null; }
    setError('pdf_url', '');
    checkBtn.disabled = true;
    checkBtn.textContent = 'Kontrol ediliyor…';
    checkArea.hidden = false;
    checkResult.className = 'check-result';
    checkResult.textContent = 'Bağlantı kontrol ediliyor…';
    previewCanvas.hidden = true;
    previewInfo.textContent = '';
    try {
      const result = await checkPdfLink(url);
      lastCheck = { url, ...result };
      detectedSize = result.size || null;
      checkResult.className = `check-result check-result--${result.level}`;
      checkResult.textContent = result.text;
      if (result.canPreview) {
        try {
          const pages = await renderPreview(url, previewCanvas);
          previewCanvas.hidden = false;
          previewInfo.textContent = `${pages} sayfa · ilk sayfa önizlemesi`;
        } catch (e) {
          previewInfo.textContent = 'Önizleme oluşturulamadı, ama bağlantı paylaşılabilir.';
        }
      }
      return lastCheck;
    } finally {
      checkBtn.disabled = false;
      checkBtn.textContent = 'Bağlantıyı kontrol et';
    }
  };

  checkBtn.addEventListener('click', runCheck);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const get = (k) => String(fd.get(k) || '').trim();
    ['pdf_url', 'title', 'license', 'cover_url', 'source_url', 'year', 'confirm'].forEach((k) => setError(k, ''));

    if (get('website')) return; // bot tuzağı

    let ok = true;
    const pdf = get('pdf_url');
    if (!isHttpUrl(pdf)) { setError('pdf_url', 'Geçerli bir http(s) PDF bağlantısı gir.'); ok = false; }
    const title = get('title');
    if (title.length < 2) { setError('title', 'Başlık en az 2 karakter olmalı.'); ok = false; }
    if (!get('license')) { setError('license', 'Paylaşım dayanağını seçmelisin.'); ok = false; }
    const cover = get('cover_url');
    if (cover && !isHttpUrl(cover, { httpsOnly: true })) { setError('cover_url', 'Kapak bağlantısı https ile başlamalı.'); ok = false; }
    const source = get('source_url');
    if (source && !isHttpUrl(source)) { setError('source_url', 'Geçerli bir bağlantı gir.'); ok = false; }
    const yearRaw = get('year');
    const year = yearRaw ? parseInt(yearRaw, 10) : null;
    if (yearRaw && (!Number.isFinite(year) || year < 0 || year > 2100)) { setError('year', '0 ile 2100 arasında bir yıl gir.'); ok = false; }
    if (!fd.get('confirm')) { setError('confirm', 'Paylaşmadan önce yasal onayı işaretlemelisin.'); ok = false; }
    if (!ok) {
      const firstErr = form.querySelector('[aria-invalid="true"]');
      if (firstErr) firstErr.focus();
      return;
    }

    let last = 0;
    try { last = Number(localStorage.getItem(LAST_SUBMIT)) || 0; } catch (err) { last = 0; }
    if (Date.now() - last < 60000) {
      toast('Çok hızlı paylaşım yapıyorsun. Bir dakika sonra tekrar dene.', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Gönderiliyor…';
    try {
      if (!lastCheck || lastCheck.url !== pdf) await runCheck();
      if (lastCheck && lastCheck.blocking) {
        setError('pdf_url', 'Bu bağlantı çalışmıyor. Lütfen düzgün çalışan bir bağlantı gir.');
        return;
      }
      const existing = await findCommunityByPdfUrl(pdf).catch(() => null);
      if (existing) {
        toast('Bu PDF zaten paylaşılmış, kaydına yönlendiriliyorsun.', 'info', 3500);
        location.hash = bookLink(`cm:${existing.id}`);
        return;
      }
      const tags = get('tags').split(',').map((t) => t.trim().toLocaleLowerCase('tr').slice(0, 30)).filter(Boolean);
      const book = await addCommunityBook({
        title: title.slice(0, 200),
        author: get('author') || null,
        description: get('description') || null,
        cover_url: cover || null,
        pdf_url: pdf,
        source_url: source || null,
        category: get('category') || 'diger',
        tags: [...new Set(tags)].slice(0, 10),
        language: get('language') || 'tr',
        year,
        license: get('license'),
        submitter_name: get('submitter_name') || null,
        file_size: detectedSize
      });
      try { localStorage.setItem(LAST_SUBMIT, String(Date.now())); } catch (err) { /* yok say */ }
      rememberBook({ ...book, resolved: true });
      toast('Teşekkürler! Paylaşımın yayında.', 'ok', 3500);
      location.hash = bookLink(book.id);
    } catch (err) {
      toast(`Paylaşım gönderilemedi: ${friendlyError(err)}`, 'error', 5000);
    } finally {
      if (submitBtn.isConnected) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Paylaş';
      }
    }
  });
}
