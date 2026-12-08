// =============================================================================
// Daftar apikey neoxr (gratisan, ada limit harian)
// Mau nambah apikey? Tinggal tambah satu baris string di array bawah ini.
// (Opsional) bisa juga lewat .env:  NEOXR_APIKEYS=key1,key2
// =============================================================================

import '../../config/index.js'; // memastikan .env sudah dimuat

export const NEOXR_APIKEYS = [
  'poaVN9',
  'zakkigans12',
  'n0NxvR',
  'NP8VLB',
  '6CGN82',
  // 'tambah-apikey-baru-di-sini',
];

/** Gabungan apikey dari kode + .env, tanpa duplikat. */
export function getApiKeys() {
  const fromEnv = (process.env.NEOXR_APIKEYS ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  return [...new Set([...NEOXR_APIKEYS, ...fromEnv])];
}
