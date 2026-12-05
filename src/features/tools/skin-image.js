// =============================================================================
// Foto untuk API Cek Skin MLBB  ->  https://domainmu/image/<nama-file>
//
// 1. rewriteImageUrls() : mengganti link foto di respons API
//      https://kyuurzy.sang.ceo/img/a_66969594.png  ->  https://domainmu/image/a_66969594.png
// 2. skinImageHandler() : melayani /image/<nama-file> dengan mengambil gambar
//    dari sumber lalu meneruskannya dari website ini (pengunjung tidak melihat
//    alamat sumber). Tidak butuh database / penyimpanan, jadi aman di Vercel.
// =============================================================================

import { config } from '../../config/index.js';
import { HttpError } from '../../utils/httpError.js';

const KYUURZY = 'https://kyuurzy.sang.ceo/img/';
// Bila CEKSKIN_RELAY_URL diisi, gambar diambil lewat server pekerja (bukan langsung)
const SOURCE = config.relayUrl ? `${config.relayUrl}/image/` : KYUURZY; // folder gambar di server sumber
const RELAY_HOST = config.relayUrl ? new URL(config.relayUrl).host : '';
const FILE_RE = /^[A-Za-z0-9_-]{1,64}\.(png|jpe?g|webp|gif)$/i; // nama file yang diizinkan
const MAX_IMAGE = 5 * 1024 * 1024;
const UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36';

/** Alamat website: dari SITE_URL, atau otomatis dari request bila kosong. */
function publicBase(req) {
  if (config.siteUrl) return config.siteUrl;
  const host = req.get('host') ?? '';
  return /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `${req.protocol}://${host}` : '';
}

/** Salin data respons dan ganti semua link foto sumber menjadi link website sendiri. */
export function rewriteImageUrls(data, req) {
  const base = publicBase(req);
  const walk = (v) => {
    if (typeof v === 'string') {
      let file = '';
      if (v.startsWith(KYUURZY)) file = v.slice(KYUURZY.length);
      else if (RELAY_HOST) {
        const m = v.match(/^https?:\/\/([^/]+)\/image\/([^/?#]+)$/);
        if (m && m[1] === RELAY_HOST) file = m[2];
      }
      if (file && FILE_RE.test(file)) return `${base}/image/${file}`;
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return walk(data);
}

/** GET /image/:file */
export async function skinImageHandler(req, res) {
  const file = String(req.params.file ?? '');
  if (!FILE_RE.test(file)) throw new HttpError(404, 'Gambar tidak ditemukan');

  let upstream;
  try {
    upstream = await fetch(SOURCE + file, {
      headers: { 'User-Agent': UA, Accept: 'image/*,*/*;q=0.8', referer: 'https://kyuurzy.sang.ceo/', ...(config.relayKey && { 'x-relay-key': config.relayKey }) },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HttpError(504, 'Gambar tidak bisa diambil, coba lagi nanti');
  }

  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) throw new HttpError(404, 'Gambar tidak ditemukan');

  const buf = Buffer.from(await upstream.arrayBuffer());
  if (buf.length > MAX_IMAGE) throw new HttpError(502, 'Ukuran gambar terlalu besar');

  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
  res.send(buf);
}
