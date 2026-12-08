// =============================================================================
// Route API  ->  semua alamat diawali /api
// Tambahkan endpoint baru di sini (atau pecah jadi file per fitur).
// =============================================================================

import { Router } from 'express';
import { HttpError } from '../utils/httpError.js';
import downloaderRoutes from '../features/downloader/index.js';
import toolsRoutes from '../features/tools/index.js';
import stalkRoutes from '../features/stalk/index.js';

const router = Router();

// Fitur per kategori  ->  /api/<kategori>/<fitur>
router.use('/downloader', downloaderRoutes);
router.use('/tools', toolsRoutes);
router.use('/stalk', stalkRoutes);

// Semua path /api/* yang tidak dikenal dibalas 404 berformat JSON
router.use((req, res, next) => {
  next(new HttpError(404, 'Endpoint API tidak ditemukan'));
});

export default router;
