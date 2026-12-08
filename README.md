# MorphJS

Website portofolio + API pribadi, dibangun dengan **Express 5** (ESM, Node.js >= 18).

- `/` — halaman portofolio (perkenalan dan sosial media)
- `/terminal` — Dokumentasi API: daftar endpoint per kategori (scroll), tekan endpoint untuk mencoba, melihat contoh kode, link lengkap, dan respons berwarna
- `/api/*` — REST API

## Menjalankan

```bash
npm install
cp .env.example .env   # lalu sesuaikan isinya
npm run dev            # development (auto-restart)
npm start              # produksi
```

Buka `http://localhost:3000`

## Struktur project

```
public/                     File yang disajikan ke browser
├── index.html              Halaman portofolio
├── terminal.html           Halaman Dokumentasi API (/terminal)
├── favicon.ico
├── css/style.css           Tema (dipakai semua halaman)
├── js/
│   ├── app.js              Skrip bersama: splash, tema warna, jam, visualizer, percikan latar, tombol salin
│   ├── terminal.js         Logika daftar endpoint, panel eksekusi, dan respons
│   └── endpoints.js        Daftar kategori & fitur di halaman /terminal  <- edit saat tambah fitur
└── img/                    Logo MJS (transparan), favicon, gambar preview link

src/
├── server.js               Titik masuk lokal / VPS (app.listen)
├── app.js                  Aplikasi Express (juga titik masuk di Vercel)
├── config/index.js         Pembaca .env
├── routes/
│   ├── index.js            Penggabung route
│   ├── api.js              Endpoint /api/* dan pemasangan kategori
│   └── pages.js            Halaman utama (mengisi alamat untuk preview link)
├── features/               Fitur API, satu folder per kategori
│   └── downloader/
│       ├── index.js        Daftar fitur kategori downloader
│       └── tiktok.js       Fitur TikTok
│   └── tools/
│       ├── index.js        Daftar fitur kategori tools
│       ├── cekskin-mlbb.js Fitur Cek Skin MLBB (API saja)
│       ├── skin-image.js   Foto skin/profil lewat /image/<file> (link sumber diganti)
│       ├── neoxr.js        Cek limit apikey & bypass Turnstile
│       └── neoxr-keys.js   DAFTAR APIKEY neoxr  <- tambah apikey di sini
├── middlewares/            Logger, header keamanan, creator, 404 & error handler
└── utils/httpError.js      Error dengan status code

scripts/vercel-build.js     Dijalankan Vercel saat build
vercel.json                 Konfigurasi Vercel
```

## Endpoint

| Method | Path                        | Keterangan                                   |
| ------ | --------------------------- | -------------------------------------------- |
| GET    | `/api/downloader/tiktok`    | Unduh video / foto slide TikTok (`?url=...`) |
| GET/POST | `/api/tools/cekskin-mlbb` | Cek skin MLBB (`?id=...&zone=...`)           |

Contoh: `/api/downloader/tiktok?url=https%3A%2F%2Fvt.tiktok.com%2FZSg6Xyo51`

## Cek Skin MLBB

Alur setiap request: **cek limit apikey neoxr → bypass Cloudflare Turnstile → request ke sumber data**.
Apikey dipakai bergiliran, yang limit-nya habis dilewati otomatis. Tambah apikey baru di
`src/features/tools/neoxr-keys.js` (atau lewat `.env`: `NEOXR_APIKEYS=key1,key2`).

- Hasil yang sama di-cache 5 menit agar limit apikey tidak cepat habis.
- Maksimal 8 request per menit per IP.
- Semua link foto di respons diganti ke `https://<SITE_URL>/image/<file>`; gambar diambil dari sumber lalu diteruskan oleh route `/image/:file`.
- Bentuk respons mengikuti sumber data: `success`, `player`, `total_heroes_with_skins`, `heroes`.

## Format respons

Semua respons `/api/*` (berhasil maupun gagal) otomatis memuat `creator` setelah `success`, tanpa perlu menulisnya di tiap fitur:

```json
{ "success": true, "creator": "than xs (@thanror)", "data": {} }
```

## Menambah fitur API baru

1. Buat file fitur, mis. `src/features/downloader/instagram.js`, yang mengekspor handler `(req, res)`.
2. Daftarkan di `src/features/downloader/index.js`: `router.get('/instagram', instagramHandler);`
3. Tambahkan satu objek di `public/js/endpoints.js` agar muncul di `/terminal`.

Kategori baru (mis. `ai`, `tools`): buat folder `src/features/<kategori>/` dengan `index.js`, lalu pasang di `src/routes/api.js` lewat `router.use('/<kategori>', ...)`.

## Environment (.env)

| Variabel      | Fungsi                                                          |
| ------------- | --------------------------------------------------------------- |
| `PORT`, `HOST`| Port dan host server                                            |
| `NODE_ENV`    | `development` atau `production`                                 |
| `SITE_NAME`   | Nama website                                                    |
| `CREATOR`     | Nama creator yang tampil di setiap respons API                  |
| `SITE_URL`    | Alamat lengkap (https://domainmu.com), untuk preview link       |
| `CORS_ORIGIN` | Origin yang boleh mengakses API (pisahkan dengan koma, atau `*`) |
| `TRUST_PROXY` | Isi `1` bila di belakang proxy (Nginx / Cloudflare / Vercel)    |

## Deploy ke Vercel

1. Push project ke GitHub (`.env` tidak ikut karena ada di `.gitignore`).
2. Import repository di `vercel.com/new`, lalu Deploy.
3. Isi Environment Variables: `SITE_URL` dan `TRUST_PROXY=1`.

Catatan: file di `public/` disajikan langsung oleh CDN Vercel, sedangkan `/api/*` dijalankan sebagai function. `cleanUrls` di `vercel.json` membuat `/terminal` bisa dibuka tanpa `.html`.

## Catatan

- Express 5: path wildcard harus bernama (`/*splat`), dan error di fungsi `async` otomatis tertangkap.
- Mengubah warna tema: klik titik warna di pojok kanan atas (tersimpan di browser).
