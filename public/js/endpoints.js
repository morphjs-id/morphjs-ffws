// =============================================================================
// Daftar kategori & fitur yang tampil di halaman /terminal
// Fitur baru: tambahkan satu objek di "items" kategori yang sesuai.
//   method GET  -> input dikirim sebagai query (?key=value)
//   method POST -> input dikirim sebagai body JSON
// =============================================================================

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
  { id: 'ai', name: 'AI', icon: 'fa-robot', items: [] },
];
