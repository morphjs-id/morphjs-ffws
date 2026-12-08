// =============================================================================
// Kategori: Stalk  ->  /api/stalk/*
// Fitur baru: buat file di folder ini, lalu daftarkan satu baris di bawah.
// =============================================================================

import { Router } from 'express';
import { rateLimit } from '../../middlewares/rateLimit.js';
import { tiktokStalkHandler } from './tiktok.js';
import { githubStalkHandler } from './github.js';

const router = Router();

const limit = rateLimit({ windowMs: 60_000, max: 15 });
router.get('/tiktok', limit, tiktokStalkHandler);
router.post('/tiktok', limit, tiktokStalkHandler);

router.get('/github', limit, githubStalkHandler);
router.post('/github', limit, githubStalkHandler);

export default router;
