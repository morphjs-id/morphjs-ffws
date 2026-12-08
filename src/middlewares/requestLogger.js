// =============================================================================
// Request logger sederhana
// Mencetak: waktu, method, URL, status, dan durasi setiap request.
// =============================================================================

export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.originalUrl} ` +
        `${res.statusCode} ${durationMs.toFixed(1)}ms`,
    );
  });

  next();
}
