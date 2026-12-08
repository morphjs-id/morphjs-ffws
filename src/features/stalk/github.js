// =============================================================================
// Stalk GitHub
//   GET  /api/stalk/github?username=torvalds
//   POST /api/stalk/github   body JSON: { "username": "torvalds" }
//
// Hanya butuh satu input: username. Hasil selalu lengkap (semua repositori + kalender kontribusi).
//
// Sumber data:
//   - halaman profil github.com/<user>            -> nama, bio, pengikut, lokasi, link, organisasi, repo sematan
//   - github.com/<user>?tab=repositories          -> daftar repositori (bintang & fork tepat)
//   - github.com/users/<user>/contributions       -> kalender kontribusi
//   - api.github.com/users/<user> (opsional)      -> angka pengikut tepat, tanggal dibuat, email publik.
//     API ini punya batas 60 request/jam per IP; isi env GITHUB_TOKEN agar lebih longgar.
//     Bila API gagal, angka diambil dari halaman profil (dibulatkan GitHub, mis. 334k).
// =============================================================================

import { HttpError } from '../../utils/httpError.js';

const UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36';
const HTML_HEADERS = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
};

const CACHE_TTL = 5 * 60_000;
const CACHE_MAX = 100;
const cache = new Map(); // key -> { at, data }

// -----------------------------------------------------------------------------
// Input
// -----------------------------------------------------------------------------
/** torvalds | @torvalds | https://github.com/torvalds/linux  ->  torvalds */
export function parseUsername(raw) {
  let v = String(raw ?? '').trim();
  if (!v) throw new HttpError(400, 'Parameter "username" wajib diisi, contoh: torvalds');

  if (/^(https?:\/\/)?(www\.)?github\.com\//i.test(v)) {
    try {
      v = new URL(/^https?:/i.test(v) ? v : `https://${v}`).pathname.split('/').filter(Boolean)[0] ?? '';
    } catch { throw new HttpError(400, 'Link tidak valid'); }
  }
  v = v.replace(/^@+/, '');
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(v) || v.endsWith('-')) {
    throw new HttpError(400, 'Username GitHub tidak valid (huruf, angka, dan tanda minus, maks 39 karakter)');
  }
  return v;
}

