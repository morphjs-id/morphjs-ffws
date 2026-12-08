// =============================================================================
// Daftar kategori & fitur yang tampil di halaman /terminal
// Fitur baru: tambahkan satu objek di "items" kategori yang sesuai.
//   method GET  -> input dikirim sebagai query (?key=value)
//   method POST -> input dikirim sebagai body JSON
// =============================================================================

// Cek Skin MLBB disembunyikan (private) dulu karena server sumber memblokir Vercel.
// Untuk menampilkannya lagi: ubah ke true (dan nyalakan juga di src/config/features.js).
const ENABLE_CEKSKIN = true;

window.API_CATEGORIES = [
  {
    id: 'downloader',
    name: 'Downloader',
    icon: 'fa-download',
    items: [
      {
        name: 'TikTok',
        method: 'GET',
        path: '/api/downloader/tiktok',
        desc: 'Unduh video atau foto slide TikTok tanpa watermark.',
        params: [{ key: 'url', label: 'Link TikTok', placeholder: 'https://vt.tiktok.com/...' }],
      },
    ],
  },
  {
    id: 'tools',
    name: 'Tools',
    icon: 'fa-screwdriver-wrench',
    items: [
      {
        private: !ENABLE_CEKSKIN,
        name: 'Cek Skin MLBB',
        method: 'GET',
        path: '/api/tools/cekskin-mlbb',
        desc: 'Cek koleksi skin Mobile Legends dari User ID dan Zone ID (lengkap dengan foto skin).',
        params: [
          { key: 'id', label: 'User ID', placeholder: '123456789' },
          { key: 'zone', label: 'Zone ID', placeholder: '1234' },
        ],
      },
    ],
  },
  {
    id: 'telkomsel',
    name: 'Telkomsel Simpati',
    icon: 'fa-sim-card',
    items: [
      {
        name: 'Telkomsel Simpati 1 · Minta OTP',
        method: 'POST',
        path: '/api/tools/telkomsel-simpati/otp',
        desc: 'Khusus kartu TELKOMSEL SIMPATI (prabayar). Langkah 1: kirim kode OTP lewat SMS ke nomor, balasannya berisi signatureOtp.',
        params: [{ key: 'msisdn', label: 'Nomor Simpati', placeholder: '0823xxxxxxxx' }],
      },
      {
        name: 'Telkomsel Simpati 2 · Login OTP',
        method: 'POST',
        path: '/api/tools/telkomsel-simpati/login',
        desc: 'Langkah 2: tukar signatureOtp + kode OTP dari SMS menjadi sessionLogin (berlaku 24 jam).',
        params: [
          { key: 'signatureOtp', label: 'signatureOtp (dari langkah 1)', placeholder: '2524eabcd86e4be7...' },
          { key: 'otp', label: 'Kode OTP dari SMS', placeholder: '123456' },
        ],
      },
      {
        name: 'Telkomsel Simpati 3 · Info Nomor',
        method: 'POST',
        path: '/api/tools/telkomsel-simpati/info',
        desc: 'Langkah 3: masa aktif, pulsa, status, serta sisa kuota internet, telepon, SMS. Cukup sessionLogin, tanpa OTP lagi.',
        params: [{ key: 'sessionLogin', label: 'sessionLogin (dari langkah 2)', placeholder: 'g9QPM0imHrP5yvCy...' }],
      },
      {
        name: 'Telkomsel Simpati 4 · Paket & Harga',
        method: 'POST',
        path: '/api/tools/telkomsel-simpati/paket',
        desc: 'Langkah 4: daftar paket yang bisa dibeli beserta harga, kuota, dan masa aktifnya. Opsional: limit (1-20).',
        params: [
          { key: 'sessionLogin', label: 'sessionLogin (dari langkah 2)', placeholder: 'g9QPM0imHrP5yvCy...' },
          { key: 'limit', label: 'Jumlah paket (opsional)', placeholder: '6' },
        ],
      },
    ],
  },
  {
    id: 'stalk',
    name: 'Stalk',
    icon: 'fa-user-secret',
    items: [
      {
        name: 'Stalk TikTok',
        method: 'GET',
        path: '/api/stalk/tiktok',
        desc: 'Lihat profil akun TikTok dari username: pengikut, mengikuti, total suka, jumlah video, bio, dan foto profil.',
        params: [{ key: 'username', label: 'Username (boleh pakai @)', placeholder: '@thanror_' }],
      },
      {
        name: 'Stalk GitHub',
        method: 'GET',
        path: '/api/stalk/github',
        desc: 'Lihat profil akun GitHub dari username: pengikut, repositori, bintang, kontribusi setahun beserta kalendernya, streak, organisasi, dan semua repositori.',
        params: [{ key: 'username', label: 'Username GitHub', placeholder: 'torvalds' }],
      },
    ],
  },
  { id: 'ai', name: 'AI', icon: 'fa-robot', items: [] },
];

// Fitur yang ditandai private disembunyikan dari halaman terminal.
// Kategori "Tools" ikut hilang selama kosong; muncul lagi otomatis saat ada fitur di dalamnya.
window.API_CATEGORIES.forEach((c) => { c.items = c.items.filter((i) => !i.private); });
window.API_CATEGORIES = window.API_CATEGORIES.filter((c) => c.id !== 'tools' || c.items.length);
