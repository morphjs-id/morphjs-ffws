// =============================================================================
// Route halaman website
// Halaman utama (/) dirender dari public/index.html. Tulisan %SITE_URL% di
// dalamnya diganti dengan alamat website agar preview link (og:image, dll)
// memakai alamat lengkap — syarat dari WhatsApp, Telegram, dan Discord.
// =============================================================================

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { config } from '../config/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.join(__dirname, '..', '..', 'public', 'index.html');

const router = Router();
let cachedTemplate = null;

/** Baca index.html. Di produksi di-cache, di development dibaca ulang tiap request. */
async function loadTemplate() {
  if (config.isProduction && cachedTemplate) return cachedTemplate;
  const html = await readFile(indexPath, 'utf8');
  if (config.isProduction) cachedTemplate = html;
  return html;
}

/** Alamat website: dari SITE_URL, atau otomatis dari request bila kosong. */
function resolveSiteUrl(req) {
  if (config.siteUrl) return config.siteUrl;

  const host = req.get('host') ?? '';
  // Validasi sederhana agar header Host palsu tidak bisa menyusupkan karakter aneh
  return /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `${req.protocol}://${host}` : '';
}

// GET /  ->  halaman utama
router.get('/', async (req, res) => {
  const template = await loadTemplate();
  res.type('html').send(template.replaceAll('%SITE_URL%', resolveSiteUrl(req)));
});

export default router;
