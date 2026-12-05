// =============================================================================
// Skrip build khusus Vercel  (dipanggil lewat "buildCommand" di vercel.json)
//
// Di Vercel, isi folder public/ disajikan langsung oleh CDN, jadi halaman utama
// tidak lewat Express. Akibatnya tulisan %SITE_URL% di public/index.html tidak
// sempat diganti server. Skrip ini menggantinya SAAT BUILD agar tag preview
// link (og:image, dll) memakai alamat website yang lengkap.
//
// Urutan alamat yang dipakai:
//   1. SITE_URL            (isi di Vercel -> Settings -> Environment Variables)
//   2. VERCEL_PROJECT_PRODUCTION_URL / VERCEL_URL  (otomatis dari Vercel)
// =============================================================================

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexFile = path.join(root, 'public', 'index.html');

function resolveSiteUrl() {
  const fromEnv = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) return fromEnv;

  const host =
    process.env.VERCEL_ENV === 'production'
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL;

  return host ? `https://${host}` : '';
}

const siteUrl = resolveSiteUrl();
const html = await readFile(indexFile, 'utf8');

if (!siteUrl) {
  console.warn('[build] SITE_URL belum diisi, %SITE_URL% pada index.html dibiarkan.');
} else {
  await writeFile(indexFile, html.replaceAll('%SITE_URL%', siteUrl));
  console.log(`[build] %SITE_URL% diganti menjadi ${siteUrl}`);
}
