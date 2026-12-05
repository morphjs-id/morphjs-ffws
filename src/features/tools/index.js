// =============================================================================
// Kategori: Tools  ->  /api/tools/*
// Fitur baru: buat file di folder ini, lalu daftarkan satu baris di bawah.
// =============================================================================

import { Router } from 'express';
import { rateLimit } from '../../middlewares/rateLimit.js';
import { config } from '../../config/index.js';
import { cekSkinHandler } from './cekskin-mlbb.js';

const router = Router();

// Apikey bypass berlimit -> batasi per IP
const baseLimit = rateLimit({ windowMs: 60_000, max: 8 });
// Permintaan dari Vercel (membawa CEKSKIN_RELAY_KEY yang benar) tidak dihitung per-IP,
// karena pembatasan sudah dilakukan di sisi Vercel.
const limit = (req, res, next) =>
  config.relayKey && req.get('x-relay-key') === config.relayKey ? next() : baseLimit(req, res, next);

router.get('/cekskin-mlbb', limit, cekSkinHandler);
router.post('/cekskin-mlbb', limit, cekSkinHandler);

export default router;
