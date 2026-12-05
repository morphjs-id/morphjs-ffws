// =============================================================================
// Konfigurasi aplikasi
// Semua nilai dibaca dari environment (.env) di satu tempat ini saja,
// sehingga file lain cukup meng-import `config` tanpa menyentuh process.env.
// =============================================================================

import 'dotenv/config'; // memuat isi file .env ke process.env

/**
 * Mengubah string dipisah koma menjadi array yang rapi.
 * @param {string | undefined} value
 * @returns {string[]}
 */
function parseList(value) {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Mengubah nilai TRUST_PROXY menjadi format yang dimengerti Express.
 * @param {string | undefined} value
 * @returns {boolean | number | string}
 */
function parseTrustProxy(value) {
  if (!value || value === 'false') return false;
  if (value === 'true') return true;
  if (/^\d+$/.test(value)) return Number(value);
  return value; // daftar IP / subnet
}

const env = process.env.NODE_ENV || 'development';

export const config = Object.freeze({
  env,
  isProduction: env === 'production',

  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT) || 3000,

  siteName: process.env.SITE_NAME || 'MorphJS',

  // Nama pembuat yang dicantumkan di setiap respons API
  creator: process.env.CREATOR || 'than xs (@thanror)',

  // Alamat lengkap website, mis. https://domainku.com (tanpa garis miring di akhir).
  // Dipakai untuk preview link. Bila kosong, diambil otomatis dari request.
  siteUrl: (process.env.SITE_URL || '').replace(/\/+$/, ''),

  // (Opsional) Alamat server "pekerja" yang menjalankan project ini di jaringan lain
  // (mis. Termux + Cloudflare tunnel). Bila diisi, cek skin & foto diambil lewat sana.
  relayUrl: (process.env.CEKSKIN_RELAY_URL || '').replace(/\/+$/, ''),
  relayKey: process.env.CEKSKIN_RELAY_KEY || '',

  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),

  // Bila kosong, otomatis diizinkan semua origin ('*')
  corsOrigins: parseList(process.env.CORS_ORIGIN || '*'),
});
