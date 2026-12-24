# lnreader-repo
Anjay


URL untuk ditambahkan di LNReader (Pengaturan > Repositori):

    https://raw.githubusercontent.com/cocdoanggguling-blip/lnreader-repo/main/plugins.min.json

Isi:

- Enuma Novel (enuma.id): daftar novel, pencarian, dan isi bab. Teks bab situs
  berbahasa Inggris dan diterjemahkan otomatis ke Bahasa Indonesia; matikan lewat
  saklar "Tampilkan teks asli" di pengaturan plugin. Bab VIP / berkode akses
  tidak dibuka paksa.
- BaiLianTales (bailiantales.com): daftar novel (filter genre / tamat), pencarian, dan isi bab.
  Teks bab situs berbahasa Inggris dan diterjemahkan otomatis ke Bahasa Indonesia; matikan lewat
  saklar "Tampilkan teks asli" di pengaturan plugin. Bab berbayar / berjadwal tidak dibuka paksa
  (disembunyikan dari daftar bab, atau tampilkan lewat saklar "Tampilkan bab terkunci").
- Konkon (konkon.ink): daftar novel, pencarian, dan isi bab. Teks ditampilkan apa adanya (tanpa terjemahan).
  Bab terkunci (berbayar / perlu login) tetap tampil di daftar bab dengan tanda gembok 🔒; membukanya
  hanya menampilkan pesan bahwa bab itu terkunci (tidak dibuka paksa).
- Tiny Translation (tinytranslation.xyz): daftar novel (dari beranda), pencarian, dan isi bab. Teks bab situs
  berbahasa Inggris dan diterjemahkan otomatis ke Bahasa Indonesia; matikan lewat saklar "Tampilkan teks asli"
  di pengaturan plugin. Iklan, blok promosi, dan navigasi Prev/ToC/Next di bab dibuang. Pencarian hanya menampilkan
  seri (bab tunggal tidak ikut).
- wuxiaworldv2 (wuxiaworld.eu): daftar novel (filter genre dan tag, bisa diurutkan), pencarian, detail, daftar bab (100 bab per halaman),
  dan isi bab. Teks ditampilkan apa adanya (tanpa terjemahan).
- Fictionaholic (18.foxaholic.com): daftar novel (urutan, filter genre / status / konten dewasa), pencarian, detail,
  daftar bab, dan isi bab. Teks ditampilkan apa adanya (tanpa terjemahan). Bab terkunci (premium / koin) tetap tampil
  di daftar bab dengan tanda gembok 🔒; membukanya hanya menampilkan pesan bahwa bab itu terkunci (tidak dibuka paksa).
  Situs memakai Cloudflare: kalau diblokir, buka lewat tombol WebView sekali lalu muat ulang.
- Gakaholic (global.foxaholic.com): daftar novel (urutan, filter genre / bahasa terjemahan: Indonesia, Malay, Prancis,
  Portugis, Rusia, Spanyol, dll.), pencarian, detail, daftar bab, dan isi bab. Teks ditampilkan apa adanya (tanpa terjemahan).
  Bab terkunci (premium / koin) tetap tampil di daftar bab dengan tanda gembok 🔒; membukanya hanya menampilkan pesan
  bahwa bab itu terkunci (tidak dibuka paksa). Situs memakai Cloudflare: kalau diblokir, buka lewat tombol WebView
  sekali lalu muat ulang.
- fansmtl(id) (fanmtl.com): salinan plugin resmi Fans MTL (daftar novel, filter, pencarian, detail, daftar bab).
  Isi bab diterjemahkan ke Bahasa Indonesia sebelum disimpan. Ada jeda antar request dan batas 300 request per hari;
  kalau terjemahan gagal, bab tidak disimpan.
- justnovelpia (fucknovelpia.com): salinan plugin resmi FuckNovelpia dari lnreader/lnreader-plugins (MIT) dengan perbaikan
  pencarian: hasil diurutkan "Best match" (sort=relevance, bukan "Newest" lagi), halaman 2 dst. di hasil pencarian tidak
  kosong lagi (pager situs sudah ganti markup), dan link novel absolut ikut dinormalkan. Teks ditampilkan apa adanya
  (tanpa terjemahan). Situs memakai Cloudflare: kalau bab diblokir, buka bab lewat tombol WebView lalu coba lagi.
- Dumah's Translations (dumahstranslations.wordpress.com): daftar novel (diambil dari halaman "Novels" situs, bisa difilter per tag
  dan diurutkan), pencarian (judul + pencarian situs), detail (judul Jepang, sinopsis, tag, status), daftar bab (dari "Table of Contents"
  tiap novel), dan isi bab. Teks ditampilkan apa adanya (tanpa terjemahan); baris navigasi "Index | next>" di akhir bab dibuang.
  Bab yang dihosting di situs lain (tautan eksternal) tidak masuk daftar bab, dan pos berkata sandi tidak dibuka paksa.

- Kaori Translation (kaoritranslation.blogspot.com): salinan plugin dari rickyond/plugnovindo dengan perbaikan daftar bab
  (semua post dalam label seri diambil; link "Previous/Next Chapter" tidak lagi dianggap daftar bab).
- JP Translations for Fun (jptranslation5.wordpress.com): daftar novel, pencarian judul, detail, daftar bab per volume
  (termasuk bab lanjutan di Blogspot penerjemah), dan isi bab. Teks ditampilkan apa adanya (tanpa terjemahan).
