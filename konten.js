/* =====================================================================
   Modul KONTEN — Portal LCA (cerdaslca.org)
   Posting foto, album, video, dokumen, audio, dan tautan dari /admin
   tanpa perlu menyunting kode / builder.

   Tanpa dependensi tambahan (cukup Node 18+). Bisa dipakai di server
   node:http biasa maupun Express.

   Penyimpanan:
     <KONTEN_DIR>/konten.json      → daftar posting
     <KONTEN_DIR>/unggahan/*       → berkas yang diunggah
   Di Railway, KONTEN_DIR WAJIB diarahkan ke Volume (mis. /data),
   kalau tidak, berkas hilang setiap kali deploy ulang.

   Rute yang ditangani:
     GET    /api/konten                 → posting terbit (publik)
     GET    /konten-portal.js           → skrip tampilan di portal (publik)
     GET    /unggahan/<berkas>          → berkas unggahan (publik, mendukung Range)
     GET    /api/admin/konten           → semua posting + pemakaian ruang (admin)
     POST   /api/admin/konten           → buat posting (admin)
     PATCH  /api/admin/konten/<id>      → ubah posting (admin)
     DELETE /api/admin/konten/<id>      → hapus posting + berkasnya (admin)
     PUT    /api/admin/unggah?nama=...  → unggah 1 berkas (body mentah) (admin)
   ===================================================================== */
'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const JENIS = ['foto', 'video', 'dokumen', 'audio', 'tautan'];
const HALAMAN = ['galeri', 'kegiatan', 'laporan', 'legalitas', 'gencar', 'sensus', 'pendidikan',
  'wakaf', 'guru', 'tafaqur', 'program15', 'kajian', 'dampak', 'medsos', 'tentang', 'struktur', 'gabung'];

// Hanya tipe aman yang boleh diunggah (tidak ada .html/.svg/.js agar tidak bisa disisipi skrip).
const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', aac: 'audio/aac',
  pdf: 'application/pdf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv; charset=utf-8', txt: 'text/plain; charset=utf-8', zip: 'application/zip', rar: 'application/vnd.rar',
  epub: 'application/epub+zip'
};
const INLINE = /^(image|video|audio)\/|^application\/pdf$/;

function teks(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max); }
function tautanAman(u) { u = teks(u, 2000); return /^https?:\/\//i.test(u) ? u : ''; }
function idBaru() { return Date.now().toString(36) + crypto.randomBytes(4).toString('hex'); }

function kirim(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) }, extra || {}));
  res.end(body);
}

function bacaJSON(req, batas) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body); // Express sudah mem-parse
  return new Promise((ok, gagal) => {
    let n = 0; const bag = [];
    req.on('data', c => { n += c.length; if (n > batas) { gagal(Object.assign(new Error('Data terlalu besar'), { status: 413 })); req.destroy(); } else bag.push(c); });
    req.on('end', () => { try { ok(bag.length ? JSON.parse(Buffer.concat(bag).toString('utf8')) : {}); } catch (e) { gagal(Object.assign(new Error('JSON tidak valid'), { status: 400 })); } });
    req.on('error', gagal);
  });
}

