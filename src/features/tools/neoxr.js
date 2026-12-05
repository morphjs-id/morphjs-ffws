// =============================================================================
// Klien API neoxr (https://api.neoxr.eu)
//   - checkKey()   : cek sisa limit sebuah apikey
//   - getToken()   : bypass Cloudflare Turnstile -> token sekali pakai
//
// Urutan kerja (sesuai permintaan): SEBELUM request bypass, apikey SELALU dicek dulu.
// Apikey dipakai bergiliran (round-robin); yang limit-nya habis dilewati.
// =============================================================================

import { HttpError } from '../../utils/httpError.js';
import { getApiKeys } from './neoxr-keys.js';

const BASE = 'https://api.neoxr.eu/api';
const CHECK_TIMEOUT = 10_000;
const BYPASS_TIMEOUT = 60_000;
const EXHAUSTED_COOLDOWN = 5 * 60_000; // apikey yang limit-nya habis dilewati 5 menit

let cursor = 0; // penunjuk giliran apikey
const exhaustedUntil = new Map(); // apikey -> timestamp boleh dicek lagi

async function getJson(url, timeout) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  return res.json().catch(() => null);
}

/** Cek sisa limit apikey. Mengembalikan angka sisa limit, atau null bila gagal dicek. */
export async function checkKey(apikey) {
  try {
    const json = await getJson(`${BASE}/check?apikey=${encodeURIComponent(apikey)}`, CHECK_TIMEOUT);
    if (!json?.status) return null;
    return Number(json.data?.limit ?? 0);
  } catch {
    return null;
  }
}

/** Menandai apikey habis limit sementara waktu. */
export function markExhausted(apikey) {
  exhaustedUntil.set(apikey, Date.now() + EXHAUSTED_COOLDOWN);
}

/**
 * Cari apikey yang masih punya limit (dicek langsung ke API neoxr).
 * @param {Set<string>} [skip] apikey yang tidak boleh dipakai lagi pada request ini
 * @returns {Promise<{ apikey: string, remaining: number }>}
 */
export async function pickKey(skip = new Set()) {
  const keys = getApiKeys();
  if (!keys.length) throw new HttpError(503, 'Belum ada apikey bypass yang dikonfigurasi');

  const start = cursor++ % keys.length;
  for (let i = 0; i < keys.length; i++) {
    const apikey = keys[(start + i) % keys.length];
    if (skip.has(apikey)) continue;
    if ((exhaustedUntil.get(apikey) ?? 0) > Date.now()) continue;

    const remaining = await checkKey(apikey); // <-- cek dulu sebelum dipakai
    if (remaining === null) continue; // apikey tidak valid / API sedang bermasalah
    if (remaining <= 0) {
      markExhausted(apikey);
      continue;
    }
    return { apikey, remaining };
  }
  throw new HttpError(503, 'Semua apikey bypass sedang habis limit, coba lagi nanti');
}

/** Bypass Cloudflare Turnstile -> token. */
export async function getToken({ apikey, url, sitekey }) {
  const qs = new URLSearchParams({ url, sitekey, apikey });
  let json;
  try {
    json = await getJson(`${BASE}/bypass-turnstile?${qs}`, BYPASS_TIMEOUT);
  } catch {
    throw new HttpError(504, 'Layanan bypass tidak merespons, coba lagi nanti');
  }
  const token = json?.data?.token;
  if (!json?.status || !token) {
    // Kemungkinan limit habis di tengah jalan -> lewati apikey ini dulu
    markExhausted(apikey);
    throw new HttpError(502, 'Gagal mendapatkan token bypass');
  }
  return token;
}
