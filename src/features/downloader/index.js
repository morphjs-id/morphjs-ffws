// =============================================================================
// Kategori: Downloader  ->  /api/downloader/*
// Fitur baru: buat file di folder ini, lalu daftarkan satu baris di bawah.
// =============================================================================

import { Router } from 'express';
import { tiktokHandler } from './tiktok.js';

const router = Router();

router.get('/tiktok', tiktokHandler);

export default router;
