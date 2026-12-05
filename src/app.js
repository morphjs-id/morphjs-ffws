// =============================================================================
// Pembuat aplikasi Express
// Dipisah dari server.js agar mudah diuji dan dikembangkan.
//
// File ini juga menjadi titik masuk di Vercel: Vercel mencari file yang meng-import
// "express" dan mengekspor aplikasinya sebagai default export (lihat paling bawah).
// =============================================================================

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';

import { config } from './config/index.js';
import { creator } from './middlewares/creator.js';
import { errorHandler, notFound } from './middlewares/errorHandler.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { securityHeaders } from './middlewares/securityHeaders.js';
import routes from './routes/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');

export function createApp() {
  const app = express();

  // --- Pengaturan dasar -----------------------------------------------------
  app.disable('x-powered-by'); // sembunyikan info "Express"
  app.set('trust proxy', config.trustProxy);

  // --- Middleware -----------------------------------------------------------
  app.use(securityHeaders);
  app.use(
    cors({
      origin: config.corsOrigins.includes('*') ? '*' : config.corsOrigins,
    }),
  );
  app.use(requestLogger);
  app.use('/api', creator); // sisipkan "creator" di semua respons API
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  // --- File statis (html, css, js, gambar) ----------------------------------
  app.use(
    express.static(publicDir, {
      extensions: ['html'], // /tentang  ->  /tentang.html
      index: false, // halaman utama (/) dirender oleh routes/pages.js
      maxAge: config.isProduction ? '1d' : 0,
    }),
  );

  // --- Route ----------------------------------------------------------------
  app.use(routes);

  // --- 404 & error (harus paling akhir) -------------------------------------
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

// Aplikasi siap pakai. Vercel membaca default export ini, sedangkan
// server.js (untuk VPS / lokal) memakainya lalu memanggil app.listen().
const app = createApp();

export default app;
