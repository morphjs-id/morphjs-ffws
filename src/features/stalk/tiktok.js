// =============================================================================
// Stalk TikTok
//   GET  /api/stalk/tiktok?username=thanror_      (boleh pakai @)
//   POST /api/stalk/tiktok   body JSON: { "username": "@thanror_" }
//
// Sumber data: halaman profil tiktok.com/@username. Data profil ada di blok JSON
// tersembunyi (__UNIVERSAL_DATA_FOR_REHYDRATION__) di dalam HTML halaman itu.
// =============================================================================

import { randomBytes } from 'node:crypto';
import { HttpError } from '../../utils/httpError.js';

const UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36';

const CACHE_TTL = 5 * 60_000;
const CACHE_MAX = 200;
const cache = new Map(); // username(lowercase) -> { at, data }

/** thanror_ | @thanror_ | https://www.tiktok.com/@thanror_/video/123  ->  thanror_ */
export function parseUsername(raw) {
  let v = String(raw ?? '').trim();
  if (!v) throw new HttpError(400, 'Parameter "username" wajib diisi, contoh: @thanror_');

  if (/^https?:\/\//i.test(v)) {
    let u;
    try { u = new URL(v); } catch { throw new HttpError(400, 'Link tidak valid'); }
    if (!(u.hostname === 'tiktok.com' || u.hostname.endsWith('.tiktok.com'))) {
      throw new HttpError(400, 'Link harus berasal dari tiktok.com');
    }
    const m = decodeURIComponent(u.pathname).match(/\/@([^/]+)/);
    if (!m) throw new HttpError(400, 'Username tidak ditemukan di link tersebut');
    v = m[1];
  }

  v = v.replace(/^@+/, '');
  // Aturan TikTok: 2-24 karakter, huruf/angka/underscore/titik, tidak berakhir titik
  if (!/^[A-Za-z0-9._]{2,24}$/.test(v) || v.endsWith('.')) {
    throw new HttpError(400, 'Username tidak valid (2-24 karakter: huruf, angka, titik, atau underscore)');
  }
  return v;
}

/** ID akun TikTok memuat waktu pembuatan di 32 bit teratas (hasilnya perkiraan). */
function createdFromId(uid) {
  try {
    const ts = Number(BigInt(uid) >> 32n);
    if (ts < 1_400_000_000 || ts > Date.now() / 1000 + 86_400) return null;
    return new Date(ts * 1000).toISOString();
  } catch {
    return null;
  }
}

// --- Ambil & baca halaman -------------------------------------------------------------
async function fetchProfile(username) {
  const rand = randomBytes(8).toString('base64url').slice(0, 12);
  const url = `https://www.tiktok.com/@${encodeURIComponent(username)}?_r=1&_t=ZS-${rand}`;
  const ttp = `${randomBytes(14).toString('base64url')}.${Date.now()}`;

  let res;
  try {
    res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
        'sec-ch-ua-mobile': '?1',
        'sec-ch-ua-platform': '"Android"',
        'upgrade-insecure-requests': '1',
        'sec-fetch-site': 'none',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-dest': 'document',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        Cookie: `_ttp=${ttp}`,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(504, 'TikTok tidak merespons, coba lagi nanti');
  }
  const html = await res.text().catch(() => '');
  return { status: res.status, html };
}

function readState(html) {
  const m = html.match(/<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try { return JSON.parse(m[1])?.__DEFAULT_SCOPE__ ?? null; } catch { return null; }
}

async function scrape(username) {
  const { status, html } = await fetchProfile(username);
  const scope = readState(html);

  // Beberapa tampilan halaman menaruh data di tempat berbeda
  const detail = scope?.['webapp.user-detail'] ?? scope?.['sharing.user.user_state'];

  if (!detail) {
    console.error(`[stalk-tiktok] tanpa data profil | status=${status} | panjang=${html.length} | ${html.slice(0, 160).replace(/\s+/g, ' ')}`);
    if (status === 404) throw new HttpError(404, `Akun @${username} tidak ditemukan`);
    throw new HttpError(502, `TikTok tidak mengembalikan data profil (status ${status}). Kemungkinan request diblokir atau diminta captcha.`);
  }

  const info = detail.userInfo;
  if (!info?.user) {
    // 10221 / 10202 = akun tidak ada
    if (detail.statusCode && detail.statusCode !== 0) throw new HttpError(404, `Akun @${username} tidak ditemukan`);
    throw new HttpError(502, 'Data profil dari TikTok tidak lengkap');
  }
  return info;
}

// --- Handler --------------------------------------------------------------------------
export async function tiktokStalkHandler(req, res) {
  const src = { ...(req.body ?? {}), ...req.query };
  const username = parseUsername(src.username ?? src.user ?? src.url);
  const key = username.toLowerCase();

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(hit.data);
  }

  const { user: u, stats: s = {} } = await scrape(username);

  const num = (v) => Number(v ?? 0) || 0;
  const pengikut = num(s.followerCount ?? u.followerCount);
  const mengikuti = num(s.followingCount ?? u.followingCount);
  const suka = num(s.heartCount ?? u.heartCount);
  const video = num(s.videoCount ?? u.videoCount);

  const data = {
    success: true,
    id: u.id,
    username: `@${u.uniqueId}`,
    nama: u.nickname,
    bio: u.signature || null,
    terverifikasi: Boolean(u.verified),
    akun_privat: Boolean(u.privateAccount || u.secret),
    link_bio: u.bioLink?.link ?? null,
    link_profil: `https://www.tiktok.com/@${u.uniqueId}`,
    dibuat_pada: createdFromId(u.id), // perkiraan, dihitung dari ID akun
    sec_uid: u.secUid ?? null,
    foto: {
      kecil: u.avatarThumb ?? null,
      sedang: u.avatarMedium ?? null,
      besar: u.avatarLarger ?? null,
    },
    statistik: { pengikut, mengikuti, suka, video },
    rata_rata_suka_per_video: video > 0 ? Math.round(suka / video) : null,
  };

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), data });
  res.setHeader('X-Cache', 'MISS');
  res.json(data);
}
