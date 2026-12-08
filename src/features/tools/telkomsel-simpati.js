// =============================================================================
// Cek Info Nomor TELKOMSEL SIMPATI  (hanya kartu Simpati / prabayar)
//
// Alur resmi situs telkomsel.com (login lewat OTP SMS), dipecah jadi 4 langkah:
//   1. POST /api/tools/telkomsel-simpati/otp     { msisdn }              -> signatureOtp
//   2. POST /api/tools/telkomsel-simpati/login   { signatureOtp, otp }   -> sessionLogin (berlaku 24 jam)
//   3. GET|POST /api/tools/telkomsel-simpati/info  { sessionLogin }      -> profil + sisa kuota
//   4. GET|POST /api/tools/telkomsel-simpati/paket { sessionLogin }      -> daftar paket + harga
//
// Server ini TIDAK menyimpan apa pun: signatureOtp, sessionLogin, dan deviceId
// dibawa oleh pemanggil, jadi aman di Vercel (serverless).
// Info hanya bisa dibuka oleh pemilik nomor, karena OTP dikirim ke SMS nomor itu.
// =============================================================================

import { randomUUID } from 'node:crypto';
import { HttpError } from '../../utils/httpError.js';

const BASE = 'https://www.telkomsel.com';
const LAYANAN = 'Telkomsel Simpati';
const CATATAN = 'Hanya untuk kartu Telkomsel Simpati (prabayar). Kartu lain (kartuHalo, by.U, dll) tidak didukung.';
const UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36';
// deviceId bawaan dipakai bila pemanggil tidak mengirim sendiri (harus sama di semua langkah)
const DEFAULT_DEVICE = '7e44e583-c17a-4b7f-b57e-318c454ad96b';

// --- Pembatas kiriman OTP per nomor (mencegah API ini dipakai untuk spam SMS) ---
const OTP_COOLDOWN = 60_000; // minimal jeda antar permintaan OTP ke nomor yang sama
const OTP_PER_HOUR = 5;
const otpLog = new Map(); // msisdn -> [timestamp...]

function guardOtp(msisdn) {
  const now = Date.now();
  const list = (otpLog.get(msisdn) ?? []).filter((t) => now - t < 3_600_000);
  if (list.length && now - list.at(-1) < OTP_COOLDOWN) {
    const wait = Math.ceil((OTP_COOLDOWN - (now - list.at(-1))) / 1000);
    throw new HttpError(429, `OTP untuk nomor ini baru saja dikirim, tunggu ${wait} detik lagi`);
  }
  if (list.length >= OTP_PER_HOUR) throw new HttpError(429, 'Terlalu sering meminta OTP untuk nomor ini, coba lagi 1 jam lagi');
  list.push(now);
  otpLog.set(msisdn, list);
  if (otpLog.size > 500) otpLog.delete(otpLog.keys().next().value);
}

// --- Input -------------------------------------------------------------------
const input = (req) => ({ ...(req.body ?? {}), ...req.query });
const str = (v) => String(v ?? '').trim();

/** 08xx / 628xx / +628xx -> 08xx */
function normalizeMsisdn(v) {
  let n = str(v).replace(/[\s.-]/g, '');
  if (n.startsWith('+62')) n = `0${n.slice(3)}`;
  else if (n.startsWith('62')) n = `0${n.slice(2)}`;
  if (!/^08\d{8,12}$/.test(n)) throw new HttpError(400, 'Parameter "msisdn" wajib nomor HP Indonesia, contoh 0823xxxxxxxx');
  return n;
}

function pickDevice(src) {
  const d = str(src.deviceId ?? src.device_id);
  if (!d) return DEFAULT_DEVICE;
  if (!/^[0-9a-f-]{16,64}$/i.test(d)) throw new HttpError(400, 'Parameter "deviceId" tidak valid');
  return d;
}

function pickSession(req) {
  const src = input(req);
  const s = str(src.sessionLogin ?? src.session ?? req.get('x-session-login'));
  if (!s) throw new HttpError(400, 'Parameter "sessionLogin" wajib diisi (didapat dari endpoint /login)');
  if (!/^[A-Za-z0-9._~+/=-]{20,400}$/.test(s)) throw new HttpError(400, 'Format "sessionLogin" tidak valid');
  return s;
}

