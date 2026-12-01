// Uygulama genel ayarları
export const CONFIG = {
  appName: 'kitapbul',

  // Topluluk veritabanı (Supabase). Bu anahtar herkese açık "publishable" anahtardır;
  // veritabanı satır düzeyi güvenlik (RLS) kurallarıyla korunur.
  supabaseUrl: 'https://tmjjbijalymiqumxozzg.supabase.co',
  supabaseKey: 'sb_publishable_rGllY7Jt0ARpvjOR8ht77Q_ISiVZ2Wk',

  // PDF.js sürümü (CDN)
  pdfjsBase: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38',

  // İsteğe bağlı CORS aracı sunucusu. Boş bırakılırsa kullanılmaz.
  // Örnek: 'https://kitapbul-proxy.kullanici.workers.dev/?url='
  // Doluysa, doğrudan açılamayan PDF'ler bu adres üzerinden yeniden denenir.
  corsProxy: '',

  // Ağ istekleri için zaman aşımı (ms)
  requestTimeout: 12000,

  // Kaynak başına sayfa boyutu
  pageSize: 20
};

export const SOURCES = {
  cm: { key: 'cm', label: 'Topluluk', short: 'Topluluk' },
  ia: { key: 'ia', label: 'Internet Archive', short: 'Archive' },
  ol: { key: 'ol', label: 'Open Library', short: 'Open Library' },
  gx: { key: 'gx', label: 'Project Gutenberg (Gutendex)', short: 'Gutenberg' },
  url: { key: 'url', label: 'Doğrudan bağlantı', short: 'Bağlantı' }
};

export const CATEGORIES = [
  { key: 'edebiyat', label: 'Edebiyat', en: 'fiction' },
  { key: 'bilim', label: 'Bilim', en: 'science' },
  { key: 'tarih', label: 'Tarih', en: 'history' },
  { key: 'felsefe', label: 'Felsefe', en: 'philosophy' },
  { key: 'din', label: 'Din', en: 'religion' },
  { key: 'cocuk', label: 'Çocuk', en: 'children' },
  { key: 'egitim', label: 'Eğitim', en: 'education' },
  { key: 'teknoloji', label: 'Teknoloji', en: 'technology' },
  { key: 'sanat', label: 'Sanat', en: 'art' },
  { key: 'saglik', label: 'Sağlık', en: 'medicine' },
  { key: 'ekonomi', label: 'Ekonomi', en: 'economics' },
  { key: 'diger', label: 'Diğer', en: '' }
];

// İki harfli kod -> görünen ad, Open Library / MARC kodu, Internet Archive değerleri
export const LANGUAGES = [
  { code: 'tr', label: 'Türkçe', marc: 'tur', ia: ['tur', 'Turkish', 'tr'] },
  { code: 'en', label: 'İngilizce', marc: 'eng', ia: ['eng', 'English', 'en'] },
  { code: 'de', label: 'Almanca', marc: 'ger', ia: ['ger', 'German', 'de', 'deu'] },
  { code: 'fr', label: 'Fransızca', marc: 'fre', ia: ['fre', 'French', 'fr', 'fra'] },
  { code: 'es', label: 'İspanyolca', marc: 'spa', ia: ['spa', 'Spanish', 'es'] },
  { code: 'it', label: 'İtalyanca', marc: 'ita', ia: ['ita', 'Italian', 'it'] },
  { code: 'ru', label: 'Rusça', marc: 'rus', ia: ['rus', 'Russian', 'ru'] },
  { code: 'ar', label: 'Arapça', marc: 'ara', ia: ['ara', 'Arabic', 'ar'] },
  { code: 'fa', label: 'Farsça', marc: 'per', ia: ['per', 'Persian', 'fa', 'fas'] },
  { code: 'ota', label: 'Osmanlıca', marc: 'ota', ia: ['ota', 'Ottoman Turkish'] }
];

export const LICENSES = [
  { key: 'kamu-mali', label: 'Kamu malı (telif süresi dolmuş)' },
  { key: 'cc0', label: 'CC0 (hiçbir hak saklı değil)' },
  { key: 'cc-by', label: 'CC BY' },
  { key: 'cc-by-sa', label: 'CC BY-SA' },
  { key: 'cc-by-nc', label: 'CC BY-NC' },
  { key: 'cc-by-nc-sa', label: 'CC BY-NC-SA' },
  { key: 'kendi-eserim', label: 'Kendi eserim, paylaşım iznim var' },
  { key: 'acik-erisim', label: 'Yayıncı tarafından açık erişim' }
];

export const SIZE_FILTERS = [
  { key: '', label: 'Tümü' },
  { key: 'kucuk', label: '5 MB altı', min: 0, max: 5 * 1024 * 1024 },
  { key: 'orta', label: '5–25 MB', min: 5 * 1024 * 1024, max: 25 * 1024 * 1024 },
  { key: 'buyuk', label: '25 MB üstü', min: 25 * 1024 * 1024, max: Infinity }
];

export const SORTS = [
  { key: 'alaka', label: 'En uygun' },
  { key: 'populer', label: 'En popüler' },
  { key: 'yeni', label: 'En yeni' },
  { key: 'eski', label: 'En eski' },
  { key: 'baslik', label: 'Başlık (A–Z)' }
];