// -----------------------------------------------------------------------------
// Alat bantu membaca HTML (tanpa library tambahan)
// -----------------------------------------------------------------------------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) =>
  String(s ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const strip = (h) => decode(String(h ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const clean = (h) => String(h ?? '').replace(/<svg[\s\S]*?<\/svg>/g, '');
const first = (re, text) => re.exec(text)?.[1];

/** "334k" -> 334000, "1.2m" -> 1200000, "1,149" -> 1149 */
function toNumber(txt) {
  const m = String(txt ?? '').trim().toLowerCase().match(/^([\d.,]+)\s*([km]?)$/);
  if (!m) return null;
  const n = m[2] ? parseFloat(m[1].replace(/,/g, '')) : parseInt(m[1].replace(/[.,]/g, ''), 10);
  return Math.round(n * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1));
}

// -----------------------------------------------------------------------------
// Pengambilan data
// -----------------------------------------------------------------------------
async function getText(url, headers = HTML_HEADERS, timeout = 20_000) {
  const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
  return { status: res.status, text: await res.text().catch(() => '') };
}

async function getApi(username) {
  try {
    const headers = { 'User-Agent': UA, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers, signal: AbortSignal.timeout(8_000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Parser: profil
// -----------------------------------------------------------------------------
export function parseProfile(html) {
  const h = clean(html);
  const username = strip(first(/class="p-nickname[^"]*"[^>]*>([\s\S]*?)<\/span>/, h));
  if (!username) return null;

  const bioAttr = first(/class="p-note user-profile-bio[^"]*"[^>]*data-bio-text="([^"]*)"/, h);
  const bioBlock = first(/class="p-note user-profile-bio[^"]*"[^>]*>([\s\S]*?)<\/div>/, h);
  const bio = strip(bioAttr != null ? decode(bioAttr) : bioBlock) || null;

  const avatarMeta = first(/<meta property="og:image" content="([^"]+)"/, h) ?? '';
  const userId = first(/avatars\.githubusercontent\.com\/u\/(\d+)/, avatarMeta) ?? first(/avatars\.githubusercontent\.com\/u\/(\d+)/, h) ?? null;

  const details = first(/<ul class="vcard-details">([\s\S]*?)<\/ul>/, h) ?? '';
  const company = strip(first(/<span class="p-org">([\s\S]*?)<\/span>/, details)) || null;
  const location = decode(first(/aria-label="Home location: ([^"]*)"/, details) ?? '') || null;
  const website = decode(first(/itemprop="url"[^>]*>[\s\S]*?href="([^"]+)"/, details) ?? '') || null;
  const social = [...details.matchAll(/itemprop="social"[^>]*>[\s\S]*?<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    url: decode(m[1]),
    teks: strip(m[2]),
  }));

  const followersTxt = strip(first(/<span class="text-bold[^"]*">([^<]+)<\/span>\s*followers/, h));
  const followingTxt = strip(first(/<span class="text-bold[^"]*">([^<]+)<\/span>\s*following/, h));
  const repoCount = first(/Repositories\s*<span[^>]*title="([\d,]+)"/, h);

  const organisasi = [...h.matchAll(/<a [^>]*itemprop="follows"[^>]*href="\/([^"/]+)"[^>]*>\s*<img src="([^"]+)"/g)].map((m) => ({
    nama: m[1],
    url: `https://github.com/${m[1]}`,
    foto: decode(m[2]).replace(/\?s=\d+&v=4/, '?v=4'),
  }));

  const pinned = h
    .split('pinned-item-list-item-content')
    .slice(1)
    .map((b) => {
      const href = first(/href="\/([^"/]+\/[^"/]+)"[^>]*>\s*<span class="repo">/, b);
      if (!href) return null;
      return {
        nama: href.split('/')[1],
        url: `https://github.com/${href}`,
        deskripsi: strip(first(/class="pinned-item-desc[^"]*"[^>]*>([\s\S]*?)<\/p>/, b)) || null,
        bahasa: strip(first(/itemprop="programmingLanguage">([^<]*)</, b)) || null,
        bintang: toNumber(strip(first(/\/stargazers"[^>]*>([\s\S]*?)<\/a>/, b))) ?? 0,
        fork: toNumber(strip(first(/\/forks"[^>]*>([\s\S]*?)<\/a>/, b))) ?? 0,
      };
    })
    .filter(Boolean);

  return {
    username,
    nama: strip(first(/class="p-name vcard-fullname[^"]*"[^>]*>([\s\S]*?)<\/span>/, h)) || null,
    bio,
    userId,
    company,
    location,
    website,
    social,
    followers: toNumber(followersTxt),
    following: toNumber(followingTxt),
    repoCount: repoCount ? toNumber(repoCount) : null,
    organisasi,
    pinned,
  };
}

// -----------------------------------------------------------------------------
// Parser: daftar repositori
// -----------------------------------------------------------------------------
export function parseRepos(html) {
  const h = clean(html);
  return h
    .split('itemprop="owns"')
    .slice(1)
    .map((b) => {
      const nama = strip(first(/itemprop="name codeRepository"[^>]*>([\s\S]*?)<\/a>/, b));
      if (!nama) return null;
      const forkFrom = first(/Forked from <a [^>]*href="\/([^"]+)"/, b);
      return {
        nama,
        deskripsi: strip(first(/itemprop="description"[^>]*>([\s\S]*?)<\/p>/, b)) || null,
        bahasa: strip(first(/itemprop="programmingLanguage">([^<]*)</, b)) || null,
        bintang: toNumber(strip(first(/\/stargazers"[^>]*>([\s\S]*?)<\/a>/, b))) ?? 0,
        fork: toNumber(strip(first(/\/forks"[^>]*>([\s\S]*?)<\/a>/, b))) ?? 0,
        hasil_fork: Boolean(forkFrom),
        fork_dari: forkFrom ?? null,
        diarsipkan: /Label[^>]*>\s*Archived\s*</.test(b),
        diperbarui_pada: first(/<relative-time datetime="([^"]+)"/, b) ?? null,
      };
    })
    .filter(Boolean);
}

// -----------------------------------------------------------------------------
// Parser: kalender kontribusi
// -----------------------------------------------------------------------------
export function parseContributions(html) {
  const h = clean(html);
  const total = toNumber(first(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i, h));

  const tips = new Map(
    [...h.matchAll(/<tool-tip[^>]*\sfor="(contribution-day[^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)].map((m) => [m[1], m[2]]),
  );
  const days = [];
  for (const m of h.matchAll(/<td\b[^>]*ContributionCalendar-day[^>]*>/g)) {
    const tag = m[0];
    const date = first(/data-date="([^"]+)"/, tag);
    if (!date) continue;
    const tip = tips.get(first(/\sid="([^"]+)"/, tag)) ?? '';
    days.push({
      tanggal: date,
      jumlah: Number(first(/^(\d+)\s+contribution/i, tip) ?? 0),
      level: Number(first(/data-level="(\d)"/, tag) ?? 0),
    });
  }
  days.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  if (total == null && !days.length) return null;

  // Streak
  let longest = 0, run = 0;
  for (const d of days) { run = d.jumlah > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0, i = days.length - 1;
  if (i >= 0 && days[i].jumlah === 0) i--; // hari ini belum ada kontribusi tidak memutus streak
  for (; i >= 0 && days[i].jumlah > 0; i--) current++;

  const sum = days.reduce((n, d) => n + d.jumlah, 0);
  const best = days.reduce((b, d) => (d.jumlah > (b?.jumlah ?? 0) ? d : b), null);
  return {
    total: total ?? sum,
    hariAktif: days.filter((d) => d.jumlah > 0).length,
    streakTerpanjang: longest,
    streakSaatIni: current,
    hariTersibuk: best ? { tanggal: best.tanggal, jumlah: best.jumlah } : null,
    rataPerHari: days.length ? Math.round(((total ?? sum) / days.length) * 10) / 10 : null,
    dari: days[0]?.tanggal ?? null,
    sampai: days.at(-1)?.tanggal ?? null,
    days,
  };
}

// -----------------------------------------------------------------------------
// Handler
// -----------------------------------------------------------------------------
const soft = (p) => p.catch(() => null);
const MAX_PAGES = 10; // 30 repo per halaman -> maksimal 300 repo

async function getAllRepos(username, repoCount) {
  const u = encodeURIComponent(username);
  const url = (n) => `https://github.com/${u}?tab=repositories&sort=stargazers&page=${n}`;
  const pages = Math.min(Math.max(Math.ceil((repoCount || 30) / 30), 1), MAX_PAGES);
  const res = await Promise.all(Array.from({ length: pages }, (_, i) => soft(getText(url(i + 1)))));
  const seen = new Set();
  const out = [];
  for (const r of res) {
    if (r?.status !== 200) continue;
    for (const repo of parseRepos(r.text)) {
      if (seen.has(repo.nama)) continue;
      seen.add(repo.nama);
      out.push(repo);
    }
  }
  return out.sort((a, b) => b.bintang - a.bintang);
}

async function build(username) {
  const u = encodeURIComponent(username);
  const [profileRes, contribRes, api] = await Promise.all([
    getText(`https://github.com/${u}`).catch(() => {
      throw new HttpError(504, 'GitHub tidak merespons, coba lagi nanti');
    }),
    soft(getText(`https://github.com/users/${u}/contributions`, { ...HTML_HEADERS, Accept: 'text/html', 'x-requested-with': 'XMLHttpRequest' })),
    getApi(username),
  ]);

  if (profileRes.status === 404) throw new HttpError(404, `Akun GitHub "${username}" tidak ditemukan`);
  if (profileRes.status === 429) throw new HttpError(429, 'GitHub sedang membatasi permintaan, coba lagi nanti');
  if (profileRes.status >= 400) throw new HttpError(502, `GitHub membalas status ${profileRes.status}`);

  const p = parseProfile(profileRes.text);
  if (!p) {
    console.error(`[stalk-github] profil tidak terbaca | status=${profileRes.status} | panjang=${profileRes.text.length}`);
    throw new HttpError(502, 'Halaman GitHub tidak bisa dibaca. Kemungkinan ini akun organisasi atau halaman diblokir.');
  }

  const repoPublik = api?.public_repos ?? p.repoCount;
  const repos = await getAllRepos(username, repoPublik);
  const contrib = contribRes?.status === 200 ? parseContributions(contribRes.text) : null;

  const bahasa = new Map();
  for (const r of repos) if (r.bahasa) bahasa.set(r.bahasa, (bahasa.get(r.bahasa) ?? 0) + 1);

  // Angka repo sematan di halaman profil dibulatkan (mis. 257k); pakai angka tepat dari daftar repo
  const exactRepo = new Map(repos.map((r) => [r.nama, r]));
  const sematan = p.pinned.map((r) => {
    const e = exactRepo.get(r.nama);
    return e ? { ...r, bintang: e.bintang, fork: e.fork } : r;
  });

  return {
    success: true,
    id: api?.id ?? (p.userId ? Number(p.userId) : null),
    username: p.username,
    nama: p.nama,
    bio: p.bio,
    tipe: api?.type ?? 'User',
    perusahaan: p.company,
    lokasi: p.location,
    website: p.website,
    email: api?.email ?? null,
    sosial: p.social,
    link_profil: `https://github.com/${p.username}`,
    foto: p.userId ? `https://avatars.githubusercontent.com/u/${p.userId}?v=4` : (api?.avatar_url ?? null),
    dibuat_pada: api?.created_at ?? null,
    statistik: {
      pengikut: api?.followers ?? p.followers,
      mengikuti: api?.following ?? p.following,
      repositori: repoPublik,
      gist: api?.public_gists ?? null,
    },
    kontribusi: contrib && {
      total_setahun: contrib.total,
      hari_aktif: contrib.hariAktif,
      streak_terpanjang: contrib.streakTerpanjang,
      streak_saat_ini: contrib.streakSaatIni,
      hari_tersibuk: contrib.hariTersibuk,
      rata_rata_per_hari: contrib.rataPerHari,
      dari: contrib.dari,
      sampai: contrib.sampai,
      kalender: contrib.days.map(({ tanggal, jumlah, level }) => ({ tanggal, jumlah, level })),
    },
    organisasi: p.organisasi,
    bahasa_teratas: [...bahasa].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nama, repo]) => ({ bahasa: nama, repo })),
    repo_sematan: sematan,
    repo: repos,
  };
}

export async function githubStalkHandler(req, res) {
  const src = { ...(req.body ?? {}), ...req.query };
  const username = parseUsername(src.username ?? src.user ?? src.url);

  const key = username.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(hit.data);
  }

  const data = await build(username);
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), data });
  res.setHeader('X-Cache', 'MISS');
  res.json(data);
}
