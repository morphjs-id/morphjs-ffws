// =============================================================================
// Kategori: Tools  ->  /api/tools/*
// Fitur baru: buat file di folder ini, lalu daftarkan satu baris di bawah.
// =============================================================================

import { Router } from 'express';
import { config } from '../../config/index.js';
import { features } from '../../config/features.js';
import { rateLimit } from '../../middlewares/rateLimit.js';
import { cekSkinHandler } from './cekskin-mlbb.js';
import { infoHandler, loginHandler, otpHandler, paketHandler } from './telkomsel-simpati.js';

const router = Router();

// ---------------------------------------------------------------------------
// Cek Skin MLBB  (PRIVATE selama features.cekskin = false -> route tidak dipasang)
// Cara menyalakan lagi: lihat src/config/features.js
// ---------------------------------------------------------------------------
if (features.cekskin) {
  const baseLimit = rateLimit({ windowMs: 60_000, max: 8 });
  // Permintaan dari Vercel (membawa CEKSKIN_RELAY_KEY yang benar) tidak dihitung per-IP,
  // karena pembatasan sudah dilakukan di sisi Vercel.
  const limit = (req, res, next) =>
    config.relayKey && req.get('x-relay-key') === config.relayKey ? next() : baseLimit(req, res, next);

  router.get('/cekskin-mlbb', limit, cekSkinHandler);
  router.post('/cekskin-mlbb', limit, cekSkinHandler);
}

// ---------------------------------------------------------------------------
// Cek Info Nomor Telkomsel SIMPATI  ->  /api/tools/telkomsel-simpati/*
// ---------------------------------------------------------------------------
router.post('/telkomsel-simpati/otp', rateLimit({ windowMs: 60_000, max: 3 }), otpHandler);
router.post('/telkomsel-simpati/login', rateLimit({ windowMs: 60_000, max: 10 }), loginHandler);
const infoLimit = rateLimit({ windowMs: 60_000, max: 20 });
router.get('/telkomsel-simpati/info', infoLimit, infoHandler);
router.post('/telkomsel-simpati/info', infoLimit, infoHandler);
router.get('/telkomsel-simpati/paket', infoLimit, paketHandler);
router.post('/telkomsel-simpati/paket', infoLimit, paketHandler);

export default router;
