// =============================================================================
// Creator di semua respons JSON /api/*
// Setelah field "success", otomatis disisipkan "creator" (nama dari config).
// Berlaku untuk endpoint apa pun, baik berhasil maupun gagal (404, 400, 500, dll).
// =============================================================================

import { config } from '../config/index.js';

export function creator(req, res, next) {
  const json = res.json.bind(res);

  res.json = (body) => {
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      const { success, creator: _ignored, ...rest } = body;
      body = 'success' in body
        ? { success, creator: config.creator, ...rest }
        : { creator: config.creator, ...rest };
    }
    return json(body);
  };

  next();
}
