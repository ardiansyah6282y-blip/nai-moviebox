# Nai MovieBox

Website nonton film/series/anime dari scraper MovieBox01 karya Fauzan
(`scraper/moviebox01.js`, watermark dipertahankan persis).

- Beranda (sections), trending, hot search, katalog film/series/anime
  menyeluruh (semua 100 halaman/channel yang bisa dijangkau API filter x
  sort Latest/Hot/Rating, akumulasi antar-run, dedupe per subjectId),
  pencarian, filter genre/tipe/bahasa, detail + cast + rekomendasi.
- Varian dub/sub berlabel bahasa adalah entri katalog tersendiri
  (mis. [English], Indonesian dub dari filter classify semua halaman
  movie+series, varian dub dari detail); filter "Indonesia" dan pencarian
  "indonesia" menangkap dub/sub Indonesia.
- Player internal untuk judul teratas: pilihan kualitas 360p–1080p,
  subtitle Indonesia/Inggris (SRT dikonversi ke VTT), season/episode picker,
  lanjut nonton (localStorage). Judul/episode di luar prefetch memakai
  fallback deep-link ke halaman judul sumber.
- Data diperbarui GitHub Actions tiap 6 jam (`update-data.yml`),
  stream judul teratas di-refresh tiap 2 jam (`update-streams.yml`,
  prioritas varian dub Indonesia + trending, cap 30 judul / 5 episode
  awal / 120 panggilan, pacing anti rate-limit).
- Deploy: GitHub Pages (Source: GitHub Actions).

Lokal: `npm install && npm run update-data && npm run update-streams`,
lalu serve folder ini sebagai static site.
