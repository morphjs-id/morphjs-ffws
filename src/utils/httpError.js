// =============================================================================
// HttpError
// Error khusus dengan status code HTTP. Cukup `throw new HttpError(404, '...')`
// di route mana pun, nanti ditangkap otomatis oleh errorHandler.
// (Express 5 sudah menangkap error dari fungsi async, jadi tidak perlu
// pembungkus try/catch tambahan.)
// =============================================================================

export class HttpError extends Error {
  /**
   * @param {number} status  Status code HTTP, mis. 400, 404, 500
   * @param {string} message Pesan yang aman ditampilkan ke pengguna
   */
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}
