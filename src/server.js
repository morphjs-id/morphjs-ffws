// =============================================================================
// Titik masuk untuk lokal / VPS  ->  jalankan dengan: npm start  /  npm run dev
// (Di Vercel file ini tidak dipakai; Vercel langsung memakai src/app.js.)
// =============================================================================

import app from './app.js';
import { config } from './config/index.js';

const server = app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error('Gagal menjalankan server:', error);
    process.exit(1);
  }
  console.log(`[${config.env}] ${config.siteName} berjalan di http://localhost:${config.port}`);
});

// --- Mematikan server dengan rapi (Ctrl+C / restart PM2 / Docker) -----------
function shutdown(signal) {
  console.log(`\n${signal} diterima, menutup server...`);

  server.close(() => {
    console.log('Server berhenti.');
    process.exit(0);
  });

  // Bila ada koneksi yang menggantung, paksa berhenti setelah 10 detik
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});
