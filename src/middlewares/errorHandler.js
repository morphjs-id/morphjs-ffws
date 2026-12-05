// =============================================================================
// Penanganan 404 & error global
// - Path /api/*   -> dibalas dalam format JSON
// - Path lainnya  -> dibalas teks biasa (nanti bisa diganti halaman HTML 404)
// =============================================================================

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';
import { HttpError } from '../utils/httpError.js';

const notFoundFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', '404.html');
let notFoundHtml = null;

const escapeHtml = (t) =>
  t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Halaman 404 (public/404.html) dengan nama path yang dibuka dicantumkan. */
async function renderNotFound(req) {
  notFoundHtml ??= await readFile(notFoundFile, 'utf8');
  let p = req.originalUrl.split('?')[0];
  try { p = decodeURIComponent(p); } catch { /* biarkan apa adanya */ }
  if (p.length > 80) p = `${p.slice(0, 80)}…`;
  return notFoundHtml.replace('%PATH%', () => escapeHtml(p));
}

/** Apakah request ini ditujukan ke API? */
function isApiRequest(req) {
  return req.originalUrl.startsWith('/api');
}

/** Dipanggil bila tidak ada route yang cocok. */
export function notFound(req, res, next) {
  next(new HttpError(404, 'Halaman tidak ditemukan'));
}

/** Penangkap semua error (wajib punya 4 parameter agar dikenali Express). */
// eslint-disable-next-line no-unused-vars
export async function errorHandler(err, req, res, next) {
  // Bila respons sudah terlanjur dikirim, serahkan ke handler bawaan Express
  if (res.headersSent) return next(err);

  // Error dari body-parser (mis. JSON rusak) juga membawa `status`
  const status = err.status || err.statusCode || 500;
  const isServerError = status >= 500;

  if (isServerError) console.error(err);

  // Detail error server disembunyikan di produksi
  // (HttpError = pesan buatan sendiri yang aman, jadi tetap ditampilkan)
  const hide = isServerError && config.isProduction && !(err instanceof HttpError);
  const message = hide ? 'Terjadi kesalahan pada server' : err.message;

  if (isApiRequest(req)) {
    return res.status(status).json({
      success: false,
      error: { status, message },
    });
  }

  if (status === 404) {
    try {
      return res.status(404).type('html').send(await renderNotFound(req));
    } catch { /* file 404.html hilang -> pakai teks biasa di bawah */ }
  }

  return res.status(status).type('text/plain').send(`${status} - ${message}`);
}
