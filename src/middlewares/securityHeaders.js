// =============================================================================
// Header keamanan dasar
// Versi ringan tanpa library tambahan. Bila nanti butuh yang lebih lengkap
// (mis. Content-Security-Policy), bisa diganti dengan "helmet".
// =============================================================================

import { config } from '../config/index.js';

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // HSTS hanya dikirim di produksi dan saat koneksi memang HTTPS
  if (config.isProduction && req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }

  next();
}
