// =============================================================================
// Penggabung seluruh route
// =============================================================================

import { Router } from 'express';
import apiRoutes from './api.js';
import pageRoutes from './pages.js';
import { skinImageHandler } from '../features/tools/skin-image.js';

const router = Router();

router.use('/api', apiRoutes);
router.get('/image/:file', skinImageHandler); // foto skin / profil dari API cek skin
router.use('/', pageRoutes);

export default router;
