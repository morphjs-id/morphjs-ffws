// =============================================================================
// Cek Skin MLBB
//   GET  /api/tools/cekskin-mlbb?id=<user id>&zone=<zone id>
//   POST /api/tools/cekskin-mlbb   body JSON: { "id": "...", "zone": "..." }
//
// Alur: cek apikey neoxr -> bypass Cloudflare Turnstile -> request ke sumber data.
// Bentuk respons SAMA dengan sumber data (success, player, total_heroes_with_skins,
// heroes), hanya saja semua link foto diganti ke alamat website sendiri (/image/...).
// =============================================================================

import { config } from '../../config/index.js';
import { HttpError } from '../../utils/httpError.js';
import { getToken, markExhausted, pickKey } from './neoxr.js';
import { rewriteImageUrls } from './skin-image.js';

const ORIGIN = 'https://kyuurzy.sang.ceo';
const UPSTREAM = `${ORIGIN}/api/mlbb/cekskin`;
const SITEKEY = '0x4AAAAAAGTiwlbRYEyMgrdE';
const ATTEMPTS = 2; // token turnstile ditolak -> coba sekali lagi dengan token baru

const CACHE_TTL = 5 * 60_000; // hasil sama dipakai ulang 5 menit (hemat limit apikey)
const CACHE_MAX = 200;

const UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36';

const cache = new Map(); // "id:zone" -> { at, data }
const inflight = new Map(); // "id:zone" -> Promise (request kembar digabung)

/** Ambil id & zone dari query atau body (mendukung nama id/userId dan zone/zoneId). */
function parseInput(req) {
  const src = { ...(req.body ?? {}), ...req.query };
  const id = String(src.id ?? src.userId ?? src.user_id ?? '').trim();
  const zone = String(src.zone ?? src.zoneId ?? src.zone_id ?? '').trim();

  if (!/^\d{5,12}$/.test(id)) throw new HttpError(400, 'Parameter "id" wajib berisi User ID (angka)');
  if (!/^\d{1,6}$/.test(zone)) throw new HttpError(400, 'Parameter "zone" wajib berisi Zone ID (angka)');
  return { id, zone };
}

/** Satu kali percobaan: token baru -> request ke sumber data. */
async function attempt(id, zone, usedKeys) {
  const { apikey } = await pickKey(usedKeys); // apikey dicek limit-nya dulu di sini
  usedKeys.add(apikey);
  const turnstileToken = await getToken({ apikey, url: ORIGIN, sitekey: SITEKEY });

  let res;
  try {
    res = await fetch(UPSTREAM, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
        'sec-ch-ua-platform': '"Android"',
        'sec-ch-ua-mobile': '?1',
        origin: ORIGIN,
        'sec-fetch-site': 'same-origin',
        'sec-fetch-mode': 'cors',
        'sec-fetch-dest': 'empty',
        referer: `${ORIGIN}/`,
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify({ userId: id, zoneId: zone, website: '', turnstileToken }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new HttpError(504, 'Server sumber tidak merespons, coba lagi nanti');
  }

  const raw = await res.text().catch(() => '');
  let json = null;
  try { json = JSON.parse(raw); } catch { /* bukan JSON (mis. halaman blokir Cloudflare) */ }
  if (res.ok && json?.success && json.player) return json;

  const msg = json?.message ?? json?.error?.message ?? (typeof json?.error === 'string' ? json.error : '');
  // Log lengkap ke Vercel Logs supaya penyebab sebenarnya kelihatan
  console.error(
    `[cekskin] sumber membalas ${res.status} | cf-mitigated=${res.headers.get('cf-mitigated') ?? '-'} | apikey=${apikey} | token=${turnstileToken.length} karakter | body=${raw.slice(0, 400)}`,
  );

  // Diblokir Cloudflare (WAF/challenge) -> bukan salah token, jadi tidak perlu coba ulang
  const blocked = res.headers.get('cf-mitigated') || (!json && /<html|just a moment|attention required/i.test(raw));
  if (blocked) {
    throw new HttpError(502, `Server sumber memblokir request dari server ini (Cloudflare, status ${res.status})`);
  }
  if (/turnstile|captcha|verifikasi|token/i.test(msg) || (!msg && [401, 403].includes(res.status))) {
    markExhausted(apikey); // token dari apikey ini ditolak, giliran apikey lain
    throw Object.assign(new HttpError(502, `Token bypass ditolak server sumber: ${msg || res.status}`), { retry: true });
  }
  if (res.status === 404 || /tidak ditemukan|not found|invalid|tidak valid/i.test(msg)) {
    throw new HttpError(404, msg || 'Akun tidak ditemukan, periksa User ID dan Zone ID');
  }
  if (res.status === 429) throw new HttpError(429, 'Server sumber sedang membatasi permintaan');
  throw new HttpError(502, msg || `Server sumber menolak permintaan (${res.status})`);
}

/** Mode relay: minta server pekerja (Termux/VPS) yang melakukan bypass + request ke sumber. */
async function fetchViaRelay(id, zone) {
  let res;
  try {
    res = await fetch(`${config.relayUrl}/api/tools/cekskin-mlbb?${new URLSearchParams({ id, zone })}`, {
      headers: { 'x-relay-key': config.relayKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(55_000),
    });
  } catch {
    throw new HttpError(504, 'Server pekerja (relay) tidak merespons, pastikan Termux & tunnel menyala');
  }
  const json = await res.json().catch(() => null);
  if (res.ok && json?.success && json.player) return json;
  const msg = json?.error?.message ?? json?.message ?? `status ${res.status}`;
  console.error(`[cekskin] relay membalas ${res.status} | ${msg}`);
  throw new HttpError([400, 404, 429].includes(res.status) ? res.status : 502, msg);
}

async function fetchSkins(id, zone) {
  if (config.relayUrl) return fetchViaRelay(id, zone);
  const usedKeys = new Set();
  let lastErr;
  for (let i = 0; i < ATTEMPTS; i++) {
    try {
      return await attempt(id, zone, usedKeys);
    } catch (err) {
      lastErr = err;
      if (!err.retry) throw err;
    }
  }
  throw lastErr;
}

export async function cekSkinHandler(req, res) {
  const { id, zone } = parseInput(req);
  const key = `${id}:${zone}`;

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(rewriteImageUrls(hit.data, req));
  }

  let job = inflight.get(key);
  if (!job) {
    job = fetchSkins(id, zone)
      .then((data) => {
        if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
        cache.set(key, { at: Date.now(), data });
        return data;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, job);
  }

  const data = await job;
  res.setHeader('X-Cache', 'MISS');
  res.json(rewriteImageUrls(data, req));
}
