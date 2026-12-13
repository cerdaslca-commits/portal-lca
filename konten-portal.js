/* =====================================================================
   konten-portal.js — menampilkan posting dari menu Admin › Konten
   langsung di halaman portal cerdaslca.org (tanpa builder).
   - Foto/album  → masuk ke grid Galeri (ikut filter & lightbox bawaan)
   - Video       → pemutar video di bagian "Video"
   - YouTube dll → kartu video di "Video YouTube LCA per program"
   - Dokumen, audio, tautan lain → blok "Dokumen & Unduhan"
   Halaman lain (laporan, legalitas, gencar, dst.) mendapat blok
   "Dokumentasi & Unduhan" di bagian bawah halaman.
   ===================================================================== */
(function () {
  'use strict';
  if (window.__lcaKonten) return; window.__lcaKonten = 1;
  var $ = function (s, r) { return (r || document).querySelector(s) };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)) };
  function esc(t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML }
  function tgl(s) { if (!s) return ''; var d = new Date(s.length === 10 ? s + 'T12:00:00+07:00' : s); return isNaN(d) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) }
  function ukuran(n) { if (!n) return ''; var u = ['B', 'KB', 'MB', 'GB'], i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++ } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + ' ' + u[i] }
  function ext(nm) { var m = /\.([a-z0-9]{2,5})$/i.exec(nm || ''); return m ? m[1].toUpperCase() : 'FILE' }
  function baru(it) { var t = Date.parse(it.dibuat || ''); return t && Date.now() - t < 14 * 864e5 }
  function yt(u) { var m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i.exec(u || ''); return m ? m[1] : '' }
  function platform(u) {
    if (yt(u)) return 'YouTube'; if (/tiktok\.com/i.test(u)) return 'TikTok'; if (/instagram\.com/i.test(u)) return 'Instagram';
    if (/facebook\.com|fb\.watch/i.test(u)) return 'Facebook'; if (/drive\.google\.com|docs\.google\.com/i.test(u)) return 'Google Drive'; return ''
  }
  var VIDEO_LINK = /YouTube|TikTok|Instagram|Facebook/;

  var CSS = '' +
    '.lck{margin:44px 0 8px;padding-top:8px;border-top:1px solid var(--rule,#DAE0D8)}' +
    '.lck .eyebrow{margin-bottom:2px}' +
    '.lck h2{margin-top:10px}' +
    '.lck-new{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;background:#FFD400;color:#3a2c00;font-size:9.5px;letter-spacing:.08em;vertical-align:1px}' +
    '.gal figure.lck-v{cursor:default;aspect-ratio:16/9}' +
    '.gal figure.lck-v video{object-fit:contain;background:#0b1713}' +
    '.gal figure.lck-v figcaption{top:0;bottom:auto;padding:8px 10px 22px;background:linear-gradient(rgba(0,0,0,.7),transparent);pointer-events:none}' +
    '.lck-docs{display:grid;gap:10px;margin:14px 0;font-family:var(--f-ui,system-ui,sans-serif)}' +
    '.lck-doc{display:flex;gap:14px;align-items:center;padding:12px 14px;border:1px solid var(--rule,#DAE0D8);border-radius:12px;background:var(--sheet,#fff);transition:border-color .2s,box-shadow .2s}' +
    '.lck-doc:hover{border-color:var(--green,#0E5A47);box-shadow:0 8px 24px -16px rgba(0,50,38,.45)}' +
    '.lck-ic{flex:none;width:46px;height:54px;border-radius:8px;background:var(--green-soft,#E2EEE7);color:var(--green,#0E5A47);display:grid;place-items:center;font-size:10.5px;font-weight:700;letter-spacing:.04em;position:relative}' +
    '.lck-ic::before{content:"";position:absolute;top:0;right:0;border-width:0 12px 12px 0;border-style:solid;border-color:transparent var(--paper,#F4F6F1) var(--rule,#DAE0D8) transparent;border-radius:0 8px 0 3px}' +
    '.lck-ic.pdf{background:#FBE6E3;color:#A3342A}.lck-ic.aud{background:var(--gold-soft,#F5EAD3);color:var(--gold,#A6731C)}.lck-ic.lnk{background:#E3ECFA;color:#1F4E9A}' +
    '.lck-tx{flex:1;min-width:0}' +
    '.lck-tx b{display:block;font-size:15px;line-height:1.35;color:var(--ink,#15221E)}' +
    '.lck-tx small{display:block;color:var(--muted,#5A6862);font-size:12.5px;margin-top:2px}' +
    '.lck-tx p{margin:4px 0 0;font-size:13.5px;line-height:1.5;color:var(--muted,#5A6862)}' +
    '.lck-tx audio{width:100%;margin-top:8px;height:36px}' +
    '.lck-act{display:flex;gap:6px;flex:none}' +
    '.lck-act a{font-size:13px;font-weight:600;text-decoration:none;padding:7px 12px;border-radius:8px;border:1px solid var(--rule,#DAE0D8);color:var(--ink,#15221E);background:var(--sheet,#fff);white-space:nowrap}' +
    '.lck-act a:hover{border-color:var(--green,#0E5A47);color:var(--green,#0E5A47)}' +
    '.lck-act a.pri{background:var(--green,#0E5A47);border-color:var(--green,#0E5A47);color:var(--on-green,#fff)}' +
    '.lck-sub{font-family:var(--f-ui,system-ui,sans-serif);font-size:12px;letter-spacing:.08em;text-transform:uppercase;font-weight:600;color:var(--muted,#5A6862);margin:22px 0 4px}' +
    '@media(max-width:560px){.lck-doc{flex-wrap:wrap}.lck-act{width:100%}.lck-act a{flex:1;text-align:center}}';

  function figFoto(it, b, i, n) {
    var cap = (b.ket || it.judul) + (n > 1 && !b.ket ? ' (' + (i + 1) + '/' + n + ')' : '');
    var src = esc(b.url), set = b.thumb ? ' srcset="' + esc(b.thumb) + ' 640w, ' + src + ' 2400w" sizes="(max-width:700px) 50vw, 320px"' : '';
    return '<figure data-cat="' + esc(it.kategori || 'Lainnya') + '" data-lck="' + esc(it.id) + '"><img loading="lazy" decoding="async" src="' + src + '"' + set + ' alt="' + esc(cap) + '"><figcaption><b>' + esc(it.kategori || 'Dokumentasi') + (baru(it) ? '<span class="lck-new">BARU</span>' : '') + '</b>' + esc(cap) + '</figcaption></figure>'
  }
  function figVideo(it, b) {
    return '<figure class="lck-v" data-cat="' + esc(it.kategori || 'Lainnya') + '" data-lck="' + esc(it.id) + '"><video controls playsinline preload="metadata"' + (b.thumb ? ' poster="' + esc(b.thumb) + '"' : '') + ' src="' + esc(b.url) + '" aria-label="' + esc(it.judul) + '"></video><figcaption><b>' + esc(it.kategori || 'Video') + (baru(it) ? '<span class="lck-new">BARU</span>' : '') + '</b>' + esc(it.judul) + '</figcaption></figure>'
  }
  function vcard(it) {
    var p = platform(it.tautan);
    return '<a class="vcard" data-vcat="' + esc(it.kategori || 'Lainnya') + '" data-lck="' + esc(it.id) + '" href="' + esc(it.tautan) + '" target="_blank" rel="noopener"><span class="vplay" aria-hidden="true"></span><span class="vt"><b>' + esc(it.kategori || p) + (baru(it) ? '<span class="lck-new">BARU</span>' : '') + '</b>' + esc(it.judul) + '</span><span class="vgo">' + esc(p) + ' ↗</span></a>'
  }
  function meta(it, b) { return [it.kategori, tgl(it.tanggal || it.dibuat), b && ukuran(b.ukuran)].filter(Boolean).map(esc).join(' · ') }
  function docRow(it) {
    var h = '';
    if (it.jenis === 'tautan') {
      var p = platform(it.tautan) || 'Tautan';
      return '<div class="lck-doc" data-lck="' + esc(it.id) + '"><span class="lck-ic lnk">' + (p === 'Google Drive' ? 'DRIVE' : 'LINK') + '</span><div class="lck-tx"><b>' + esc(it.judul) + (baru(it) ? '<span class="lck-new">BARU</span>' : '') + '</b><small>' + meta(it) + '</small>' + (it.keterangan ? '<p>' + esc(it.keterangan) + '</p>' : '') + '</div><div class="lck-act"><a class="pri" href="' + esc(it.tautan) + '" target="_blank" rel="noopener">Buka ' + esc(p === 'Tautan' ? '' : p) + ' ↗</a></div></div>'
    }
    (it.berkas || []).forEach(function (b, i) {
      var e = ext(b.nama || b.url), aud = it.jenis === 'audio' || /^audio\//.test(b.mime || '');
      var judul = it.berkas.length > 1 ? (b.ket || b.nama || it.judul) : it.judul;
      var dl = esc(b.url) + '?unduh=' + encodeURIComponent(b.nama || 'berkas.' + e.toLowerCase());
      h += '<div class="lck-doc" data-lck="' + esc(it.id) + '"><span class="lck-ic ' + (aud ? 'aud' : e === 'PDF' ? 'pdf' : '') + '">' + esc(e) + '</span><div class="lck-tx"><b>' + esc(judul) + (i === 0 && baru(it) ? '<span class="lck-new">BARU</span>' : '') + '</b><small>' + meta(it, b) + '</small>' + (i === 0 && it.keterangan ? '<p>' + esc(it.keterangan) + '</p>' : '') + (aud ? '<audio controls preload="none" src="' + esc(b.url) + '"></audio>' : '') + '</div><div class="lck-act">' + (!aud && /PDF|JPG|JPEG|PNG|WEBP/.test(e) ? '<a href="' + esc(b.url) + '" target="_blank" rel="noopener">Lihat</a>' : '') + '<a class="pri" href="' + dl + '">Unduh</a></div></div>'
    });
    return h
  }

  function pastikanFilter(boxSel, kat, itemSel, attr) {
    var box = $(boxSel); if (!box || !kat) return;
    if ($$('button', box).some(function (b) { return b.textContent === kat })) return;
    var b = document.createElement('button'); b.type = 'button'; b.textContent = kat; box.appendChild(b);
    b.addEventListener('click', function () {
      $$('button', box).forEach(function (x) { x.classList.toggle('on', x === b) });
      $$(itemSel).forEach(function (f) { f.hidden = f.dataset[attr] !== kat })
    })
  }

  function blok(sec, judul, isi) {
    var el = document.createElement('section'); el.className = 'lck';
    el.innerHTML = '<span class="eyebrow">Terbaru dari LCA</span><h2>' + judul + '</h2>' + isi;
    sec.appendChild(el); return el
  }

  function renderGaleri(sec, items) {
    var grid = $('#gallery', sec), docs = [];
    var vgal = null; $$('h2', sec).some(function (h) { if (/^\s*Video\s*$/.test(h.textContent)) { var n = h.nextElementSibling; if (n && n.classList.contains('gal')) vgal = n; return true } });
    var vlist = $('#vgallery', sec);
    var fotoHTML = '', vidHTML = '', vcHTML = '';
    items.forEach(function (it) {
      if (it.jenis === 'foto') { it.berkas.forEach(function (b, i) { fotoHTML += figFoto(it, b, i, it.berkas.length) }); pastikanFilter('#gfilter', it.kategori || 'Lainnya', '#gallery figure', 'cat') }
      else if (it.jenis === 'video') it.berkas.forEach(function (b) { vidHTML += figVideo(it, b) });
      else if (it.jenis === 'tautan' && VIDEO_LINK.test(platform(it.tautan)) && vlist) { vcHTML += vcard(it); pastikanFilter('#vfilter', it.kategori || 'Lainnya', '#vgallery .vcard', 'vcat') }
      else docs.push(it)
    });
    if (fotoHTML) { if (grid) grid.insertAdjacentHTML('afterbegin', fotoHTML); else blok(sec, 'Foto terbaru', '<div class="gal">' + fotoHTML + '</div>') }
    if (vidHTML) { if (vgal) vgal.insertAdjacentHTML('afterbegin', vidHTML); else blok(sec, 'Video terbaru', '<div class="gal">' + vidHTML + '</div>') }
    if (vcHTML) vlist.insertAdjacentHTML('afterbegin', vcHTML);
    if (docs.length) blok(sec, 'Dokumen &amp; <em>Unduhan</em>', '<div class="lck-docs">' + docs.map(docRow).join('') + '</div>')
  }

  function renderUmum(sec, items) {
    var foto = '', vid = '', docs = '';
    items.forEach(function (it) {
      if (it.jenis === 'foto') it.berkas.forEach(function (b, i) { foto += figFoto(it, b, i, it.berkas.length) });
      else if (it.jenis === 'video') it.berkas.forEach(function (b) { vid += figVideo(it, b) });
      else if (it.jenis === 'tautan' && yt(it.tautan)) vid += '<figure class="lck-v" data-lck="' + esc(it.id) + '"><iframe src="https://www.youtube-nocookie.com/embed/' + yt(it.tautan) + '" title="' + esc(it.judul) + '" loading="lazy" allow="accelerometer;encrypted-media;gyroscope;picture-in-picture" allowfullscreen style="width:100%;height:100%;border:0;display:block"></iframe></figure>';
      else docs += docRow(it)
    });
    var h = '';
    if (foto) h += '<div class="lck-sub">Foto</div><div class="gal">' + foto + '</div>';
    if (vid) h += '<div class="lck-sub">Video</div><div class="gal">' + vid + '</div>';
    if (docs) h += '<div class="lck-sub">Dokumen &amp; tautan</div><div class="lck-docs">' + docs + '</div>';
    if (h) blok(sec, 'Dokumentasi &amp; <em>Unduhan</em>', h)
  }

  function jalan() {
    if (!$('section.page[id^="p-"]')) return; // bukan halaman portal
    fetch('/api/konten', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null }).then(function (j) {
      if (!j || !Array.isArray(j.items) || !j.items.length) return;
      var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      var per = {};
      j.items.forEach(function (it) { it.berkas = it.berkas || []; (per[it.halaman || 'galeri'] = per[it.halaman || 'galeri'] || []).push(it) });
      Object.keys(per).forEach(function (h) {
        var sec = document.getElementById('p-' + h); if (!sec) return;
        if (h === 'galeri') renderGaleri(sec, per[h]); else renderUmum(sec, per[h])
      })
    }).catch(function () { })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', jalan); else jalan()
})();
