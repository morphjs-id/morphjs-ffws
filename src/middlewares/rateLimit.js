// =============================================================================
// Pembatas request sederhana per IP (di memori, tanpa library).
// Dipakai untuk endpoint yang memakai apikey berlimit supaya tidak cepat habis.
// Catatan: di Vercel hitungan ini per instance function, jadi sifatnya "ala kadarnya".
// =============================================================================

import { HttpError } from '../utils/httpError.js';

/**
 * @param {{ windowMs?: number, max?: number }} opts
 */
export function rateLimit({ windowMs = 60_000, max = 10 } = {}) {
  const hits = new Map(); // ip -> { count, reset }

  setInterval(() => {
    const now = Date.now();
    for (const [ip, h] of hits) if (h.reset <= now) hits.delete(ip);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    let h = hits.get(req.ip);
    if (!h || h.reset <= now) {
      h = { count: 0, reset: now + windowMs };
      hits.set(req.ip, h);
    }
    if (++h.count > max) {
      res.setHeader('Retry-After', Math.ceil((h.reset - now) / 1000));
      throw new HttpError(429, 'Terlalu banyak permintaan, coba lagi sebentar lagi');
    }
    next();
  };
}
