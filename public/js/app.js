// =============================================================================
// MorphJS — skrip bersama (halaman utama & /terminal)
// Loading halaman API, tema warna, jam & tanggal, visualizer, percikan latar, tombol salin.
// =============================================================================
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const root = document.documentElement;
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* abaikan */ } },
  };

  // ---------- Notifikasi kecil (toast) ----------------------------------------
  let toastTimer;
  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.append(el); }
    el.textContent = msg;
    requestAnimationFrame(() => el.classList.add('on'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 1800);
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const t = document.createElement('textarea');
      t.value = text; t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t); t.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* abaikan */ }
      t.remove();
      return ok;
    }
  }

  // Tombol dengan atribut data-copy="#selector" menyalin teks elemen tersebut
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const text = $(btn.dataset.copy)?.textContent ?? '';
    toast((await copyText(text)) ? 'Berhasil disalin ✓' : 'Gagal menyalin');
  });

  window.MJ = { toast, copyText };

  // ---------- Animasi masuk bertahap ----------------------------------------------
  function stagger() {
    document.querySelectorAll('.rise').forEach((el, i) => el.style.setProperty('--i', i));
  }

  // ---------- Loading halaman API (memeriksa sesi -> server -> endpoint) -----------------
  function boot() {
    const el = $('#boot');
    if (!el) return;
    const rows = [...el.querySelectorAll('.steps div')], bar = el.querySelector('.pbar i'), t0 = Date.now();
    const show = (i) => rows[i] && rows[i].classList.add('on');
    const mark = (i, ok = true) => {
      const b = rows[i].querySelector('b');
      b.textContent = ok ? 'OK' : 'GAGAL';
      if (!ok) b.style.color = 'var(--bad)';
      bar.style.width = `${((i + 1) / rows.length) * 100}%`;
    };
    show(0);
    setTimeout(() => { mark(0); show(1); }, 450);
    fetch('/api/', { cache: 'no-store' }).then((r) => r.status < 500).catch(() => false).then((ok) => { // balasan apa pun (<500) = server hidup
      const wait = Math.max(0, 900 - (Date.now() - t0));
      setTimeout(() => { mark(1, ok); show(2); }, wait);
      setTimeout(() => mark(2), wait + 450);
      setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 600); }, wait + 950);
    });
  }

  function accents() {
    document.querySelectorAll('.dot').forEach((d) => d.addEventListener('click', () => {
      root.dataset.accent = d.dataset.accent;
      store.set('accent', d.dataset.accent);
    }));
  }

  // ---------- Jam & tanggal -------------------------------------------------------
  function clock() {
    const c = $('#clock'), d = $('#date');
    if (!c) return;
    const tick = () => {
      const now = new Date();
      c.textContent = now.toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':');
      d.textContent = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    };
    tick();
    setInterval(tick, 1000);
  }

  // ---------- Visualizer (batang bergerak) -----------------------------------------
  function visualizers() {
    document.querySelectorAll('.viz').forEach((v) => {
      for (let i = 0; i < 9; i++) {
        const bar = document.createElement('i');
        bar.style.setProperty('--d', `${(0.9 + Math.random() * 0.9).toFixed(2)}s`);
        bar.style.setProperty('--l', `${(-Math.random() * 1.5).toFixed(2)}s`);
        v.append(bar);
      }
    });
  }

  // ---------- Percikan tipis di latar belakang -------------------------------------
  function sparks() {
    const c = $('#sparks');
    if (!c) return;
    const x = c.getContext('2d');
    const low = (navigator.hardwareConcurrency || 4) <= 4 || innerWidth < 500;
    let w = 0, h = 0, f = 0, rgb = '34,211,238', ps = [];
    const fit = () => {
      if (innerWidth === w && c.width) return; // abaikan resize akibat address bar HP
      const d = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      c.width = w * d; c.height = h * d;
      x.setTransform(d, 0, 0, d, 0, 0);
      ps = Array.from({ length: Math.min(low ? 42 : 80, Math.floor((w * h) / 11000)) }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: 0.6 + Math.random() * 1.5,
        vx: (Math.random() - 0.5) * 0.12, vy: -(0.08 + Math.random() * 0.25),
        t: Math.random() * 6.28, s: 0.01 + Math.random() * 0.02,
      }));
    };
    fit();
    addEventListener('resize', fit);
    (function draw() {
      if (f++ % 30 === 0) rgb = getComputedStyle(root).getPropertyValue('--accent-rgb');
      x.clearRect(0, 0, w, h);
      for (const p of ps) {
        p.x += p.vx; p.y += p.vy; p.t += p.s;
        if (p.y < -4) { p.y = h + 4; p.x = Math.random() * w; }
        if (p.x < -4) p.x = w + 4;
        if (p.x > w + 4) p.x = -4;
        x.beginPath();
        x.arc(p.x, p.y, p.r, 0, 6.283);
        x.fillStyle = `rgba(${rgb},${0.28 + 0.45 * (Math.sin(p.t) + 1) / 2})`;
        x.fill();
      }
      for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
          const dx = ps[i].x - ps[j].x, dy = ps[i].y - ps[j].y, d2 = dx * dx + dy * dy;
          if (d2 < 13000) {
            x.strokeStyle = `rgba(${rgb},${0.16 * (1 - d2 / 13000)})`;
            x.lineWidth = 0.6;
            x.beginPath(); x.moveTo(ps[i].x, ps[i].y); x.lineTo(ps[j].x, ps[j].y); x.stroke();
          }
        }
      }
      requestAnimationFrame(draw);
    })();
  }

  document.addEventListener('DOMContentLoaded', () => {
    stagger(); boot(); accents(); clock(); visualizers(); sparks();
  });
})();