module.exports = function buatKonten(opsi) {
  opsi = opsi || {};
  const DIR = path.resolve(opsi.dataDir || process.env.KONTEN_DIR || path.join(process.cwd(), 'data'));
  const UP = path.join(DIR, 'unggahan');
  const DB = path.join(DIR, 'konten.json');
  const MAKS = (Number(opsi.maxUploadMB || process.env.KONTEN_MAKS_MB) || 300) * 1024 * 1024;
  const isAdmin = opsi.isAdmin || (() => false);
  const WIDGET = path.join(__dirname, 'konten-portal.js');
  fs.mkdirSync(UP, { recursive: true });

  let data = null, antre = Promise.resolve();
  async function muat() {
    if (data) return data;
    try { data = JSON.parse(await fsp.readFile(DB, 'utf8')); if (!Array.isArray(data.items)) data = { items: [] }; }
    catch (e) { data = { items: [] }; }
    return data;
  }
  function simpan() {
    antre = antre.then(async () => {
      const tmp = DB + '.' + process.pid + '.tmp';
      await fsp.writeFile(tmp, JSON.stringify(data, null, 1));
      await fsp.rename(tmp, DB);
    });
    return antre;
  }

  function urut(a, b) {
    if (!!b.sematkan !== !!a.sematkan) return b.sematkan ? 1 : -1;
    return String(b.tanggal || b.dibuat).localeCompare(String(a.tanggal || a.dibuat)) || String(b.dibuat).localeCompare(String(a.dibuat));
  }

  function bersihkanBerkas(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 200).map(b => ({
      url: /^\/unggahan\/[A-Za-z0-9._-]+$/.test(b && b.url) ? b.url : tautanAman(b && b.url),
      thumb: /^\/unggahan\/[A-Za-z0-9._-]+$/.test(b && b.thumb) ? b.thumb : '',
      nama: teks(b && b.nama, 200),
      mime: teks(b && b.mime, 120),
      ukuran: Math.max(0, Number(b && b.ukuran) || 0),
      w: Number(b && b.w) || undefined, h: Number(b && b.h) || undefined,
      ket: teks(b && b.ket, 300)
    })).filter(b => b.url);
  }

  function rapikan(src, lama) {
    const o = Object.assign({}, lama || {});
    if ('jenis' in src) o.jenis = JENIS.includes(src.jenis) ? src.jenis : 'foto';
    if ('judul' in src) o.judul = teks(src.judul, 200);
    if ('keterangan' in src) o.keterangan = teks(src.keterangan, 5000);
    if ('kategori' in src) o.kategori = teks(src.kategori, 60);
    if ('halaman' in src) o.halaman = HALAMAN.includes(src.halaman) ? src.halaman : 'galeri';
    if ('tanggal' in src) o.tanggal = /^\d{4}-\d{2}-\d{2}$/.test(src.tanggal) ? src.tanggal : '';
    if ('tautan' in src) o.tautan = tautanAman(src.tautan);
    if ('berkas' in src) o.berkas = bersihkanBerkas(src.berkas);
    if ('status' in src) o.status = src.status === 'terbit' ? 'terbit' : 'draf';
    if ('sematkan' in src) o.sematkan = !!src.sematkan;
    return o;
  }

  function berkasMilik(item) {
    const s = new Set();
    (item.berkas || []).forEach(b => { [b.url, b.thumb].forEach(u => { if (u && u.indexOf('/unggahan/') === 0) s.add(u.slice(10)); }); });
    return s;
  }
  async function hapusYatim(item) {
    const pakai = new Set(); data.items.forEach(i => berkasMilik(i).forEach(f => pakai.add(f)));
    for (const f of berkasMilik(item)) if (!pakai.has(f)) await fsp.unlink(path.join(UP, f)).catch(() => {});
  }
  async function ruang() {
    let n = 0, c = 0;
    for (const f of await fsp.readdir(UP).catch(() => [])) { try { n += (await fsp.stat(path.join(UP, f))).size; c++; } catch (e) {} }
    return { terpakai: n, berkas: c, maksUnggah: MAKS };
  }

  async function unggah(req, res, url) {
    const asli = teks(url.searchParams.get('nama') || 'berkas', 160);
    const ext = (asli.split('.').pop() || '').toLowerCase();
    if (!MIME[ext]) return kirim(res, 415, { ok: false, error: 'Jenis berkas .' + ext + ' tidak didukung.' });
    const pjg = Number(req.headers['content-length'] || 0);
    if (pjg > MAKS) return kirim(res, 413, { ok: false, error: 'Berkas terlalu besar (maks ' + Math.round(MAKS / 1048576) + ' MB). Untuk video panjang, unggah ke YouTube lalu posting sebagai Tautan.' });
    const dasar = asli.replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'berkas';
    const nama = dasar + '-' + crypto.randomBytes(5).toString('hex') + '.' + ext;
    const tujuan = path.join(UP, nama), tmp = tujuan + '.part';
    let n = 0;
    await new Promise((ok, gagal) => {
      const out = fs.createWriteStream(tmp);
      req.on('data', c => { n += c.length; if (n > MAKS) { req.unpipe(out); out.destroy(); gagal(Object.assign(new Error('Berkas terlalu besar'), { status: 413 })); } });
      req.on('error', gagal); out.on('error', gagal); out.on('finish', ok);
      req.pipe(out);
    }).catch(async e => { await fsp.unlink(tmp).catch(() => {}); throw e; });
    if (!n) { await fsp.unlink(tmp).catch(() => {}); return kirim(res, 400, { ok: false, error: 'Berkas kosong.' }); }
    await fsp.rename(tmp, tujuan);
    kirim(res, 200, { ok: true, berkas: { url: '/unggahan/' + nama, nama: asli, mime: MIME[ext].split(';')[0], ukuran: n } });
  }

  async function sajikan(req, res, nama, url) {
    if (!/^[A-Za-z0-9._-]+$/.test(nama) || nama.endsWith('.part')) return kirim(res, 404, { ok: false });
    const f = path.join(UP, nama);
    let st; try { st = await fsp.stat(f); } catch (e) { return kirim(res, 404, { ok: false, error: 'Berkas tidak ditemukan' }); }
    const mime = MIME[(nama.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
    const h = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Last-Modified': st.mtime.toUTCString() };
    const unduh = url.searchParams.get('unduh');
    if (unduh || !INLINE.test(mime)) {
      const nm = teks(unduh && unduh !== '1' ? unduh : nama, 160).replace(/["\\\r\n]/g, '');
      h['Content-Disposition'] = 'attachment; filename="' + nm.replace(/[^\x20-\x7e]/g, '_') + '"; filename*=UTF-8\'\'' + encodeURIComponent(nm);
    }
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      let a = r[1] ? +r[1] : st.size - +r[2], b = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1;
      if (!r[1]) a = Math.max(0, a);
      if (a > b || a >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
      res.writeHead(206, Object.assign(h, { 'Content-Range': 'bytes ' + a + '-' + b + '/' + st.size, 'Content-Length': b - a + 1 }));
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(f, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, Object.assign(h, { 'Content-Length': st.size }));
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).pipe(res);
  }

  async function handle(req, res) {
    const url = new URL(req.originalUrl || req.url, 'http://lca.local');
    const p = url.pathname, m = req.method;
    try {
      // ---------- Publik ----------
      if (p === '/api/konten' && m === 'GET') {
        await muat();
        const items = data.items.filter(i => i.status === 'terbit').sort(urut);
        return kirim(res, 200, { ok: true, items }, { 'Cache-Control': 'no-cache' }), true;
      }
      if (p === '/konten-portal.js' && (m === 'GET' || m === 'HEAD')) {
        const js = await fsp.readFile(WIDGET);
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Length': js.length });
        return res.end(m === 'HEAD' ? undefined : js), true;
      }
      if (p.indexOf('/unggahan/') === 0 && (m === 'GET' || m === 'HEAD')) { await sajikan(req, res, decodeURIComponent(p.slice(10)), url); return true; }

      // ---------- Admin ----------
      if (p !== '/api/admin/konten' && p.indexOf('/api/admin/konten/') !== 0 && p !== '/api/admin/unggah') return false;
      if (!(await isAdmin(req))) return kirim(res, 401, { ok: false, error: 'Silakan masuk.' }), true;
      if (m !== 'GET' && req.headers['x-lca'] !== '1') return kirim(res, 403, { ok: false, error: 'Permintaan ditolak.' }), true;
      await muat();

      if (p === '/api/admin/unggah' && (m === 'PUT' || m === 'POST')) { await unggah(req, res, url); return true; }
      if (p === '/api/admin/konten' && m === 'GET') return kirim(res, 200, { ok: true, items: data.items.slice().sort(urut), ruang: await ruang() }), true;
      if (p === '/api/admin/konten' && m === 'POST') {
        const b = await bacaJSON(req, 2e6);
        const now = new Date().toISOString();
        const item = rapikan(Object.assign({ jenis: 'foto', judul: '', keterangan: '', kategori: '', halaman: 'galeri', tanggal: '', tautan: '', berkas: [], status: 'draf', sematkan: false }, b));
        item.id = idBaru(); item.dibuat = now; item.diubah = now;
        if (!item.judul) return kirim(res, 400, { ok: false, error: 'Judul wajib diisi.' }), true;
        if (item.jenis === 'tautan' ? !item.tautan : !item.berkas.length) return kirim(res, 400, { ok: false, error: item.jenis === 'tautan' ? 'Alamat tautan wajib diisi.' : 'Unggah minimal satu berkas.' }), true;
        data.items.push(item); await simpan();
        return kirim(res, 200, { ok: true, data: item }), true;
      }
      const id = decodeURIComponent(p.slice('/api/admin/konten/'.length));
      const idx = data.items.findIndex(i => i.id === id);
      if (idx < 0) return kirim(res, 404, { ok: false, error: 'Posting tidak ditemukan.' }), true;
      if (m === 'PATCH' || m === 'PUT') {
        const lama = data.items[idx];
        const baru = rapikan(await bacaJSON(req, 2e6), lama);
        if (!baru.judul) return kirim(res, 400, { ok: false, error: 'Judul wajib diisi.' }), true;
        baru.diubah = new Date().toISOString();
        data.items[idx] = baru;
        await hapusYatim(lama); await simpan();
        return kirim(res, 200, { ok: true, data: baru }), true;
      }
      if (m === 'DELETE') {
        const [lama] = data.items.splice(idx, 1);
        await hapusYatim(lama); await simpan();
        return kirim(res, 200, { ok: true }), true;
      }
      return kirim(res, 405, { ok: false, error: 'Metode tidak didukung.' }), true;
    } catch (e) {
      if (!res.headersSent) kirim(res, e.status || 500, { ok: false, error: e.status ? e.message : 'Terjadi kesalahan server.' });
      if (!e.status) console.error('[konten]', e);
      return true;
    }
  }

  handle.dir = DIR;
  // Sisipkan ke halaman portal agar posting tampil otomatis di halaman tujuan.
  handle.tagPortal = '<script src="/konten-portal.js" defer></script>';
  // Sisipkan tag di atas ke HTML portal (sebelum </body>, atau di akhir bila tidak ada).
  handle.sisipkan = html => html.indexOf('konten-portal.js') > -1 ? html : (/<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, handle.tagPortal + '</body>') : html + handle.tagPortal);
  // Pemakaian di Express: app.use(konten.express)
  handle.express = (req, res, next) => { handle(req, res).then(h => { if (!h) next(); }, next); };
  return handle;
};
