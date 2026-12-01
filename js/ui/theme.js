const KEY = 'kitapbul:theme';

export function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#1b211f' : '#1f6f5c');
}

export function initTheme(button) {
  applyTheme(currentTheme());
  if (button) {
    button.addEventListener('click', () => {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(KEY, next); } catch (e) { /* depolama kapalı olabilir */ }
    });
  }
  // Kullanıcı tema seçmediyse sistem değişikliğini takip et
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (e) => {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch (err) { saved = null; }
    if (!saved) applyTheme(e.matches ? 'dark' : 'light');
  };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
}
