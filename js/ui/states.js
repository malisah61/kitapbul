import { esc } from '../utils.js';

export function loadingState(text = 'Yükleniyor…') {
  return `<div class="state" role="status"><div class="spinner" aria-hidden="true"></div><p>${esc(text)}</p></div>`;
}

export function emptyState({ icon = '📚', title = 'Sonuç yok', text = '', actions = '' } = {}) {
  return `<div class="state">
    <div class="state__icon" aria-hidden="true">${icon}</div>
    <h3>${esc(title)}</h3>
    ${text ? `<p>${esc(text)}</p>` : ''}
    ${actions ? `<div class="row">${actions}</div>` : ''}
  </div>`;
}

export function errorState({ title = 'Bir sorun oluştu', text = '', actions = '' } = {}) {
  return `<div class="state state--error" role="alert">
    <div class="state__icon" aria-hidden="true">⚠️</div>
    <h3>${esc(title)}</h3>
    ${text ? `<p>${esc(text)}</p>` : ''}
    ${actions ? `<div class="row">${actions}</div>` : ''}
  </div>`;
}

export function skeletonGrid(count = 8) {
  let html = '';
  for (let i = 0; i < count; i++) {
    html += `<div class="card card--skeleton" aria-hidden="true">
      <div class="card__cover"></div>
      <div class="card__body">
        <div class="skeleton line" style="width:90%"></div>
        <div class="skeleton line" style="width:60%"></div>
      </div>
    </div>`;
  }
  return `<div class="grid" aria-busy="true">${html}</div>`;
}
