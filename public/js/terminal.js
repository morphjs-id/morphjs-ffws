// =============================================================================
// MorphJS — Dokumentasi API (halaman /terminal)
// Daftar fitur ada di endpoints.js. File ini mengurus daftar, panel, & eksekusi.
// =============================================================================
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const CATS = window.API_CATEGORIES || [];
  const STATUS = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 504: 'Gateway Timeout' };

  let ep = null, vals = {}, lang = 'cURL', ctrl = null, lastText = '';
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Pewarna sintaks JSON (key, string, angka, boolean, null)
  function highlight(json) {
    const re = /"(?:\\.|[^"\\])*"(\s*:)?|\btrue\b|\bfalse\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    let out = '', last = 0, m;
    while ((m = re.exec(json))) {
      out += esc(json.slice(last, m.index));
      const t = m[0];
      const cls = t[0] === '"' ? (m[1] ? 'jk' : 'js') : t === 'null' ? 'jn' : (t === 'true' || t === 'false') ? 'jb' : 'jd';
      out += `<span class="${cls}">${esc(t)}</span>`;
      last = re.lastIndex;
    }
    return out + esc(json.slice(last));
  }

  // ---------- Pembentuk request ---------------------------------------------------
  const bodyOf = () => {
    if (ep.method === 'GET' || !ep.params.length) return null;
    const o = {};
    ep.params.forEach((p) => { if (vals[p.key]) o[p.key] = vals[p.key]; });
    return o;
  };
  const urlOf = () => {
    let u = location.origin + ep.path;
    if (ep.method === 'GET') {
      const q = new URLSearchParams();
      ep.params.forEach((p) => vals[p.key] && q.set(p.key, vals[p.key]));
      if (q.toString()) u += `?${q}`;
    }
    return u;
  };

  // Contoh kode — tambahkan bahasa baru di sini
  const SNIPS = {
    cURL: (m, u, b) => `curl -X ${m} "${u}"` + (b ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(b)}'` : ''),
    'Node.js': (m, u, b) => b
      ? `const res = await fetch("${u}", {\n  method: "${m}",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${JSON.stringify(b)}),\n});\nconsole.log(res.status, await res.json());`
      : `const res = await fetch("${u}"${m !== 'GET' ? `, { method: "${m}" }` : ''});\nconsole.log(res.status, await res.json());`,
    Python: (m, u, b) => `import requests\n\nres = requests.${m.toLowerCase()}("${u}"${b ? `, json=${JSON.stringify(b)}` : ''})\nprint(res.status_code, res.json())`,
    PHP: (m, u, b) => `<?php\n$ch = curl_init("${u}");\ncurl_setopt_array($ch, [\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_CUSTOMREQUEST => "${m}",`
      + (b ? `\n  CURLOPT_HTTPHEADER => ["Content-Type: application/json"],\n  CURLOPT_POSTFIELDS => '${JSON.stringify(b)}',` : '')
      + '\n]);\necho curl_exec($ch);',
  };

  // ---------- Daftar kategori & endpoint (di-scroll) ---------------------------------
  function renderList() {
    const box = $('#list');
    box.innerHTML = '';
    CATS.forEach((c, n) => {
      const sec = document.createElement('section');
      sec.innerHTML = `<h2 class="sec"><em>${n + 1}</em>${c.name}<small>${c.items.length} endpoint</small></h2>`;
      const list = document.createElement('div');
      list.className = 'eplist';
      if (!c.items.length) list.innerHTML = '<div class="empty">Segera hadir ✨</div>';
      c.items.forEach((e) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ep';
        b.innerHTML = `<span class="m ${e.method}">${e.method}</span><span class="t"><b>${e.name}</b><span class="p mono">${e.path}</span></span><i class="fa-solid fa-chevron-right go"></i>`;
        b.addEventListener('click', () => openSheet(e));
        list.append(b);
      });
      sec.append(list);
      box.append(sec);
    });
  }

  // ---------- Panel eksekusi -----------------------------------------------------------
  function openSheet(e) {
    abortRun();
    ep = e; vals = {};
    resetResult();
    $('#feat').textContent = e.name;
    $('#method').textContent = e.method;
    $('#method').className = `m ${e.method}`;
    $('#epDesc').textContent = e.desc || '';

    const box = $('#fields');
    box.innerHTML = '';
    e.params.forEach((p) => {
      const l = document.createElement('label');
      l.textContent = p.label;
      const i = document.createElement('input');
      i.placeholder = p.placeholder || '';
      i.autocomplete = 'off';
      i.addEventListener('input', () => { vals[p.key] = i.value; refresh(); });
      l.append(i);
      box.append(l);
    });

    const tabs = $('#tabs');
    tabs.innerHTML = '';
    Object.keys(SNIPS).forEach((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tab${n === lang ? ' on' : ''}`;
      b.textContent = n;
      b.addEventListener('click', () => { lang = n; tabs.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t === b)); refresh(); });
      tabs.append(b);
    });

    refresh();
    $('#sheet').classList.add('on');
    $('#sheet').setAttribute('aria-hidden', 'false');
    document.body.classList.add('lock');
  }

  // Batalkan request yang masih berjalan & kosongkan hasil lama
  function abortRun() { if (ctrl) { ctrl.abort(); ctrl = null; } }
  function resetResult() {
    $('#res').hidden = true;
    $('#out').textContent = '';
    $('#out').classList.remove('wait');
    $('#code').textContent = ''; $('#meta').textContent = '';
    lastText = '';
    setBusy(false, 'siap dijalankan');
  }
  function setBusy(on, text) {
    const b = $('#run');
    b.classList.toggle('busy', on);
    b.disabled = on;
    b.setAttribute('aria-busy', on ? 'true' : 'false');
    $('#state').textContent = text;
  }

  // Kosongkan input + respons agar endpoint yang sama bisa dicoba lagi dengan input lain
  function resetAll() {
    abortRun();
    vals = {};
    document.querySelectorAll('#fields input').forEach((i) => { i.value = ''; });
    resetResult();
    refresh();
    const f = document.querySelector('#fields input');
    if (f) f.focus();
  }

  // Unduh respons sebagai file .json, nama file mengikuti endpoint (mis. stalk-github.json)
  function download() {
    if (!lastText) return;
    const name = ep.path.replace(/^\/api\//, '').replace(/\//g, '-') + '.json';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lastText], { type: 'application/json' }));
    a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function closeSheet() {
    abortRun();
    $('#sheet').classList.remove('on');
    $('#sheet').setAttribute('aria-hidden', 'true');
    document.body.classList.remove('lock');
  }

  function refresh() {
    const url = urlOf();
    $('#snip').textContent = SNIPS[lang](ep.method, url, bodyOf());

    // GET: link bisa dibuka di tab baru. POST: hanya ditampilkan.
    const box = $('#link');
    box.innerHTML = '';
    if (ep.method === 'GET') {
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = url;
      box.append(a);
    } else {
      box.textContent = url;
    }
  }

  async function run() {
    if (ctrl) return; // sedang berjalan
    const b = bodyOf(), t0 = performance.now();
    ctrl = new AbortController();
    const mine = ctrl;

    // Hasil lama langsung dihapus: kotak respons kosong sampai hasil baru datang
    $('#res').hidden = false;
    $('#out').textContent = '';
    $('#out').classList.add('wait');
    $('#code').textContent = '…'; $('#code').className = 'badge';
    $('#meta').textContent = '';
    setBusy(true, 'mencoba…');

    let code = 0, text = '', ok = false;
    try {
      const r = await fetch(urlOf(), {
        method: ep.method,
        headers: b ? { 'Content-Type': 'application/json' } : {},
        body: b ? JSON.stringify(b) : undefined,
        signal: mine.signal,
      });
      code = r.status; ok = r.ok; text = await r.text();
    } catch (e) {
      if (mine.signal.aborted) return; // panel ditutup / endpoint diganti
      text = String(e.message || e);
    }
    if (ctrl !== mine) return;
    ctrl = null;
    const ms = Math.round(performance.now() - t0);

    let html;
    try { text = JSON.stringify(JSON.parse(text), null, 2); html = highlight(text); }
    catch { html = esc(text); }

    $('#out').classList.remove('wait');
    $('#code').textContent = code ? `${code} ${STATUS[code] || ''}`.trim() : 'ERROR';
    $('#code').className = `badge ${ok ? 'ok' : 'bad'}`;
    $('#meta').textContent = `${ms} ms · ${new Blob([text]).size} B`;
    $('#out').innerHTML = html;
    lastText = text;
    setBusy(false, ok ? 'selesai' : 'selesai dengan error');
    $('#res').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderList();
    $('#run').addEventListener('click', run);
    $('#reset').addEventListener('click', resetAll);
    $('#dl').addEventListener('click', download);
    document.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', closeSheet));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  });
})();
