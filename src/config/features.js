// =============================================================================
// Saklar fitur ("private" / "publish")
//
// Fitur yang dimatikan di sini TIDAK dipasang sebagai route sama sekali, jadi
// alamat API-nya otomatis 404 dan tidak bisa dieksekusi. Kodenya tetap utuh.
//
// Cek Skin MLBB : nyalakan bila server bisa menjangkau kyuurzy.sang.ceo
//                 (mis. di VPS / panel Pterodactyl berIP Indonesia).
//   Cara 1 (tanpa edit kode): isi environment  ENABLE_CEKSKIN=true
//   Cara 2: ganti `false` di bawah menjadi `true`
//   Lalu tampilkan juga di halaman /terminal: public/js/endpoints.js -> ENABLE_CEKSKIN = true
// =============================================================================

export const features = Object.freeze({
  cekskin: process.env.ENABLE_CEKSKIN === 'true' || false,
});