// --- Request ke telkomsel.com -------------------------------------------------
async function tsel(path, { method = 'GET', body, session, deviceId, referer }) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json, text/plain, */*',
        ...(body && { 'Content-Type': 'application/json' }),
        'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
        'sec-ch-ua-mobile': '?1',
        'sec-ch-ua-platform': '"Android"',
        'device-id': deviceId,
        origin: BASE,
        'sec-fetch-site': 'same-origin',
        'sec-fetch-mode': 'cors',
        'sec-fetch-dest': 'empty',
        referer: `${BASE}${referer}`,
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        ...(session && { Cookie: `sessionLogin=${session}` }),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(504, 'Server Telkomsel tidak merespons, coba lagi nanti');
  }

  const raw = await res.text().catch(() => '');
  let json = null;
  try { json = JSON.parse(raw); } catch { /* bukan JSON */ }

  if (res.ok && json?.message === 'SUCCESS') return json.data ?? {};

  // Log lengkap (terlihat di Vercel Logs / terminal) untuk mencari penyebab
  console.error(`[telkomsel] ${method} ${path.split('?')[0]} -> ${res.status} | ${raw.slice(0, 300)}`);

  const msg = json?.meta?.message || json?.message || '';
  if (!json) {
    throw new HttpError(502, `Telkomsel membalas tidak wajar (status ${res.status}). Kemungkinan request dari server ini diblokir.`);
  }
  if (json.code === 'WAUB02002' || /invalid operator/i.test(msg)) {
    throw new HttpError(400, 'Nomor ini bukan Telkomsel Simpati (atau nomor tidak valid)');
  }
  if (session && [401, 403].includes(res.status)) {
    throw new HttpError(401, 'sessionLogin tidak valid atau sudah kedaluwarsa, silakan login ulang (OTP)');
  }
  if (res.status === 429) throw new HttpError(429, 'Telkomsel sedang membatasi permintaan, coba lagi nanti');
  if (res.status >= 400 && res.status < 500) throw new HttpError(400, `Ditolak Telkomsel: ${msg || json.code || res.status}`);
  throw new HttpError(502, `Telkomsel bermasalah: ${msg || res.status}`);
}

// --- Handler -------------------------------------------------------------------

/** Langkah 1: minta kode OTP (dikirim lewat SMS ke nomor tersebut). */
export async function otpHandler(req, res) {
  const src = input(req);
  const msisdn = normalizeMsisdn(src.msisdn ?? src.nomor ?? src.number);
  const deviceId = pickDevice(src);
  guardOtp(msisdn);

  const data = await tsel('/api//auth/v1/tsel/otp/request', {
    method: 'POST',
    body: { serviceType: 'SIMPATI', msisdn },
    deviceId,
    referer: '/login/enter-identifier/simpati',
  });

  res.json({
    success: true,
    layanan: LAYANAN,
    catatan: CATATAN,
    nomor: msisdn,
    signatureOtp: data.signatureOtp,
    kedaluwarsa_detik: data.expired,
    deviceId,
    pesan: 'Kode OTP dikirim lewat SMS ke nomor tersebut. Lanjut ke /login dengan signatureOtp ini dan kode OTP dari SMS.',
  });
}

/** Langkah 2: tukar OTP menjadi sessionLogin. */
export async function loginHandler(req, res) {
  const src = input(req);
  const signatureOtp = str(src.signatureOtp ?? src.signature);
  const otp = str(src.otp);
  if (!/^[a-f0-9]{32,128}$/i.test(signatureOtp)) throw new HttpError(400, 'Parameter "signatureOtp" wajib diisi (didapat dari endpoint /otp)');
  if (!/^\d{4,8}$/.test(otp)) throw new HttpError(400, 'Parameter "otp" wajib berisi kode OTP dari SMS (angka)');
  const deviceId = pickDevice(src);

  const data = await tsel('/api//auth/v1/tsel/otp/verify', {
    method: 'POST',
    body: { signatureOtp, otp },
    deviceId,
    referer: '/login/verify?otpSent=true',
  });
  if (!data.sessionLogin) throw new HttpError(502, 'Telkomsel tidak mengembalikan sessionLogin');

  res.json({
    success: true,
    layanan: LAYANAN,
    catatan: CATATAN,
    sessionLogin: data.sessionLogin,
    kedaluwarsa_detik: data.expired,
    kedaluwarsa_pada: new Date(Date.now() + Number(data.expired ?? 0) * 1000).toISOString(),
    deviceId,
    pesan: 'Simpan sessionLogin ini. Pakai di /info dan /paket tanpa perlu OTP lagi sampai kedaluwarsa.',
  });
}

