// =============================================================================
// Downloader TikTok  ->  GET /api/downloader/tiktok?url=<link tiktok>
// Mendukung video dan foto slide. Sumber data: snaptik.fi
// =============================================================================

import { HttpError } from '../../utils/httpError.js';

const UPSTREAM = 'https://snaptik.fi/api/tiktok';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
  'Content-Type': 'application/json',
  'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
  'sec-ch-ua-platform': '"Android"',
  'sec-ch-ua-mobile': '?1',
  origin: 'https://snaptik.fi',
  'sec-fetch-site': 'same-origin',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty',
  referer: 'https://snaptik.fi/id/download-tiktok-video',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
};

/** Memastikan input adalah link TikTok yang valid. */
function parseUrl(raw) {
  let url;
  try {
    url = new URL(String(raw ?? '').trim());
  } catch {
    throw new HttpError(400, 'Parameter "url" wajib berisi link TikTok yang valid');
  }
  const validHost = url.hostname === 'tiktok.com' || url.hostname.endsWith('.tiktok.com');
  if (!['http:', 'https:'].includes(url.protocol) || !validHost) {
    throw new HttpError(400, 'Link harus berasal dari tiktok.com');
  }
  return url.href;
}

/** Memanggil sumber data. */
async function fetchSource(url) {
  let res;
  try {
    res = await fetch(UPSTREAM, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(504, 'Server sumber tidak merespons, coba lagi nanti');
  }
  if (!res.ok) throw new HttpError(502, `Server sumber menolak permintaan (${res.status})`);

  const json = await res.json().catch(() => null);
  if (!json?.download_link) throw new HttpError(404, 'Konten tidak ditemukan atau tidak bisa diunduh');
  return json;
}

const toList = (v) => (Array.isArray(v) ? v : v ? [v] : []);

/** Merapikan respons sumber menjadi format yang konsisten. */
function normalize(raw) {
  const dl = raw.download_link;
  const noWatermark = toList(dl.no_watermark);
  const isPhoto = raw.status === 'picker' || Array.isArray(raw.photos);

  const data = {
    type: isPhoto ? 'photo' : 'video',
    title: raw.title ?? '',
    duration: raw.duration ?? null,
    cover: raw.cover ?? null,
    author: {
      nickname: raw.author?.nickname ?? raw.artist ?? null,
      username: raw.author?.uniqueId ?? null,
      avatar: raw.author?.avatarLarger ?? raw.author?.avatar ?? null,
    },
    stats: {
      plays: raw.statistics?.play_count ?? 0,
      likes: raw.statistics?.digg_count ?? 0,
      comments: raw.statistics?.comment_count ?? 0,
      shares: raw.statistics?.share_count ?? 0,
    },
    audio: raw.audio ?? null,
    download: {
      mp3: dl.mp3 ?? null,
      no_watermark: isPhoto ? noWatermark : (noWatermark[0] ?? null),
      watermark: dl.watermark ?? null,
    },
  };

  if (isPhoto) {
    data.photos = (raw.photos ?? []).map((p, i) => ({ url: p.url, download: noWatermark[i] ?? null }));
    data.slideshow = raw.download_slideshow_link ?? null;
    data.zip = raw.download_zip_link ?? null;
  }
  return data;
}

export async function tiktokHandler(req, res) {
  const url = parseUrl(req.query.url);
  const raw = await fetchSource(url);
  res.json({ success: true, data: normalize(raw) });
}
