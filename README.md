# kitapbul

Açık erişimli PDF kitapları ve belgeleri arayan, tarayıcıda **indirmeden okutan** ve topluluğun yasal PDF bağlantılarını paylaşabildiği, mobil öncelikli bir web uygulaması (PWA).

**Canlı adres:** https://malisah61.github.io/kitapbul/

## Özellikler

- **Çok kaynaklı arama:** Internet Archive, Open Library, Project Gutenberg (Gutendex) ve topluluk veritabanında aynı anda arama. Kategori, dil, yıl aralığı, dosya boyutu ve kaynak filtreleri; uygunluk, popülerlik, yıl ve başlığa göre sıralama. Aynı kitap iki kaynakta varsa tek gösterilir. Bir kaynak çökerse diğerleri çalışmaya devam eder.
- **PDF okuyucu (PDF.js):** sayfa sayfa gösterim, sayfaya atlama, yakınlaştırma (düğme, `+`/`-`, Ctrl+tekerlek), genişliğe/sayfaya sığdırma, tam ekran (iPhone'da CSS ile), kaydırarak sayfa çevirme, klavye kısayolları (← → Home End F), **kaldığın sayfayı hatırlama**.
- **Koleksiyon:** favoriler, sıralanabilir okuma listesi (okundu işaretleme), okuma geçmişi, tek tıkla paylaşım bağlantısı, JSON yedek alma/geri yükleme.
- **Topluluk paylaşımı:** başlık, yazar, açıklama, kapak, etiket, kategori, dil, lisans ve kaynak bağlantısıyla PDF ekleme. Bağlantı kontrolü + ilk sayfa önizlemesi, aynı PDF'in tekrar eklenmesini engelleme, zorunlu yasal onay.
- **Hukuki güvenlik:** yalnızca serbest erişimli dosyalar listelenir (ödünç verilen kitaplar hariç). Bozuk bağlantı ve telif/DMCA bildirimi formu; 3 bildirim (telif için 2) alan topluluk kaydı otomatik gizlenir.
- **Mobil öncelikli arayüz:** alt menü, karanlık/aydınlık tema (sistem temasını izler), çevrimdışı uyarısı, ana ekrana eklenebilir PWA.

## Teknoloji

- Derleme gerektirmeyen saf HTML + CSS + JavaScript (ES modülleri)
- [PDF.js](https://mozilla.github.io/pdf.js/) 4.10 (legacy sürüm, eski telefonlarla uyumlu), jsDelivr CDN üzerinden
- [Supabase](https://supabase.com) (topluluk ve bildirim tabloları, satır düzeyi güvenlik / RLS). SDK yerine doğrudan REST API kullanılır.
- GitHub Pages (her `main` güncellemesinde `.github/workflows/pages.yml` ile otomatik yayın)

## Klasör yapısı

```
index.html            Uygulama kabuğu
manifest.json, sw.js  PWA (çevrimdışı kabuk önbelleği)
assets/icons/         Uygulama simgeleri
css/                  base (tema değişkenleri) · layout · components
js/app.js             Yönlendirici (#/ara, #/kitap/:id, #/oku/:id, #/topluluk, #/ekle, #/koleksiyon, #/bildir, #/hakkinda)
js/config.js          Ayarlar (Supabase, PDF.js, kategoriler, diller, lisanslar)
js/utils.js           Yardımcılar (güvenli fetch, hata mesajları, biçimlendirme)
js/search/            Kaynak adaptörleri + birleştirici arama oturumu
js/reader/            PDF.js okuyucu sınıfı
js/store/             local.js (tarayıcı depolama) · remote.js (Supabase)
js/ui/                Kart, durum ekranları, bildirim (toast), tema
js/views/             Sayfalar
supabase/schema.sql   Veritabanı şeması (kayıt amaçlı)
```

## Yerelde çalıştırma

ES modülleri `file://` üzerinden çalışmaz; basit bir sunucu yeterli:

```bash
python3 -m http.server 8080
# http://localhost:8080 adresini aç
```

## Moderasyon

Paylaşımlar ve bildirimler Supabase panelinde **kitapbul** projesinin `books` ve `reports` tablolarında görünür. Bir kaydı elle gizlemek için `books.status` değerini `hidden`, geri açmak için `active` yap.

## Bilinen kısıt: CORS

Bazı siteler dosyalarının başka sitelerde açılmasına izin vermez. Bu durumda okuyucu çökmeden "Kaynağında aç / İndir" seçeneklerini gösterir. İstenirse `js/config.js` içindeki `corsProxy` alanına bir aracı sunucu (ör. Cloudflare Worker) adresi yazılarak bu dosyalar da okuyucuda açılabilir.
