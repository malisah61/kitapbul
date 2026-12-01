// Hakkında ve kullanım koşulları
export function renderAbout(view) {
  view.innerHTML = `<article class="prose panel">
    <h1>kitapbul hakkında</h1>
    <p>kitapbul, internetteki açık erişimli kitapları ve belgeleri tek yerden aramanı ve dosyayı indirmeden tarayıcında okumanı sağlayan ücretsiz bir arama aracıdır.</p>

    <h2>Hangi kaynakları kullanıyor?</h2>
    <ul>
      <li><a href="https://archive.org" target="_blank" rel="noopener noreferrer">Internet Archive</a> — yalnızca ödünç verme kısıtı olmayan, serbest erişimli metinler</li>
      <li><a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a> — herkese açık taranmış kitaplar</li>
      <li><a href="https://www.gutenberg.org" target="_blank" rel="noopener noreferrer">Project Gutenberg</a> (<a href="https://gutendex.com" target="_blank" rel="noopener noreferrer">Gutendex</a> üzerinden) — telif süresi dolmuş klasikler</li>
      <li>Topluluk paylaşımları — kullanıcıların eklediği açık lisanslı PDF bağlantıları</li>
    </ul>

    <h2>Dosyalar nerede duruyor?</h2>
    <p>kitapbul hiçbir dosyayı kendi sunucusunda barındırmaz. PDF'ler kaynak sitelerden doğrudan tarayıcına gelir. Bazı siteler dosyalarının başka sitelerde gösterilmesine izin vermez; bu durumda dosyayı kaynağında açman ya da indirmen gerekir.</p>

    <h2>Paylaşım kuralları</h2>
    <ul>
      <li>Yalnızca kamu malı (telif süresi dolmuş), Creative Commons lisanslı, yayıncısı tarafından açık erişime sunulmuş ya da kendi hazırladığın içerikleri paylaş.</li>
      <li>Telifli kitapların izinsiz kopyalarını paylaşmak yasaktır; bu tür kayıtlar kaldırılır.</li>
      <li>Çok sayıda bozuk bağlantı ya da telif bildirimi alan paylaşımlar otomatik olarak gizlenir.</li>
    </ul>

    <h2>Telif hakkı ve içerik kaldırma (DMCA)</h2>
    <p>Hak sahibiysen ve eserinin izinsiz listelendiğini düşünüyorsan <a href="#/bildir?tur=telif-dmca">kaldırma bildirimi</a> gönder. Topluluk paylaşımları inceleme süresince gizlenir. Dış kaynaklarda barındırılan dosyalar için ilgili kaynağa da başvurmalısın.</p>

    <h2>Gizlilik</h2>
    <p>Hesap gerekmez. Favorilerin, okuma listen ve okuma geçmişin yalnızca senin tarayıcında saklanır. Paylaşım ve bildirim formlarına yazdıkların topluluk veritabanına kaydedilir; e-posta adresin herkese gösterilmez.</p>

    <h2>Uygulama olarak yükle</h2>
    <p>kitapbul bir PWA'dır: tarayıcı menüsünden “Ana ekrana ekle” ya da “Uygulamayı yükle” seçeneğiyle telefonuna veya bilgisayarına uygulama gibi kurabilirsin.</p>
  </article>`;
}
