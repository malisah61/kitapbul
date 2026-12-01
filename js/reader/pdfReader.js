// PDF.js tabanlı sayfa sayfa okuyucu
import { CONFIG } from '../config.js';

let pdfjsPromise = null;

export function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(`${CONFIG.pdfjsBase}/legacy/build/pdf.min.mjs`).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = `${CONFIG.pdfjsBase}/legacy/build/pdf.worker.min.mjs`;
      return lib;
    }).catch((err) => {
      pdfjsPromise = null;
      const e = new Error('PDF okuyucu bileşeni yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.');
      e.name = 'PdfJsLoadError';
      e.cause = err;
      throw e;
    });
  }
  return pdfjsPromise;
}

// Hata türünü kullanıcıya anlaşılır mesaja çevirir
export function describePdfError(err) {
  const name = err && err.name;
  if (name === 'PdfJsLoadError') return { title: 'Okuyucu yüklenemedi', text: err.message, kind: 'network' };
  if (name === 'InvalidPDFException') return { title: 'Dosya okunamadı', text: 'Bu bağlantı geçerli bir PDF dosyasına gitmiyor ya da dosya bozuk.', kind: 'broken' };
  if (name === 'MissingPDFException') return { title: 'Dosya bulunamadı', text: 'Kaynak sunucuda bu PDF artık yok (404). Bağlantı kırılmış olabilir.', kind: 'broken' };
  if (name === 'PasswordException') return { title: 'Dosya şifreli', text: 'Bu PDF parola korumalı olduğu için tarayıcıda açılamıyor.', kind: 'locked' };
  if (name === 'UnexpectedResponseException') {
    const status = err.status || 0;
    if (status === 401 || status === 403) return { title: 'Erişim engellendi', text: 'Kaynak sunucu bu dosyayı paylaşmaya izin vermiyor (kısıtlı veya ödünç verilen içerik).', kind: 'blocked' };
    return { title: 'Kaynak hata verdi', text: `Kaynak sunucu beklenmeyen bir yanıt verdi${status ? ` (${status})` : ''}.`, kind: 'broken' };
  }
  if (!navigator.onLine) return { title: 'Bağlantı yok', text: 'İnternet bağlantın kesilmiş görünüyor. Bağlantı gelince tekrar dene.', kind: 'network' };
  return {
    title: 'PDF burada açılamadı',
    text: 'Kaynak site dosyasının başka sitelerde gösterilmesine izin vermiyor olabilir ya da bağlantıya ulaşılamadı. Dosyayı kaynağında açabilir veya indirebilirsin.',
    kind: 'cors'
  };
}

export class PdfReader {
  constructor({ stage, canvasWrap, onPageChange, onScaleChange }) {
    this.stage = stage;
    this.canvasWrap = canvasWrap;
    this.onPageChange = onPageChange || (() => {});
    this.onScaleChange = onScaleChange || (() => {});
    this.doc = null;
    this.loadingTask = null;
    this.page = 1;
    this.total = 0;
    this.scale = 1;
    this.fitMode = 'width';
    this.renderTask = null;
    this.pendingPage = null;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvasWrap.appendChild(this.canvas);
    this.destroyed = false;
    this.renderToken = 0;
  }

  async open(url, { onProgress } = {}) {
    const pdfjs = await loadPdfJs();
    if (this.destroyed) return 0;
    this.loadingTask = pdfjs.getDocument({
      url,
      cMapUrl: `${CONFIG.pdfjsBase}/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${CONFIG.pdfjsBase}/standard_fonts/`,
      // Büyük dosyalarda sayfa sayfa (range) indirme kullanılır
      disableAutoFetch: true,
      withCredentials: false
    });
    if (onProgress) {
      this.loadingTask.onProgress = ({ loaded, total }) => onProgress(loaded, total);
    }
    this.doc = await this.loadingTask.promise;
    this.total = this.doc.numPages;
    return this.total;
  }

  async computeFitScale(pageNum) {
    const page = await this.doc.getPage(pageNum);
    const vp = page.getViewport({ scale: 1 });
    const availW = Math.max(200, this.stage.clientWidth - 28);
    const availH = Math.max(200, this.stage.clientHeight - 28);
    if (this.fitMode === 'page') return Math.min(availW / vp.width, availH / vp.height);
    return availW / vp.width;
  }

  async render(pageNum = this.page) {
    if (!this.doc || this.destroyed) return;
    const num = Math.min(Math.max(1, pageNum), this.total);
    if (this.renderTask) {
      this.pendingPage = num;
      try { this.renderTask.cancel(); } catch (e) { /* zaten bitmiş */ }
      return;
    }
    const token = ++this.renderToken;
    this.page = num;
    this.onPageChange(this.page, this.total);
    try {
      if (this.fitMode !== 'custom') this.scale = await this.computeFitScale(num);
      this.onScaleChange(this.scale, this.fitMode);
      const page = await this.doc.getPage(num);
      if (this.destroyed || token !== this.renderToken) return;
      const viewport = page.getViewport({ scale: this.scale });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      // Çok büyük tuvaller mobilde belleği aşabilir
      const maxPixels = 16777216;
      let outputScale = ratio;
      if (viewport.width * viewport.height * ratio * ratio > maxPixels) {
        outputScale = Math.sqrt(maxPixels / (viewport.width * viewport.height));
      }
      const canvas = this.canvas;
      const ctx = canvas.getContext('2d', { alpha: false });
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      canvas.setAttribute('aria-label', `Sayfa ${num} / ${this.total}`);
      this.renderTask = page.render({
        canvasContext: ctx,
        viewport,
        transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null
      });
      await this.renderTask.promise;
    } catch (err) {
      if (!err || err.name !== 'RenderingCancelledException') throw err;
    } finally {
      this.renderTask = null;
    }
    if (this.pendingPage !== null) {
      const next = this.pendingPage;
      this.pendingPage = null;
      await this.render(next);
    }
  }

  goTo(num) {
    if (!this.doc) return Promise.resolve();
    const n = Math.min(Math.max(1, Number(num) || 1), this.total);
    this.stage.scrollTop = 0;
    return this.render(n);
  }

  next() { return this.page < this.total ? this.goTo(this.page + 1) : Promise.resolve(); }

  prev() { return this.page > 1 ? this.goTo(this.page - 1) : Promise.resolve(); }

  zoom(factor) {
    this.fitMode = 'custom';
    this.scale = Math.min(5, Math.max(0.25, this.scale * factor));
    return this.render(this.page);
  }

  fit(mode = 'width') {
    this.fitMode = mode;
    return this.render(this.page);
  }

  isZoomedIn() {
    return this.stage.scrollWidth > this.stage.clientWidth + 4;
  }

  async destroy() {
    this.destroyed = true;
    try { if (this.renderTask) this.renderTask.cancel(); } catch (e) { /* yok say */ }
    try { if (this.loadingTask) await this.loadingTask.destroy(); } catch (e) { /* yok say */ }
    this.doc = null;
  }
}