const kuota = (b) => ({
  label: b?.label ?? null,
  sisa: b?.remaining ?? null,
  total: b?.total ?? null,
  persen: b?.percentage ?? null,
});

/** Langkah 3: profil nomor + sisa kuota. */
export async function infoHandler(req, res) {
  const session = pickSession(req);
  const deviceId = pickDevice(input(req));
  const opt = { session, deviceId, referer: '/user/simpati' };

  const [profile, bonus] = await Promise.all([
    tsel('/api/customer/v1/profile', { ...opt, referer: '/user' }),
    tsel('/api/customer/v1/active-bonuses?serviceType=SIMPATI', opt),
  ]);
  if (profile.serviceType && profile.serviceType !== 'SIMPATI') {
    throw new HttpError(400, `Nomor ini bukan Telkomsel Simpati (jenis kartu: ${profile.serviceType})`);
  }

  const b = bonus.activeBonuses ?? {};
  res.json({
    success: true,
    layanan: LAYANAN,
    catatan: CATATAN,
    nomor: profile.identifier,
    jenis_kartu: profile.serviceType,
    status: profile.status,
    pulsa: profile.balance,
    masa_aktif_sampai: profile.gracedate, // masa tenggang / batas aktif kartu
    batas_penghapusan: profile.canceldate, // setelah tanggal ini nomor dihapus
    kuota: {
      internet: kuota(b.internet),
      telepon: kuota(b.voice),
      sms: kuota(b.sms),
      aplikasi: kuota(b.application),
    },
    diperbarui_pada: bonus.dataUpdated ?? null,
  });
}

const stripHtml = (h) =>
  String(h ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** Langkah 4: daftar paket yang bisa dibeli beserta harga. */
export async function paketHandler(req, res) {
  const session = pickSession(req);
  const src = input(req);
  const deviceId = pickDevice(src);

  const urutan = str(src.urutan ?? src.packageOrder) || 'lowest-price';
  const masaAktif = str(src.masa_aktif ?? src.validity);
  const limit = Math.min(Math.max(parseInt(src.limit, 10) || 6, 1), 20);
  if (!/^[a-z-]{1,30}$/i.test(urutan)) throw new HttpError(400, 'Parameter "urutan" tidak valid');
  if (!/^[A-Za-z0-9 _-]{0,30}$/.test(masaAktif)) throw new HttpError(400, 'Parameter "masa_aktif" tidak valid');

  const data = await tsel(`/api/customer/v1/product/recommendations/simpati?limit=${limit}`, {
    method: 'POST',
    body: { packageOrder: urutan, validity: masaAktif },
    session,
    deviceId,
    referer: '/user/simpati',
  });

  const kelompok = (data.packageList ?? []).map((g) => ({
    kategori: g.subCategory,
    paket: (g.product ?? []).map((p) => ({
      id: p.id,
      nama: p.packageName,
      harga: p.price,
      harga_asli: p.originalPrice || null,
      masa_aktif: p.totalValidity || p.validity,
      total_kuota: p.totalQuota || null,
      label: p.ribbonText || null,
      jenis: p.shortdesc || null,
      deskripsi: stripHtml(p.longdesc),
      syarat: stripHtml(p.terms) || null,
      bonus: (p.bonus ?? []).map((x) => ({
        jenis: x.class,
        nama: x.name,
        kuota: x.quota,
        masa_aktif: x.validity,
      })),
    })),
  }));

  res.json({
    success: true,
    layanan: LAYANAN,
    catatan: CATATAN,
    urutan,
    total_paket: kelompok.reduce((n, g) => n + g.paket.length, 0),
    kelompok,
  });
}
