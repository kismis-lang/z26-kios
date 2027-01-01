import { $, $$, esc, n, rp, KODE, NAMA, tgl, tglJam, ini, pct, uid, toast, I, lsGet, lsSet, debounce, tglWIB, sak, jam, dtLocal, fromLocal } from './util.js';
import { sb, S, loadProfile, loadAll, reloadTx, loadTahun, isMgr, isAdmin, isSuper, bisaPindahKios, namaKios, isKoperasi, uangNota, hargaNota, all, ringkasHariIni, totalBelum, stokProduk, perPoktan, penjualan14Hari, sum, z, ptDari, sisaPt, PT_BULAN } from './data.js';
import { hooks, nav, openDrawer, closeDrawer, isDrawerOpen, barHtml, lbar, berat, kgSak } from './ui.js';
import { hapusSale, hapusBf, openJual, openSale, openAmbil, openBelumInput, openPetaniForm, openDptForm, cetakNota, openHitung, openImporRekap, bagikanNota } from './forms.js';
import { exportPetani, exportPenjualan, openImportPetani } from './xls.js';
import { openImporBerkas, bukaBerkas, unggahStok } from './berkas.js';

// ===== tema =====
const root = document.documentElement;
function applyTheme() {
  root.dataset.theme = lsGet('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.dataset.accent = lsGet('accent', 'hijau');
  // warna bilah status HP (jam, baterai, sinyal) = warna latar, bukan warna tema
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim() || (root.dataset.theme === 'dark' ? '#12161d' : '#eef1f5');
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.remove());
  const m = document.createElement('meta'); m.name = 'theme-color'; m.content = bg; document.head.appendChild(m);
}
applyTheme();

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="zbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset=".55" stop-color="#059669"/><stop offset="1" stop-color="#065f46"/></linearGradient><radialGradient id="zgl" cx=".28" cy=".2" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><linearGradient id="zlf" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ecfdf5"/><stop offset="1" stop-color="#ffffff"/></linearGradient><linearGradient id="zgr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><rect class="zb" width="120" height="120" rx="32" fill="url(#zbg)"/><rect width="120" height="120" rx="32" fill="url(#zgl)"/><path class="zs" d="M30 84 Q60 72 90 84" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/><path class="zt" d="M60 80 C60 68 60 58 63 46" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path class="zl1" d="M60 66 C45 67 33 57 31 40 C47 39 58 49 60 66Z" fill="url(#zlf)"/><path class="zl2" d="M62 54 C63 37 76 25 93 24 C94 42 81 54 62 54Z" fill="#d1fae5"/><path class="zl2" d="M66 50 L86 30" stroke="#059669" stroke-opacity=".35" stroke-width="2" stroke-linecap="round" fill="none"/><circle class="zg1" cx="44" cy="96" r="6" fill="url(#zgr)"/><circle class="zg2" cx="60" cy="99" r="6" fill="url(#zgr)"/><circle class="zg3" cx="76" cy="96" r="6" fill="url(#zgr)"/></svg>`;
let logoN = 0;   // id gradien dibuat unik per logo, supaya tetap tampil walau logo lain tersembunyi
const logo = () => { const u = 'L' + (++logoN); return LOGO_SVG.replace(/id="(z\w+)"/g, `id="$1${u}"`).replace(/url\(#(z\w+)\)/g, `url(#$1${u})`); };
// nomor versi: dinaikkan setiap ada perubahan yang diunggah
const VERSI = '2.7.3', VERSI_TGL = '21 Des 2026';

const MENU = [
  ['beranda', 'Beranda', I.home], ['petani', 'Petani', I.users], ['penjualan', 'Penjualan', I.cart], ['belum', 'Belum ambil / input', I.alert],
  ['gudang', 'Gudang', I.box], ['ambil', 'Riwayat pengambilan', I.truck], ['luar', 'Luar kelompok', I.out], ['poktan', 'Poktan & kuota', I.map], ['keuangan', 'Keuangan', I.money], ['pengaturan', 'Pengaturan', I.gear],
];
const BNAV = ['beranda', 'petani', 'penjualan', 'gudang', 'lainnya'];
const VIEWS = [...MENU.map(m => m[0]), 'lainnya'];
let view = 'beranda';
const F = { q: '', poktan: '', kom: '', st: '', lim: 60, open: new Set(), pq: '', pr: '7', bs: 'ba', aq: '', aj: '', alim: 40 };

// ===== riwayat (tombol kembali di HP) + posisi gulir =====
history.scrollRestoration = 'manual';
const hashView = () => { const v = (location.hash || '').replace(/^#\/?/, '').split('?')[0]; return VIEWS.includes(v) ? v : 'beranda'; };
function saveScroll() { if (nav.eid && !isDrawerOpen()) nav.scroll[nav.eid] = window.scrollY; try { sessionStorage.setItem('z26scroll', JSON.stringify(nav.scroll)); } catch { } }
function restoreScroll(y, tries = 0) { window.scrollTo(0, y); if (tries < 8 && Math.abs(window.scrollY - y) > 4) setTimeout(() => restoreScroll(y, tries + 1), 80); }
addEventListener('scroll', debounce(saveScroll, 120), { passive: true });
function go(v, opts = {}) {
  if (v === view && !opts.force) { window.scrollTo(0, 0); return; }
  saveScroll(); closeDrawerQuiet();
  view = v; nav.eid = uid(); history.pushState({ id: nav.eid }, '', '#/' + v);
  render(); window.scrollTo(0, 0);
}
function closeDrawerQuiet() { if (isDrawerOpen()) { $('#drawer').classList.remove('on'); $('#veil').classList.remove('on'); closeDrawer(true); } }
addEventListener('popstate', e => {
  if (keluarApp) { keluarApp = false; history.back(); return; }
  const st = e.state || {};
  if (isDrawerOpen() && !st.drawer) { closeDrawer(true); return; }       // kembali = tutup laci
  if (st.id && st.id === nav.eid) return;                                // masih halaman yang sama
  if (!$('#page')) return;
  nav.eid = st.id || uid(); view = hashView(); render();
  restoreScroll(nav.scroll[nav.eid] || 0);
});

// ===== geser kiri/kanan di HP = pindah menu bawah (dengan animasi) =====
let geserPasang = false;
function pasangGeser() {
  if (geserPasang) return; geserPasang = true;
  let x0 = 0, y0 = 0, dx = 0, aktif = false, arah = null, t0 = 0;
  const pg = () => $('#page');
  const bisaGeser = el => !el.closest('input,textarea,select,.tw,table,.seg,.hbar,#drawer,#bnav,[data-noswipe]');
  addEventListener('touchstart', e => {
    if (innerWidth > 820 || e.touches.length !== 1 || isDrawerOpen() || $('#keluarDlg') || !$('#page') || !bisaGeser(e.target)) { aktif = false; return; }
    const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; arah = null; aktif = true; t0 = Date.now();
    if (x0 < 18 || x0 > innerWidth - 18) aktif = false;     // tepi layar dipakai gerakan sistem
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!aktif) return; const t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0;
    if (!arah) { if (Math.abs(ddx) < 10 && Math.abs(ddy) < 10) return; arah = Math.abs(ddx) > Math.abs(ddy) * 1.3 ? 'h' : 'v'; if (arah === 'h') pg().classList.add('drag'); }
    if (arah !== 'h') return;
    dx = ddx; const p = pg(), idx = urutNav(), ujung = (dx > 0 && idx === 0 && false) || (dx < 0 && idx === BNAV.length - 1);
    p.style.transform = `translateX(${dx * (ujung ? .15 : .45)}px)`; p.style.opacity = String(1 - Math.min(.35, Math.abs(dx) / innerWidth * .6));
  }, { passive: true });
  addEventListener('touchend', () => {
    if (!aktif || arah !== 'h') { aktif = false; return; } aktif = false;
    const p = pg(), cepat = Math.abs(dx) > 40 && Date.now() - t0 < 250, idx = urutNav();
    const balik = () => { p.classList.remove('drag'); p.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1),opacity .25s'; p.style.transform = ''; p.style.opacity = ''; setTimeout(() => p.style.transition = '', 260); };
    if (!(Math.abs(dx) > innerWidth * .22 || cepat)) return balik();
    if (dx > 0 && idx === 0) { balik(); return tanyaKeluar(); }
    const tuju = BNAV[idx + (dx < 0 ? 1 : -1)]; if (!tuju) return balik();
    p.classList.remove('drag'); p.style.transition = 'transform .18s ease-in,opacity .18s'; p.style.transform = `translateX(${dx < 0 ? -40 : 40}%)`; p.style.opacity = '0';
    setTimeout(() => {
      p.style.transition = ''; p.style.transform = ''; p.style.opacity = '';
      p.dataset.dari = dx < 0 ? 'kanan' : 'kiri'; go(tuju);
    }, 170);
  });
}
const urutNav = () => { const i = BNAV.indexOf(view); return i < 0 ? BNAV.length - 1 : i; };
function tanyaKeluar() {
  if ($('#keluarDlg')) return;
  const d = document.createElement('div'); d.id = 'keluarDlg';
  d.innerHTML = `<div class="kd-box"><div class="kd-ic">${logo()}</div><b>Keluar dari aplikasi?</b><div class="mut sm">Data tetap tersimpan.</div>
    <div class="kd-bt"><button class="btn" id="kdNo">Batal</button><button class="btn bad" id="kdYa">Keluar</button></div></div>`;
  document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
  const tutup = () => { d.classList.remove('on'); setTimeout(() => d.remove(), 250); };
  d.onclick = e => { if (e.target === d) tutup(); };
  $('#kdNo', d).onclick = tutup;
  $('#kdYa', d).onclick = () => {
    tutup(); keluarApp = true;
    const n = history.length; if (n > 1) history.go(-(n - 1)); else history.back();
    setTimeout(() => { try { window.close(); } catch { } }, 600);
  };
}
let keluarApp = false;

// ===== layar masuk =====
function loginScreen(msg = '') {
  $('#root').innerHTML = `<div id="login"><div class="card"><div class="brand" style="padding-bottom:10px"><div class="lg">${logo()}</div><div><b>Kios Pupuk</b><span>Penjualan & gudang pupuk</span></div></div>
    <div class="tabs"><span class="chip on" data-m="in">Masuk</span><span class="chip" data-m="up">Daftar</span><span class="chip" data-m="link">Link email</span></div>
    <form id="lf"><div class="fld"><label>Email</label><input class="in" type="email" id="lEm" required autocomplete="email"></div>
    <div class="fld" id="fPw"><label>Kata sandi</label><input class="in" type="password" id="lPw" autocomplete="current-password" minlength="6"></div>
    <div class="fld hide" id="fNm"><label>Nama</label><input class="in" id="lNm"></div>
    <button class="btn pri" style="width:100%;justify-content:center;margin-top:8px" id="lGo">Masuk</button></form>
    <p class="sm mut c" style="margin:10px 0 0"><a href="#" id="lLupa">Lupa kata sandi?</a></p>
    <p class="sm ${msg.startsWith('!') ? 'bad' : 'ok'} c" id="lMsg">${esc(msg.replace(/^!/, ''))}</p></div></div>`;
  let mode = 'in';
  const upd = () => {
    $$('[data-m]').forEach(c => c.classList.toggle('on', c.dataset.m === mode));
    $('#fPw').classList.toggle('hide', mode === 'link'); $('#fNm').classList.toggle('hide', mode !== 'up');
    $('#lGo').textContent = { in: 'Masuk', up: 'Daftar', link: 'Kirim link masuk' }[mode];
  };
  $$('[data-m]').forEach(c => c.onclick = () => { mode = c.dataset.m; upd(); });
  const say = (t, bad) => { $('#lMsg').className = 'sm c ' + (bad ? 'bad' : 'ok'); $('#lMsg').textContent = t; };
  const back = location.origin + location.pathname;
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const em = $('#lEm').value.trim(), pw = $('#lPw').value; $('#lGo').disabled = true;
    let r;
    if (mode === 'in') r = await sb.auth.signInWithPassword({ email: em, password: pw });
    else if (mode === 'up') r = await sb.auth.signUp({ email: em, password: pw, options: { data: { nama: $('#lNm').value.trim() }, emailRedirectTo: back } });
    else r = await sb.auth.signInWithOtp({ email: em, options: { emailRedirectTo: back } });
    $('#lGo').disabled = false;
    if (r.error) return say(r.error.message, true);
    if (mode === 'link') return say('Link masuk dikirim ke email. Buka link tersebut.');
    if (mode === 'up' && !r.data.session) return say('Pendaftaran berhasil. Cek email untuk konfirmasi, lalu tunggu persetujuan admin.');
    boot();
  };
  $('#lLupa').onclick = async e => {
    e.preventDefault(); const em = $('#lEm').value.trim(); if (!em) return say('Isi email dulu', true);
    const r = await sb.auth.resetPasswordForEmail(em, { redirectTo: back }); say(r.error ? r.error.message : 'Link atur ulang kata sandi dikirim ke email', !!r.error);
  };
}
function pendingScreen() {
  const st = S.prof?.status;
  $('#root').innerHTML = `<div id="login"><div class="card c"><h2>${st === 'rejected' ? 'Akses ditolak' : 'Menunggu persetujuan'}</h2>
    <p class="mut">${st === 'rejected' ? 'Admin menolak akun ini.' : 'Akun <b>' + esc(S.user.email) + '</b> sudah terdaftar. Minta admin menyetujui akun Anda, lalu muat ulang.'}</p>
    <button class="btn" id="lRe">Muat ulang</button> <button class="btn" id="lOut">Keluar</button></div></div>`;
  $('#lRe').onclick = () => boot(); $('#lOut').onclick = async () => { await sb.auth.signOut(); boot(); };
}

// ===== pasang aplikasi (PWA) =====
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => { deferred = null; $('#bInst')?.classList.add('hide'); toast('Aplikasi terpasang'); });
async function pasang() {
  if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  openDrawer(`<p>${ios ? 'Di iPhone/iPad: buka lewat <b>Safari</b>, ketuk tombol <b>Bagikan</b>, lalu pilih <b>Tambah ke Layar Utama</b>.' : 'Di Chrome: ketuk menu <b>⋮</b> di pojok kanan atas, lalu pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.'}</p>
    <p class="mut sm">Setelah terpasang, aplikasi terbuka layar penuh seperti aplikasi biasa.</p>`, { title: 'Pasang aplikasi' });
}

// ===== kerangka =====
function shell() {
  $('#root').innerHTML = `<div id="app"><aside id="side"><div class="brand"><div class="lg">${logo()}</div><div><b>${esc(namaKios(S.kios))}</b><span>${esc(S.prof.nama || S.prof.email)} · ${esc(S.prof.role)}${isAdmin() ? '' : ' · lihat saja'}</span></div></div>
    ${MENU.map(m => `<button class="nav" data-v="${m[0]}">${m[2]}<span>${m[1]}</span></button>`).join('')}<div class="sp"></div>
    <button class="nav" id="nHit">${I.calc}<span>Hitung cepat</span></button><button class="nav" id="nOut">${I.out}<span>Keluar</span></button></aside>
    <main><div class="top"><div class="search"><span>${I.search}</span><input id="gq" placeholder="Cari nama, NIK, atau no. pesanan…" autocomplete="off"><div class="sres hide" id="gres"></div></div>
      ${bisaPindahKios() ? `<select class="in sm-in yrsel kisel" id="ksel" title="Kios">${S.kiosList.map(k => `<option value="${k.id}" ${k.id === S.kios ? 'selected' : ''}>${esc(k.nama.split(' (')[0].replace(/^Kios /, ''))}</option>`).join('')}</select>` : ''}
      <select class="in sm-in yrsel" id="yr" title="Tahun data"></select>
      <button class="btn ic ${standalone() ? 'hide' : ''}" id="bInst" title="Pasang aplikasi">${I.install}</button>
      <button class="btn ic" id="bHit" title="Hitung cepat">${I.calc}</button></div><div id="page"></div></main></div>
    <nav id="bnav">${BNAV.map(k => `<button class="nav" data-v="${k}">${{ beranda: I.home, petani: I.users, penjualan: I.cart, gudang: I.box, lainnya: I.more }[k]}<span>${{ beranda: 'Beranda', petani: 'Petani', penjualan: 'Jual', gudang: 'Gudang', lainnya: 'Lainnya' }[k]}</span></button>`).join('')}</nav>`;
  pasangGeser();
  $$('[data-v]').forEach(b => b.onclick = () => go(b.dataset.v));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bfed],[data-bfdel],[data-copynik]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    if (b.dataset.copynik) { const v = b.dataset.copynik; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('NIK disalin: ' + v), () => { prompt('Salin NIK:', v); }); return; }
    if (b.dataset.bfdel) return hapusBf(b.dataset.bfdel);
    const r = S.bf.find(x => x.id_blmfoto === b.dataset.bfed); if (r) openBelumInput(null, r);
  }, true);
  $('#nHit').onclick = $('#bHit').onclick = openHitung; $('#bInst').onclick = pasang;
  $('#nOut').onclick = async () => { await sb.auth.signOut(); boot(); };
  const gq = $('#gq'), res = $('#gres');
  gq.oninput = debounce(() => {
    const q = gq.value.trim().toLowerCase(); if (q.length < 2) return res.classList.add('hide');
    const byNik = {}; S.petani.filter(p => (p.nama || '').toLowerCase().includes(q) || (p.nik || '').includes(q)).forEach(p => (byNik[p.nik || 'id' + p.id_data] ||= []).push(p));
    const pet = Object.entries(byNik).slice(0, 20), ps = S.pen.filter(s => s.no_pesanan.toLowerCase().includes(q)).slice(0, 8);
    res.innerHTML = ps.map(s => `<div class="it" data-no="${esc(s.no_pesanan)}"><b>${esc(s.no_pesanan)}</b> <span class="mut sm">${esc(s.nama_petani)} · ${tgl(s.tanggal_waktu)} · ${rp(s.total_harga)}</span></div>`).join('')
      + pet.map(([k, r]) => `<div class="it" data-nik="${esc(k)}"><b>${esc(r[0].nama)}</b> <span class="mut sm">${r.map(x => esc(x.komoditas) + ' ' + esc(x.poktan)).join(' · ')}</span><div class="sm mut">NIK ${esc(r[0].nik)}</div></div>`).join('') || '<div class="it mut">Tidak ditemukan</div>';
    res.classList.remove('hide');
    $$('.it[data-nik]', res).forEach(e => e.onclick = () => { res.classList.add('hide'); gq.value = ''; hooks.openNik(e.dataset.nik); });
    $$('.it[data-no]', res).forEach(e => e.onclick = () => { res.classList.add('hide'); gq.value = ''; openSale(e.dataset.no); });
  });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) res.classList.add('hide'); });
  const ks = $('#ksel'); if (ks) ks.onchange = async e => { S.kios = e.target.value; lsSet('kios', S.kios); F.open.clear(); F.q = ''; F.poktan = ''; await boot(true); $('#side .brand b').textContent = namaKios(S.kios); $('#side .brand span').textContent = `${S.prof.nama || S.prof.email} · ${S.prof.role}${isAdmin() ? '' : ' · lihat saja'}`; };
  $('#yr').onchange = async e => {
    const v = e.target.value; if (v === 'new') { yrFill(); return openTahunBaru(); }
    S.tahun = Number(v); lsSet('tahun', v); F.open.clear(); await boot(true);
  };
  hooks.refresh = () => render(true); hooks.fOpen = F.open;
  hooks.openNik = nik => {
    const nk = S.byNik[nik]?.[0]?.nik;
    F.q = nk || ''; F.poktan = ''; F.kom = ''; F.st = '';               // langsung saring ke petani ini (cepat, tidak merender ratusan baris)
    for (const o of [...F.open]) if (S.byNik[o]) F.open.delete(o);       // hanya 1 petani terbuka
    F.open.add(nik); F.focus = nik; F.lim = 60;
    if (!nk) { const keys = Object.entries(S.byNik).sort((a, b) => a[1][0].nama.localeCompare(b[1][0].nama)).map(x => x[0]); F.lim = Math.max(60, keys.indexOf(nik) + 30); }
    if (view === 'petani') render(); else go('petani', { force: true });
  };
}
function yrFill() {
  const e = $('#yr'); if (!e) return;
  e.innerHTML = S.tahunList.map(t => `<option value="${t}" ${t === S.tahun ? 'selected' : ''}>${t}</option>`).join('') + (isAdmin() ? '<option value="new">+ Tahun baru…</option>' : '');
}
function render(keepScroll) {
  document.body.classList.toggle('ro', !isAdmin());
  const y = window.scrollY; yrFill();
  $$('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view || (b.closest('#bnav') && b.dataset.v === 'lainnya' && !BNAV.includes(view))));
  const P = { beranda, petani, penjualan, belum, gudang, ambil, luar, poktan, keuangan, pengaturan, lainnya }[view] || beranda;
  const pg = $('#page'), baru = pg.dataset.v !== view; pg.dataset.v = view;
  P(pg);
  if (baru) { pg.classList.remove('anim', 'dari-kanan', 'dari-kiri'); void pg.offsetWidth; pg.classList.add('anim'); if (pg.dataset.dari) { pg.classList.add('dari-' + pg.dataset.dari); delete pg.dataset.dari; } countUp(pg); }   // animasi masuk hanya saat pindah halaman
  if (keepScroll) restoreScroll(y);
}

// angka bergerak naik dari 0 (hanya saat halaman dibuka / periode diganti)
const geraklah = !matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(root) {
  if (!geraklah) return;
  const L = $$('[data-cnt]', root).filter(e => Math.abs(+e.dataset.cnt) > 0).slice(0, 40); if (!L.length) return;
  const fm = e => e.dataset.f === 'rp' ? rp : n, t0 = performance.now(), D = 900, asli = L.map(x => x.textContent);
  const step = t => {
    const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3);
    L.forEach((x, i) => x.textContent = p >= 1 ? asli[i] : fm(x)(Math.round(+x.dataset.cnt * e)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ===== kartu =====
const kpi = (l, v, ic, sub = '', go = '') => `<div class="card kpi ${go ? 'click' : ''}" ${go ? `data-go="${go}"` : ''}><div class="l"><span class="ic">${ic}</span>${l}</div><div class="v">${v}</div><div class="mut sm">${sub}</div></div>`;
const kpiLines = (l, ic, o, sub, go) => `<div class="card kpi click" data-go="${go}"><div class="l"><span class="ic">${ic}</span>${l}</div><div class="kls">${KODE.map(k => `<div class="kl c-${k}"><i class="dot"></i>${NAMA[k]} <b>${n(o[k])}</b> kg <span class="mut">(${n(sak(o[k], berat(k)))} sak)</span></div>`).join('')}</div><div class="mut sm">${sub}</div></div>`;

// ===== beranda =====
const ks = (v, k) => `<b data-cnt="${v}">${n(v)}</b> kg <span class="mut">(${n(sak(v, berat(k)))} sak)</span>`;
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function beranda(el) {
  const h = ringkasHariIni(), b = totalBelum(), st = stokProduk(), batas = Number(S.set.batas_stok_menipis) || 2000, pk = perPoktan(), hr = penjualan14Hari();
  const AK = KODE.filter(k => S.petani.some(p => p.q[k] > 0 || p.in[k] > 0) || st.some(x => x.k === k && (x.masuk || x.fisik)));
  const today = tglWIB(new Date()), now = new Date();
  // periode ringkasan: hari ini / minggu ini (mulai Senin) / bulan ini
  const per = F.per || 'h', dw = (new Date(Date.now() + 7 * 36e5).getUTCDay() + 6) % 7;
  const mulai = per === 'm' ? tglWIB(new Date(Date.now() - dw * 864e5)) : per === 'b' ? today.slice(0, 8) + '01' : today;
  const dlm = tw => { const d = tglWIB(tw); return d >= mulai && d <= today; };
  const PER = { h: 'Hari ini', m: 'Minggu ini', b: 'Bulan ini' };
  if (per !== 'h') { h.list = S.pen.filter(p => dlm(p.tanggal_waktu)); h.n = h.list.length; h.omzet = h.list.reduce((a, b) => a + Number(b.total_harga), 0); }
  const ambilHr = z(), biHr = z(), inHr = z();
  S.kgK.filter(x => dlm(x.tanggal_waktu)).forEach(x => KODE.forEach(k => ambilHr[k] += +x[k] || 0));
  S.bfK.filter(x => dlm(x.tanggal_waktu)).forEach(x => KODE.forEach(k => biHr[k] += +x[k] || 0));
  h.list.forEach(s => KODE.forEach(k => inHr[k] += s.in[k]));
  // pengambilan terbaru (per orang per hari)
  const ev = dataAmbil().flatMap(o => Object.values(o.hari).map(hh => ({ o, hh }))).sort((a, b) => b.hh.last.localeCompare(a.hh.last)).slice(0, 8);
  const tot = { q: z(), in: z(), rc: z(), ak: z() };
  S.petani.forEach(p => KODE.forEach(k => { tot.q[k] += p.q[k]; tot.in[k] += p.in[k]; tot.rc[k] += p.rc[k]; tot.ak[k] += p.ak[k]; }));
  const maxO = Math.max(1, ...hr.map(x => x.omzet));
  const lines = (o, empty = '-') => { const L = AK.filter(k => o[k]); return L.length ? L.map(k => `<div class="kl c-${k}"><i class="dot"></i>${NAMA[k]} ${ks(o[k], k)}</div>`).join('') : `<div class="mut sm">${empty}</div>`; };
  // daftar petani per NIK (gabung komoditas)
  const perNik = f => { const m = {}; S.petani.forEach(p => { const v = f(p); if (!sum(v)) return; const key = p.nik || 'id' + p.id_data; const o = m[key] ||= { key, nama: p.nama, pok: new Set(), v: z() }; o.pok.add(p.poktan); KODE.forEach(k => o.v[k] += v[k]); }); return Object.values(m).sort((a, b) => sum(b.v) - sum(a.v)); };
  const tanpaOrg = o => ({ ...o, organik: 0 });
  const baL = perNik(p => tanpaOrg(p.ba)), biL = perNik(p => tanpaOrg(p.bi));
  const pList = (L, go) => L.slice(0, 6).map(o => `<div class="bl" data-nik="${esc(o.key)}"><span class="grow t"><b>${esc(o.nama)}</b> <span class="mut sm">${esc([...o.pok].join(', '))}</span></span><span class="sm r">${AK.filter(k => o.v[k]).map(k => `<span class="c-${k}"><i class="dot"></i>${n(sak(o.v[k], berat(k)))}</span>`).join(' ')} <span class="mut">sak</span></span></div>`).join('') + (L.length > 6 ? `<div class="r"><button class="btn sm" data-go="${go}">Semua ${L.length} petani ›</button></div>` : '');
  const sel = st.filter(x => AK.includes(x.k));
  // ringkasan per periode tanam (RDKK 2027): alokasi, terinput, sisa, petani belum tebus, titipan
  const ptNow = ptDari(), adaPt = S.petani.some(p => p.pt);
  const ptSum = adaPt ? [1, 2, 3].map(pt => {
    const o = { pt, q: z(), in: z(), ba: z(), nAl: new Set(), nBlm: new Set() };
    for (const p of S.petani) { if (!p.pt) continue; let al = 0, inn = 0; for (const k of KODE) { const a = p.pt[k][pt - 1] || 0, i = p.inPt[k][pt - 1] || 0; o.q[k] += a; o.in[k] += i; o.ba[k] += p.baPt[k][pt - 1] || 0; if (k !== 'organik') { al += a; inn += i; } } const key = p.nik || p.id_data; if (al > 0) { o.nAl.add(key); if (!inn) o.nBlm.add(key); } }
    return o;
  }) : [];
  const ptCard = adaPt ? `<div class="card"><div class="sec" style="margin-top:0"><h3>Periode tanam</h3><span class="mut sm">input / alokasi (sak) · berjalan: PT ${ptNow}</span></div>
    <div class="grid g3 ptg">${ptSum.map(o => `<div class="mini pt-m ${o.pt === ptNow ? 'now' : ''}" data-ptgo="${o.pt}"><div class="sec" style="margin:0"><b>PT ${o.pt}</b><span class="mut sm">${PT_BULAN[o.pt]}</span></div>
      ${AK.filter(k => o.q[k] || o.in[k]).map(k => `<div class="kl c-${k}"><i class="dot"></i>${NAMA[k]} <b>${n(Math.round(o.in[k] / berat(k)))}</b><span class="mut">/${n(Math.round(o.q[k] / berat(k)))}</span> <span class="mut sm">sisa ${n(Math.round((o.q[k] - o.in[k]) / berat(k)))}</span></div><div class="pg s"><i style="width:${pct(o.in[k], o.q[k])}%"></i></div>`).join('') || '<div class="mut sm">tidak ada alokasi</div>'}
      <div class="sm" style="margin-top:6px">${n(o.nAl.size)} petani · <b class="${o.nBlm.size ? 'warn' : 'ok'}">${n(o.nBlm.size)}</b> belum tebus${sum(tanpaOrg(o.ba)) ? ` · titipan ${AK.filter(k => k !== 'organik' && o.ba[k]).map(k => NAMA[k] + ' ' + n(sak(o.ba[k], berat(k)))).join(', ')} sak` : ''}</div></div>`).join('')}</div></div>` : '';
  el.innerHTML = `
  <div class="hello"><div><b>${HARI[now.getDay()]}, ${tgl(now)}</b><div class="mut sm">Data tahun ${S.tahun} · ${n(Object.keys(S.byNik).length)} petani · ${n(S.pen.length)} transaksi · <span title="Versi aplikasi">v${VERSI}</span></div></div></div>
  <div class="dash">

  <div class="card"><div class="sec" style="margin-top:0"><div class="seg">${Object.entries(PER).map(([k, l]) => `<button class="${per === k ? 'on' : ''}" data-per="${k}">${l}</button>`).join('')}</div><button class="btn sm" data-go="penjualan">Penjualan ›</button></div>
    <div class="grid g3">
      <div class="mini"><div class="mut sm">Penjualan</div><div class="big" data-cnt="${h.omzet}" data-f="rp">${rp(h.omzet)}</div><div class="sm">${h.n} transaksi</div></div>
      <div class="mini"><div class="mut sm">Diinput (aplikasi resmi)</div>${lines(inHr, 'belum ada')}</div>
      <div class="mini"><div class="mut sm">Diambil dari gudang</div>${lines(Object.fromEntries(KODE.map(k => [k, ambilHr[k] + biHr[k]])), 'belum ada')}${sum(biHr) ? `<div class="sm bad">termasuk belum input: ${AK.filter(k => biHr[k]).map(k => NAMA[k] + ' ' + n(biHr[k]) + ' kg').join(', ')}</div>` : ''}</div>
    </div>
    ${h.list.length ? `<div class="list" style="margin-top:6px">${h.list.slice(0, 6).map(saleRow).join('')}</div>${h.list.length > 6 ? `<div class="mut sm c" style="padding-top:6px">+${h.list.length - 6} transaksi lain di halaman Penjualan</div>` : ''}` : ''}</div>

    <div class="card"><div class="sec" style="margin-top:0"><h3><span class="warn">●</span> Belum ambil <span class="mut sm">titipan petani di gudang</span></h3><button class="btn sm" data-go="belum:ba">${S.pen.filter(s => sum(tanpaOrg(s.ba)) > 0).length} nota ›</button></div>
      <div class="kls">${lines(tanpaOrg(b.ba), 'tidak ada')}</div>${baL.length ? `<div class="bls">${pList(baL, 'belum:ba')}</div>` : ''}</div>
    <div class="card"><div class="sec" style="margin-top:0"><h3><span class="bad">●</span> Belum input <span class="mut sm">sudah diambil, belum diinput</span></h3><button class="btn sm" data-go="belum:bi">${biL.length} petani ›</button></div>
      <div class="kls">${lines(tanpaOrg(b.bi), 'tidak ada')}</div>${biL.length ? `<div class="bls">${pList(biL, 'belum:bi')}</div>` : ''}</div>

  ${ptCard}
  <div class="card"><div class="sec" style="margin-top:0"><h3>Stok</h3><button class="btn sm" data-go="gudang">Gudang ›</button></div>
    <div class="tw"><table class="dn bt"><tr><th>Pupuk</th><th class="num">Gudang</th><th class="num">i-pubers</th><th class="num">Selisih</th><th class="num">Lebih/kurang</th></tr>
    ${sel.map(x => `<tr class="c-${x.k}"><td><i class="dot"></i>${NAMA[x.k]}${x.fisik < batas && x.masuk > 0 ? ' <span class="tag bad">menipis</span>' : ''}</td><td class="num">${n(x.fisik)}<div class="mut">${n(sak(x.fisik, berat(x.k)))} sak</div></td><td class="num">${n(x.sistem)}<div class="mut">${n(sak(x.sistem, berat(x.k)))} sak</div></td><td class="num ${x.selisih < 0 ? 'bad' : ''}">${n(x.selisih)}<div class="mut">${n(sak(x.selisih, berat(x.k)))} sak</div></td><td class="num b ${x.lebih < 0 ? 'bad' : 'ok'}">${n(x.lebih)}<div class="mut">${n(sak(x.lebih, berat(x.k)))} sak</div></td></tr>`).join('')}</table></div>
    <div class="mut sm">kg; selisih = gudang − i-pubers; lebih/kurang = selisih − belum ambil</div></div>

  <div class="card"><div class="sec" style="margin-top:0"><h3>Penyaluran kuota ${S.tahun}</h3><button class="btn sm" data-go="poktan">Poktan ›</button></div>
    ${AK.filter(k => tot.q[k] || tot.in[k]).map(k => `<div class="prow c-${k}"><div class="h"><span><i class="dot"></i><b>${NAMA[k]}</b></span><span><b data-cnt="${tot.in[k]}">${n(tot.in[k])}</b> / ${n(tot.q[k])} kg <span class="mut">(${pct(tot.in[k], tot.q[k]).toFixed(1)}%)</span></span></div><div class="pg"><i style="width:${pct(tot.in[k], tot.q[k])}%"></i></div>
      <div class="sm mut pr3"><span>sisa kuota <b>${n(tot.q[k] - tot.in[k])}</b></span><span>rencana <b>${n(tot.rc[k])}</b></span><span>diambil <b>${n(tot.ak[k])}</b></span><span>milik kios <b>${n(tot.in[k] - tot.rc[k])}</b></span></div></div>`).join('')}</div>

  <div class="card"><div class="sec" style="margin-top:0"><h3>Per poktan</h3><span class="mut sm">input / kuota (sak)</span></div>
    <div class="tw"><table class="dn bt"><tr><th>Poktan</th>${AK.filter(k => tot.q[k]).map(k => `<th class="num c-${k}"><i class="dot"></i>${NAMA[k].replace('Pupuk ', '')}</th>`).join('')}<th class="num">%</th></tr>
    ${pk.map(o => `<tr data-pok="${esc(o.nama)}" class="click"><td><b>${esc(o.nama)}</b><div class="mut">${o.niks.size} petani</div></td>${AK.filter(k => tot.q[k]).map(k => `<td class="num">${n(Math.round(o.in[k] / berat(k)))}<span class="mut">/${n(Math.round(o.q[k] / berat(k)))}</span></td>`).join('')}<td class="num b">${pct(sum(o.in), sum(o.q)).toFixed(0)}%</td></tr>`).join('')}</table></div></div>

    <div class="card"><div class="sec" style="margin-top:0"><h3>Penjualan 14 hari</h3><span class="mut sm">total ${rp(hr.reduce((a, b) => a + b.omzet, 0))}</span></div>
      <div class="hbar" style="margin-bottom:16px">${hr.map((x, i) => `<div style="--i:${i};height:${Math.max(2, x.omzet / maxO * 100)}%" title="${x.k}: ${rp(x.omzet)}"><span>${x.label}</span></div>`).join('')}</div></div>
    <div class="card"><div class="sec" style="margin-top:0"><h3>Transaksi terbaru</h3><button class="btn sm" data-go="penjualan">Semua ›</button></div><div class="list">
      ${S.pen.slice(0, 6).map(saleRow).join('')}</div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h3>Pengambilan terbaru</h3><button class="btn sm" data-go="ambil">Riwayat ›</button></div>
    <div class="evl">${ev.map(({ o, hh }) => `<div class="ev" data-evk="${esc(o.key)}"><div class="grow t"><b>${esc(o.nama)}</b> <span class="mut sm">${esc(o.ket)}</span>
      <div class="sm evp">${KODE.filter(k => hh.v[k] > 0).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} <b>${n(sak(hh.v[k], berat(k)))}</b></span>`).join(' ')} <span class="mut">sak</span>${hh.tag.size ? ` <span class="tag ${hh.tag.has('bi') ? 'bad' : 'kng'}">belum input</span>` : ''}</div></div>
      <div class="r sm"><b>${tglWIB(hh.last) === today ? 'Hari ini' : tgl(hh.last)}</b><div class="mut">${jam(hh.last)}${Object.keys(hh.jam).length > 1 ? ` · ${Object.keys(hh.jam).length}×` : ''}</div></div></div>`).join('') || '<span class="mut">Belum ada pengambilan</span>'}</div></div>
  </div>`;
  wireCommon(el);
  $$('[data-nik]', el).forEach(c => c.onclick = () => hooks.openNik(c.dataset.nik));
  $$('[data-pok]', el).forEach(c => c.onclick = () => { F.q = ''; F.kom = ''; F.st = ''; F.poktan = c.dataset.pok; F.lim = 60; go('petani', { force: true }); });
  $$('[data-ptgo]', el).forEach(c => c.onclick = () => { F.q = ''; F.kom = ''; F.poktan = ''; F.pt = c.dataset.ptgo; F.st = 'belum'; F.lim = 60; go('petani', { force: true }); });
  $$('[data-per]', el).forEach(c => c.onclick = () => { F.per = c.dataset.per; beranda(el); const k = $('.dash>.card', el); k.classList.add('flash'); countUp(k); });
  $$('[data-evk]', el).forEach(c => c.onclick = () => { const o = ev.find(x => x.o.key === c.dataset.evk)?.o; if (!o) return; F.aq = o.nama; F.aj = ''; abOpen.add(o.key); go('ambil'); });
}
const saleRow = x => `<div class="li" data-no="${esc(x.no_pesanan)}"><div class="av">${esc(ini(x.nama_petani))}</div><div class="grow"><div class="t b">${esc(x.nama_petani)} <span class="mut sm">· ${esc(x.komoditas)}${x.periode ? ' · PT ' + x.periode : ''}${x.metode && x.metode !== 'Langsung' ? ' · ' + esc(x.metode) : ''}</span></div><div class="mut sm t">${esc(x.no_pesanan)} · ${tglJam(x.tanggal_waktu)}</div></div>
  ${(() => { const p = S.pid[x.id_data]; return p ? `<button class="btn xs pn" data-pnik="${esc(p.nik || 'id' + p.id_data)}" title="Buka data petani">${I.users}</button>` : ''; })()}
  <div class="r"><div class="b">${rp(x.total_harga)}</div>${sum(x.ba) > 0 ? '<span class="tag warn">belum ambil</span>' : '<span class="tag ok">selesai</span>'}</div></div>`;
function wireCommon(el) {
  $$('[data-go]', el).forEach(c => c.onclick = () => { const [v, s] = c.dataset.go.split(':'); if (s) F.bs = s; go(v, { force: true }); });
  $$('.li[data-no]', el).forEach(c => c.onclick = () => openSale(c.dataset.no));
  $$('[data-pnik]', el).forEach(b => b.onclick = e => { e.stopPropagation(); hooks.openNik(b.dataset.pnik); });
}

// ===== petani (1 NIK = 1 baris; klik > poktan > komoditas > pupuk, semuanya terbuka ke bawah) =====
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const ttl = p => { const d = p.tanggal_lahir ? String(p.tanggal_lahir).slice(0, 10).split('-') : null; const t = d ? `${+d[2]} ${BLN[+d[1] - 1]} ${d[0]}` : ''; return [p.tempat_lahir && (p.tempat_lahir + (t ? ', ' : '')) + t || t].filter(Boolean).join('') };
const ha = v => v === null || v === '' || v === undefined || !(+v) ? '' : ` (${String(Math.round(+v * 100) / 100).replace('.', ',')} Ha)`;
const byPok = recs => { const m = new Map(); recs.forEach(r => { const k = r.poktan || '-'; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
const rpk = (jml, h) => `${n(jml)} kg x ${rp(h)}`;
function pupukRows(r) {
  return KODE.filter(k => r.q[k] > 0 || r.in[k] > 0).map(k => `<div class="pk c-${k}"><span class="pn"><i class="dot"></i>${NAMA[k]}</span>
    <span class="pbar"><span class="ph"><span><b>${n(r.in[k])}</b> / ${n(r.q[k])} kg</span><span>sisa <b>${n(r.sisa[k])}</b> kg</span></span>${barHtml1(r.in[k], r.q[k], k)}${ptRow(r, k)}</span></div>`).join('') || '<div class="mut">Tidak ada kuota</div>';
}
// rincian alokasi per periode tanam (RDKK 2027): terpakai / alokasi, periode berjalan ditebalkan
function ptRow(r, k) {
  if (!r.pt || !r.pt[k].some(v => v > 0)) return '';
  const now = ptDari();
  return `<span class="ptr">${[1, 2, 3].map(pt => { const a = r.pt[k][pt - 1], u = r.inPt[k][pt - 1]; return a || u ? `<span class="${pt === now ? 'now' : ''} ${u > a ? 'bad' : ''}">PT${pt} ${n(u)}/${n(a)}</span>` : ''; }).filter(Boolean).join('')}</span>`;
}
const barHtml1 = (v, t, k) => `<div class="pg s"><i class="${v > t && t > 0 ? 'o' : ''}" style="width:${pct(v, t)}%"></i></div>`;
const tblRows = (rows) => rows.map(d => `<div class="sdr2"><span class="nm">${esc(d.nama)}</span><span class="r">${rpk(d.q, d.h)}<b>${rp(d.sub)}</b></span></div>`).join('');
const sakTxt = (o, only) => KODE.filter(k => (only ? only(k) : o[k]) && Math.abs(o[k]) > 0).map(k => `${KET[k]} ${String(Math.round(o[k] / berat(k) * 10) / 10).replace('.', ',')}`).join(' ');
const KET = { urea: 'urea', phonska: 'poska', organik: 'organik', za: 'za' };
function ketOtomatis(r) {
  // jumlah yang sudah dibawa petani = sudah diambil + diambil sebelum input; dalam sak
  const tot = {}; KODE.forEach(k => tot[k] = (r.ak[k] || 0) + (r.biAll[k] || 0));
  const ambil = sakTxt(tot);
  const nb = KODE.filter(k => r.bi[k] > 0).map(k => `(${KET[k]} ${sakS(r.bi[k], k)} blm input)`);
  const na = KODE.filter(k => r.ba[k] > 0).map(k => `(${KET[k]} ${sakS(r.ba[k], k)} sudah input blm ambil)`);
  if (!ambil && !na.length) return '';
  const habis = KODE.every(k => r.sisa[k] <= 0 || !r.q[k]) && !sum(r.ba) && !sum(r.bi);
  return [ambil ? 'ambil ' + ambil : '', [...nb, ...na].join(', ')].filter(Boolean).join(' ') + (habis ? ' (habis)' : '');
}
const sakS = (kg, k) => String(Math.round(kg / berat(k) * 10) / 10).replace('.', ',');
const bfList = id => S.bfK.filter(x => x.id_data === id).sort((a, b) => String(a.tanggal_waktu).localeCompare(String(b.tanggal_waktu)));
const biBlock = r => { const L = bfList(r.id_data); if (!L.length) return '';
  return `<div class="nb bad"><b>Belum input</b> <span class="mut">(sudah diambil, belum diinput di aplikasi resmi)</span>${L.map(bfItem).join('')}</div>`; };
const bfItem = x => `<div class="pick"><span><b>${tglJam(x.tanggal_waktu)}</b> · ${KODE.filter(k => +x[k]).map(k => NAMA[k] + ' ' + n(x[k]) + ' kg').join(', ')}${x.keterangan ? ` <span class="mut">(${esc(x.keterangan)})</span>` : ''}</span><span class="rab"><button class="btn xs" data-bfed="${esc(x.id_blmfoto)}" title="Ubah">${I.edit}</button><button class="btn xs bad" data-bfdel="${esc(x.id_blmfoto)}" title="Hapus">${I.trash}</button></span></div>`;
const baBlock = (o, note) => { const ba = KODE.filter(k => o[k] > 0).map(k => `${NAMA[k]} ${n(o[k])} kg (${n(sak(o[k], berat(k)))} sak)`); return ba.length ? `<div class="nb warn"><b>Belum diambil</b>: ${esc(ba.join(', '))}${note ? `<div class="mut">${note}</div>` : ''}</div>` : ''; };
function saleDetail(no, r) {
  const s = S.sale[no]; if (!s) return '';
  const hj = id => Number(S.byId[id]?.harga_jual) || 0;
  const inp = S.det.filter(d => d.no_pesanan === no).map(d => ({ nama: S.byId[d.id_produk]?.nama || '', q: d.jumlah, h: d.harga_satuan, sub: d.subtotal }));
  const rcR = S.amb.filter(d => d.no_pesanan === no).map(d => ({ nama: (S.byId[d.id_produk]?.nama || '') + (d.nomor_urut === 'tutup' ? ' — jadi milik kios (tutup tahun)' : ''), q: d.jumlah, h: hj(d.id_produk), sub: d.jumlah * hj(d.id_produk) }));
  const rcTot = rcR.reduce((a, b) => a + b.sub, 0);
  const kios = KODE.map(k => [k, s.in[k] - s.rc[k]]).filter(([k, v]) => v !== 0).map(([k, v]) => `${KET[k]} ${n(v)} kg`);
  const o1 = F.open.has('t:' + no), o2 = F.open.has('u:' + no);
  const picks = s.picks.map(x => `<div class="pick"><span><b>${tglJam(x.tanggal_waktu)}</b> · ${KODE.filter(k => +x[k]).map(k => NAMA[k] + ' ' + n(x[k]) + ' kg').join(', ')}</span><button class="btn xs" data-cetak="${esc(no)}|ambil|${esc(x.id_kg)}" title="Cetak pengambilan">${I.print}</button></div>`).join('');
  const adaBa = sum(s.ba) > 0 && s.mine;
  const bbL = sum(s.bb || {}) > 0 ? `<div class="pick"><span><b>Dijual ke admin</b> · ${KODE.filter(k => s.bb[k] > 0).map(k => NAMA[k] + ' ' + n(s.bb[k]) + ' kg').join(', ')} <span class="mut">(tetap di gudang, milik admin)</span></span></div>` : '';
  const ambilBox = `<div class="lv lv5 ${o2 ? 'open' : ''}"><div class="tap tot" data-tog="u:${esc(no)}"><span class="chev">›</span><b>Total Harga</b><span class="sp"></span><b>${rp(rcTot)}</b></div>
      ${o2 ? `<div class="lvb"><div class="slh2"><b>Sudah diambil</b><span class="sp"></span>${adaBa ? `<button class="btn xs pri" data-ambil="${esc(no)}" title="Catat pengambilan">${I.plus}</button>` : ''}</div>${picks || (bbL ? '' : '<div class="mut">Belum ada pengambilan</div>')}${bbL}
        ${adaBa ? baBlock(s.ba, 'titipan petani di gudang (bukan milik kios)') : (bbL ? '<div class="ok">Tidak ada titipan: rencana sudah diambil / dijual ke admin.</div>' : '<div class="ok">Semua rencana sudah diambil.</div>')}</div>` : ''}</div>`;
  const ku = isKoperasi() && s.mine ? uangNota(s.in, s.rc, s.bayar_petani, hargaNota(no)) : null;
  const kopL = ku ? `<div class="kopl"><span>Petani bayar <b>${rp(ku.petani)}</b></span><span>Setor kasir <b>${rp(ku.nilaiIn)}</b></span><span>${ku.talang < 0 ? 'Admin terima lebih' : 'Ditalangi admin'} <b>${rp(Math.abs(ku.talang))}</b></span></div>` : '';
  const info = [s.metode ? 'Metode: ' + s.metode : '', s.periode ? 'Periode tanam ' + s.periode : ''].filter(Boolean).join(' · ');
  return `<div class="lvb">${info ? `<div class="mut sm" style="margin-bottom:4px">${esc(info)}</div>` : ''}${tblRows(inp)}${kopL}
    <div class="lv lv4 ${o1 ? 'open' : ''}"><div class="tap tot" data-tog="t:${esc(no)}"><span class="chev">›</span><b>Total Harga</b><span class="sp"></span><b>${rp(s.total_harga)}</b></div>
    ${o1 ? `<div class="lvb"><div class="slh2"><b>Rencana</b>${kios.length ? ` <span class="mut">(${esc(kios.join(', '))})</span>` : ''}<span class="sp"></span>${rcR.length ? `<button class="btn xs" data-cetak="${esc(no)}|rencana" title="Cetak rencana">${I.print}</button>` : ''}</div>
      ${rcR.length ? tblRows(rcR) + ambilBox : `<div class="mut">Tidak ada rencana: semua milik kios.</div>`}</div>` : ''}</div></div>`;
}
const ptKol = (o, pt) => { const r = z(); if (o) for (const k of KODE) r[k] = o[k]?.[pt - 1] || 0; return r; };
const KET_RDKK = /^(RDKK |Diubah |Petani baru)/;
const RDKK_TAG = { baru: '<span class="tag ok">petani baru</span>', berubah: '<span class="tag warn">kuota berubah</span>', hapus: '<span class="tag bad">tidak di RDKK</span>' };
function komHtml(r) {
  const open = F.open.has('r:' + r.id_data);
  const sales = S.penAll.filter(s => s.id_data === r.id_data);
  const bi = sum(r.bi) > 0;
  let body = '';
  if (open) {
    const ket = ketOtomatis(r);
    body = `<div class="lvb">${pupukRows(r)}
      <div class="sub"><b>Riwayat</b>${sales.length ? '' : ' <span class="mut">belum ada penjualan</span>'}</div>
      ${sales.map((s, i) => { const o = F.open.has('s:' + s.no_pesanan); return `<div class="lv lv3 ${o ? 'open' : ''}"><div class="tap" data-tog="s:${esc(s.no_pesanan)}"><span class="chev">›</span><span class="mut">${sales.length - i}.</span><span class="nop"><b>${esc(s.no_pesanan)}</b><span class="mut">${tglJam(s.tanggal_waktu)} · <b class="ink">${rp(s.total_harga)}</b>${s.periode ? ` · PT ${s.periode}` : ''}</span></span><span class="sp"></span>${!s.mine ? `<span class="tag kng">di ${esc(namaKios(s.kios_id).split(' (')[0])}</span>` : sum(s.ba) > 0 ? '<span class="tag warn">blm ambil</span>' : ''}${s.mine ? `<button class="btn xs" data-esale="${esc(s.no_pesanan)}" title="Ubah input / rencana / pengambilan">${I.edit}</button><button class="btn xs bad" data-sdel="${esc(s.no_pesanan)}" title="Hapus penjualan">${I.trash}</button>` : ''}<button class="btn xs" data-cetak="${esc(s.no_pesanan)}|input" title="Cetak nota">${I.print}</button><button class="btn xs" data-share="${esc(s.no_pesanan)}" title="Bagikan nota (WhatsApp)">${I.share}</button></div>${o ? saleDetail(s.no_pesanan, r) : ''}</div>`; }).join('')}
      ${biBlock(r)}
      ${KET_RDKK.test(r.keterangan || '') ? `<div class="ket rdkk-${esc(r.rdkk || '')}"><b>${esc(r.keterangan)}</b></div>` : ''}
      ${ket || (r.keterangan && !KET_RDKK.test(r.keterangan)) ? `<div class="ket"><b>Keterangan:</b> ${esc(ket || r.keterangan)}</div>` : ''}
      ${r.pindah ? `<div class="nb"><b>Kelompok tani ini sekarang dilayani ${esc(namaKios(r.kiosNow))}.</b> <span class="mut">Di sini hanya untuk melihat riwayat dan melayani titipan yang belum diambil.</span></div>` : `<div class="rl"><button class="btn sm pri" data-jual="${r.id_data}">${I.plus} Jual</button><button class="btn sm" data-bi="${r.id_data}">${I.camera} Ambil sebelum input</button><button class="btn xs" data-edit="${r.id_data}" title="Ubah kuota / luas">${I.edit}</button></div>`}</div>`;
  }
  return `<div class="lv lv2 ${open ? 'open' : ''}"><div class="tap" data-tog="r:${r.id_data}"><span class="chev">›</span><b>${esc(r.komoditas || '-')}</b> <span class="kk">(${sakArr(Object.fromEntries(KODE.map(k => [k, (r.ak[k] || 0) + (r.biAll[k] || 0)])), isTebu(r)).join(',')})</span><span class="mut">${luas(r.luas_lahan)} Ha</span><span class="sp"></span>${RDKK_TAG[r.rdkk] || ''}${bi ? `<span class="tag ${KODE.some(k => k !== 'organik' && r.bi[k] > 0) ? 'bad' : 'kng'}">blm input</span>` : ''}${sum(r.ba) > 0 ? '<span class="tag warn">blm ambil</span>' : ''}</div>${body}</div>`;
}
const luas = v => String(Math.round((+v || 0) * 100) / 100).replace('.', ',');
const rnd1 = v => Math.round(v * 10) / 10;
const isTebu = r => /tebu/i.test(r?.komoditas || '');
const sakArr = (o, n4) => (n4 ? ['urea', 'phonska', 'organik', 'za'] : ['urea', 'phonska', 'organik']).map(k => rnd1((o[k] || 0) / berat(k)));
const parseDpt = t => (t || '').split(/[,;\s]+/).filter(x => x !== '').map(Number).filter(x => !isNaN(x));
function dptInfo(rs) {
  const dpt = parseDpt([...new Set(rs.map(r => r.dpt).filter(Boolean))][0]);
  if (!dpt.length) return null;
  // Tebu rakyat (atau DPT berisi 4 angka): urea, phonska, organik, ZA
  const n4 = rs.some(isTebu) || dpt.length > 3;
  // total dibawa = sudah diambil dari gudang + diambil sebelum input
  const sumN = rs.reduce((a, r) => { const t = sakArr(Object.fromEntries(KODE.map(k => [k, (r.ak[k] || 0) + (r.biAll[k] || 0)])), n4); return a.map((v, i) => v + t[i]); }, n4 ? [0, 0, 0, 0] : [0, 0, 0]).map(rnd1);
  const manual = parseDpt(rs.map(r => r.dpt_realisasi).find(Boolean));
  const real = manual.length ? manual : sumN;
  const up = rnd1((dpt[0] || 0) + (dpt[1] || 0) - (real[0] || 0) - (real[1] || 0)), og = rnd1((dpt[2] || 0) - (real[2] || 0));
  const sisa = [up, og]; if (n4) sisa.push(rnd1((dpt[3] || 0) - (real[3] || 0)));
  return `(${dpt.join(',')} → ${real.join(',')} = ${sisa.join(',')})`;
}
function groupHtml(key, recs) {
  const open = F.open.has(key), p0 = recs[0];
  const pok = [...byPok(recs)];
  const flags = (recs.some(r => sum(r.ba) > 0) ? '<span class="tag warn">belum ambil</span> ' : '') + (recs.some(r => sum(r.bi) > 0) ? `<span class="tag ${recs.some(r => KODE.some(k => k !== 'organik' && r.bi[k] > 0)) ? 'bad' : 'kng'}">belum input</span> ` : '') + (F._val ? F._val(recs) : '');
  const line2 = `${esc(p0.nik || '-')}${p0.nik ? `<button class="cpy" data-copynik="${esc(p0.nik)}" title="Salin NIK">${I.copy}</button>` : ''} – ${pok.map(([nm]) => esc(nm)).join(' – ')}`;
  const line3 = [ttl(p0), p0.alamat].filter(Boolean).map(esc).join(' – ');
  let body = '';
  if (open) {
    body = `<div class="gd">${pok.map(([nm, rs]) => {
      const di = dptInfo(rs);
      return `<div class="pr open"><div class="prh"><b>${esc(nm)}</b>${di ? ` <span class="mut">${esc(di)}</span>` : ''}<span class="mut sm">${rs.length} komoditas</span><button class="btn xs" data-dpt="${esc(key)}|${esc(nm)}" title="Ubah DPT">${I.edit}</button></div><div class="pb">${rs.map(komHtml).join('')}</div></div>`;
    }).join('')}</div>`;
  }
  const pindah = recs.every(r => r.pindah);
  return `<div class="gr ${open ? 'open' : ''}" data-key="${esc(key)}"><div class="gh" data-tog="${esc(key)}"><div class="grow"><div class="t"><b>${esc(p0.nama)}</b> ${pindah ? `<span class="tag kng">pindah ke ${esc(namaKios(p0.kiosNow).split(' (')[0])}</span> ` : ''}${flags}</div><div class="t sub1">${line2}</div>${line3 ? `<div class="t sub1">${line3}</div>` : ''}</div>
    ${pindah ? '' : `<button class="btn ic xs" data-addrec="${esc(key)}" title="Tambah poktan / komoditas">${I.plus}</button><button class="btn ic xs" data-person="${esc(key)}" title="Ubah data petani">${I.edit}</button>`}</div>${body}</div>`;
}
function petani(el) {
  const poktans = [...new Set(S.petani.map(p => p.poktan).filter(Boolean))].sort(), koms = [...new Set(S.petani.map(p => p.komoditas).filter(Boolean))].sort();
  const q = F.q.toLowerCase();
  let groups = Object.entries(S.byNik).filter(([k, rs]) => rs.some(p => (!q || (p.nama || '').toLowerCase().includes(q) || (p.nik || '').includes(q)) && (!F.poktan || p.poktan === F.poktan) && (!F.kom || p.komoditas === F.kom)));
  const PK = F.pk === 'urea' ? ['urea'] : F.pk === 'phonska' ? ['phonska'] : ['urea', 'phonska'];   // kriteria hanya urea & phonska
  const ad = o => PK.some(k => o[k] > 0);
  // periode tanam: kriteria dihitung dari alokasi & transaksi periode itu
  const pt = +F.pt || 0;
  const V = { ba: p => pt ? ptKol(p.baPt, pt) : p.ba, bi: p => p.bi, sisa: p => pt ? (sisaPt(p, pt) || z()) : p.sisa, q: p => pt ? ptKol(p.pt, pt) : p.q, in: p => pt ? ptKol(p.inPt, pt) : p.in };
  const stF = { rdkk: p => p.rdkk && p.rdkk !== 'sama' && (!F.rd || p.rdkk === F.rd), ba: p => ad(V.ba(p)), bi: p => ad(p.bi), sisa: p => ad(V.sisa(p)), belum: p => PK.some(k => V.q(p)[k] > 0) && PK.every(k => !(V.in(p)[k] > 0)) }[F.st];
  if (pt) groups = groups.filter(([k, rs]) => rs.some(p => p.pt && KODE.some(k2 => p.pt[k2][pt - 1] > 0 || p.inPt[k2][pt - 1] > 0)));
  if (stF) groups = groups.filter(([k, rs]) => rs.some(stF));
  groups.sort((a, b) => a[1][0].nama.localeCompare(b[1][0].nama));
  // urutan terbanyak (urea/phonska) sesuai kriteria yang dipilih
  const fld = { ba: 'ba', bi: 'bi', sisa: 'sisa', belum: 'q' }[F.st];
  const nilai = rs => rs.reduce((a, p) => a + PK.reduce((x, k) => x + Math.max(0, V[fld](p)[k] || 0), 0), 0);
  if (fld && F.urut === 'banyak') groups.sort((a, b) => nilai(b[1]) - nilai(a[1]));
  // tampilkan jumlahnya (sak) di baris petani supaya tidak perlu dibuka
  F._val = fld ? rs => PK.map(k => [k, rs.reduce((a, p) => a + Math.max(0, V[fld](p)[k] || 0), 0)]).filter(([, v]) => v > 0).map(([k, v]) => `<span class="tag c-${k}"><i class="dot"></i>${NAMA[k]} ${n(sak(v, berat(k)))} sak</span>`).join(' ') : null;
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Petani <span class="mut sm">${n(groups.length)} NIK</span></h2>
    <button class="btn sm" id="xImp">${I.upload} Impor</button><button class="btn sm" id="xExp">${I.download} Ekspor</button>${isAdmin() ? `<button class="btn sm pri" id="pAdd">${I.plus} Tambah</button>` : ''}</div>
    <div class="bar"><input class="in sm-in" style="max-width:220px" id="fq" placeholder="Filter nama / NIK" value="${esc(F.q)}">
      <select class="in sm-in" style="width:auto" id="fp"><option value="">Semua poktan</option>${poktans.map(x => `<option ${x === F.poktan ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      <select class="in sm-in" style="width:auto" id="fk"><option value="">Semua komoditas</option>${koms.map(x => `<option ${x === F.kom ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      ${S.petani.some(p => p.pt) ? `<select class="in sm-in" style="width:auto" id="fpt"><option value="">Semua periode</option>${[1, 2, 3].map(x => `<option value="${x}" ${+F.pt === x ? 'selected' : ''}>PT ${x} (${PT_BULAN[x]})${x === ptDari() ? ' · berjalan' : ''}</option>`).join('')}</select>` : ''}</div>
    <div class="bar">${[['', 'Semua'], ['ba', 'Belum ambil'], ['bi', 'Belum input'], ['sisa', 'Masih ada kuota'], ['belum', 'Belum ada input'], ...(S.petani.some(p => p.rdkk && p.rdkk !== 'sama') ? [['rdkk', 'Perubahan RDKK']] : [])].map(([k, l]) => `<span class="chip ${F.st === k ? 'on' : ''}" data-st="${k}">${l}</span>`).join('')}
      ${F.st === 'rdkk' ? `<select class="in sm-in" style="width:auto" id="frd">${[['', 'Semua perubahan'], ['baru', 'Petani baru'], ['berubah', 'Kuota berubah'], ['hapus', 'Tidak di RDKK']].map(([v, l]) => `<option value="${v}" ${(F.rd || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
      ${F.st && F.st !== 'rdkk' ? `<select class="in sm-in" style="width:auto" id="fpk">${[['', 'Urea + Phonska'], ['urea', 'Urea saja'], ['phonska', 'Phonska saja']].map(([v, l]) => `<option value="${v}" ${(F.pk || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="in sm-in" style="width:auto" id="furut"><option value="">Urut nama</option><option value="banyak" ${F.urut === 'banyak' ? 'selected' : ''}>Urut terbanyak</option></select>` : ''}</div>
    <div class="card list dense" id="glist" style="padding:4px 8px">${groups.slice(0, F.lim).map(([k, rs]) => groupHtml(k, rs)).join('') || '<span class="mut">Tidak ada data</span>'}
    ${groups.length > F.lim ? `<div class="c" style="padding:10px"><button class="btn" id="more">Tampilkan lebih banyak</button></div>` : ''}</div>`;
  $('#fq').oninput = debounce(e => { F.q = e.target.value; F.lim = 60; petani(el); const i = $('#fq'); i.focus(); i.setSelectionRange(F.q.length, F.q.length); });
  $('#fp').onchange = e => { F.poktan = e.target.value; F.lim = 60; petani(el); }; $('#fk').onchange = e => { F.kom = e.target.value; F.lim = 60; petani(el); };
  $$('[data-st]', el).forEach(c => c.onclick = () => { F.st = c.dataset.st; F.lim = 60; petani(el); });
  const fpt = $('#fpt'); if (fpt) fpt.onchange = e => { F.pt = e.target.value; F.lim = 60; petani(el); };
  const frd = $('#frd'); if (frd) frd.onchange = e => { F.rd = e.target.value; F.lim = 60; petani(el); };
  const fpk = $('#fpk'); if (fpk) fpk.onchange = e => { F.pk = e.target.value; F.lim = 60; petani(el); };
  const fu = $('#furut'); if (fu) fu.onchange = e => { F.urut = e.target.value; F.lim = 60; petani(el); };
  $('#xImp').onclick = openImportPetani; $('#xExp').onclick = exportPetani; const pa = $('#pAdd'); if (pa) pa.onclick = () => openPetaniForm();
  const m = $('#more'); if (m) m.onclick = () => { F.lim += 100; petani(el); };
  wireGroups(el);
  if (F.focus) { const t = $(`[data-key="${CSS.escape(F.focus)}"]`, el); F.focus = null; if (t) { const f = () => window.scrollTo(0, t.getBoundingClientRect().top + window.scrollY - 70); setTimeout(f, 40); setTimeout(f, 250); } }
}
function wireGroups(el) {
  const list = $('#glist', el); if (!list || list._w) return; list._w = true;
  list.addEventListener('click', e => {
    const t = e.target, B = s => t.closest(s);
    let b;
    if ((b = B('[data-addrec]'))) return openPetaniForm(null, b.dataset.addrec);
    if ((b = B('[data-dpt]'))) { const [k, pk] = b.dataset.dpt.split('|'); return openDptForm(k, pk); }
    if ((b = B('[data-person]'))) return openPetaniForm(null, null, b.dataset.person);
    if ((b = B('[data-jual]'))) return openJual(S.pid[b.dataset.jual]);
    if ((b = B('[data-bi]'))) return openBelumInput(S.pid[b.dataset.bi]);
    if ((b = B('[data-edit]'))) return openPetaniForm(S.pid[b.dataset.edit]);
    if ((b = B('[data-ambil]'))) return openAmbil(b.dataset.ambil);
    if ((b = B('[data-sdel]'))) return hapusSale(b.dataset.sdel);
    if ((b = B('[data-esale]'))) { const sl = S.sale[b.dataset.esale]; return sl && openJual(S.pid[sl.id_data], sl); }
    if ((b = B('[data-nota]'))) return cetakNota(b.dataset.nota);
    if ((b = B('[data-share]'))) return bagikanNota(b.dataset.share);
    if ((b = B('[data-cetak]'))) { const [no, md, pid] = b.dataset.cetak.split('|'); return cetakNota(no, md, pid || null); }
    if ((b = B('button[data-no]'))) return openSale(b.dataset.no);
    if ((b = B('[data-tog]'))) {
      const k = b.dataset.tog, g = b.closest('.gr'), key = g.dataset.key, top0 = g.getBoundingClientRect().top;
      if (F.open.has(k)) F.open.delete(k);
      else {
        F.open.add(k);
        if (k === key) for (const o of [...F.open]) if (o !== key && S.byNik[o]) {   // buka 1 petani -> petani lain tertutup
          F.open.delete(o); const og = list.querySelector(`.gr[data-key="${CSS.escape(o)}"]`); if (og) og.outerHTML = groupHtml(o, S.byNik[o]);
        }
      }
      const ng = list.querySelector(`.gr[data-key="${CSS.escape(key)}"]`); ng.outerHTML = groupHtml(key, S.byNik[key]);
      const g2 = list.querySelector(`.gr[data-key="${CSS.escape(key)}"]`); if (g2) window.scrollBy(0, g2.getBoundingClientRect().top - top0);
    }
  });
}

// ===== penjualan =====
function penjualan(el) {
  const q = F.pq.toLowerCase(), days = F.pr;
  const lim = days === 'all' ? '' : tglWIB(new Date(Date.now() - (Number(days) - 1) * 864e5));
  const r = S.pen.filter(x => (!q || (x.nama_petani || '').toLowerCase().includes(q) || (x.nik || '').includes(q) || x.no_pesanan.toLowerCase().includes(q)) && (!lim || tglWIB(x.tanggal_waktu) >= lim));
  const tot = r.reduce((a, b) => a + Number(b.total_harga), 0), inp = z(); r.forEach(s => KODE.forEach(k => inp[k] += s.in[k]));
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Penjualan</h2><button class="btn sm" id="xEx">${I.download} Ekspor</button>${isAdmin() ? `<button class="btn sm" id="rkImp">${I.camera} Impor rekap</button>` : ''}<button class="btn pri" id="add">${I.plus} Tambah</button></div>
    <div class="bar"><input class="in sm-in" style="max-width:240px" id="pq" placeholder="Cari nama / NIK / no. pesanan" value="${esc(F.pq)}">${[['1', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari'], ['all', 'Semua']].map(([k, l]) => `<span class="chip ${days === k ? 'on' : ''}" data-d="${k}">${l}</span>`).join('')}</div>
    <div class="grid g4" style="margin-bottom:12px">${kpi('Transaksi', n(r.length), I.cart)}${kpi('Omzet (dari input)', rp(tot), I.money)}${kpiLines('Input', I.box, inp, '', 'penjualan').replace('click', '')}</div>
    <div class="card list">${r.slice(0, 150).map(saleRow).join('') || '<span class="mut">Tidak ada penjualan</span>'}
      ${r.length > 150 ? `<div class="mut sm c" style="padding:8px">Menampilkan 150 terbaru dari ${n(r.length)}. Persempit dengan filter.</div>` : ''}</div>`;
  $('#add').onclick = () => openJual(); $('#xEx').onclick = exportPenjualan; const rk = $('#rkImp'); if (rk) rk.onclick = openImporRekap;
  $('#pq').oninput = debounce(e => { F.pq = e.target.value; penjualan(el); const i = $('#pq'); i.focus(); i.setSelectionRange(F.pq.length, F.pq.length); });
  $$('[data-d]', el).forEach(c => c.onclick = () => { F.pr = c.dataset.d; penjualan(el); });
  wireCommon(el);
}

// ===== belum ambil / belum input =====
function belum(el) {
  const tab = F.bs || 'ba'; F.bs = tab;
  F.bk = F.bk || []; F.bSort = F.bSort || '';
  // filter pupuk & urutan (berlaku untuk kedua tab)
  const fk = F.bk, kgOf = o => (fk.length ? fk : KODE).reduce((a, k) => a + (o[k] || 0), 0);
  const saring = (list, f) => {
    let r = list.filter(x => sum(f(x)) > 0);
    if (fk.length) r = r.filter(x => F.bAll ? fk.every(k => f(x)[k] > 0) : fk.some(k => f(x)[k] > 0));
    if (F.bSort === 'kg') r = [...r].sort((a, b) => kgOf(f(b)) - kgOf(f(a)));
    return r;
  };
  const totBar = (r, f) => { const t = {}; KODE.forEach(k => t[k] = r.reduce((a, x) => a + (f(x)[k] || 0), 0));
    return `<div class="card sm" style="padding:8px 10px;margin-bottom:8px"><b>${n(r.length)}</b> ${tab === 'ba' ? 'nota' : 'data petani'} &nbsp; ${KODE.filter(k => t[k] > 0 && (!fk.length || fk.includes(k))).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} <b>${n(t[k])}</b> kg <span class="mut">(${n(sak(t[k], berat(k)))} sak)</span></span>`).join(' &nbsp; ')}</div>`; };
  const adaK = KODE.filter(k => (tab === 'ba' ? S.pen.some(x => x.ba[k] > 0) : S.petani.some(x => x.bi[k] > 0)));
  const filt = `<div class="bar" style="flex-wrap:wrap">${adaK.map(k => `<span class="chip c-${k} ${fk.includes(k) ? 'on' : ''}" data-bk="${k}"><i class="dot"></i>${NAMA[k]}</span>`).join('')}
    ${fk.length > 1 ? `<label class="sm" style="display:flex;gap:4px;align-items:center"><input type="checkbox" id="bAll" ${F.bAll ? 'checked' : ''}> harus ada semua</label>` : ''}
    <span style="flex:1"></span><select class="in sm-in" id="bSort" style="max-width:170px"><option value="">Urut: ${tab === 'ba' ? 'terbaru' : 'nama'}</option><option value="kg" ${F.bSort === 'kg' ? 'selected' : ''}>Urut: terbanyak</option></select></div>`;
  let body = '';
  if (tab === 'ba') {
    // dikelompokkan per NIK: satu baris per petani, rincian per nota di bawahnya
    const grp = new Map();
    S.pen.filter(x => sum(x.ba) > 0).forEach(x => { const key = x.nik || S.pid[x.id_data]?.nik || 'id' + x.id_data; if (!grp.has(key)) grp.set(key, { key, nama: x.nama_petani, poktan: new Set(), rows: [], ba: z() }); const g = grp.get(key); g.rows.push(x); g.poktan.add(x.nama_poktan); KODE.forEach(k => g.ba[k] += x.ba[k] || 0); });
    const r = saring([...grp.values()], g => g.ba);
    const jml = o => KODE.filter(k => o[k] > 0).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} <b>${n(o[k])}</b> kg <span class="mut">(${n(sak(o[k], berat(k)))} sak)</span></span>`).join(' &nbsp; ');
    body = `<p class="mut sm">Rencana yang diberikan ke petani dikurangi yang sudah diambil. Tambah pengambilan kapan saja (tanggal & jam berbeda).</p>
    ${filt}${totBar(r, g => g.ba).replace(' nota', ' petani')}<div class="card list">${r.map(g => `<div class="li bigrp" data-gnik="${esc(g.key)}" style="display:block"><div style="display:flex;gap:10px;align-items:flex-start"><div class="av">${esc(ini(g.nama))}</div><div class="grow"><div class="t b">${esc(g.nama)} <span class="mut sm">· ${esc([...g.poktan].join(', '))}${g.rows.length > 1 ? ` · ${g.rows.length} nota` : ''}</span></div>
      <div class="sm">${jml(g.ba)}</div></div></div>
      ${g.rows.map(x => `<div class="bisub" data-no="${esc(x.no_pesanan)}" style="margin:6px 0 0 46px;padding:6px 0 0;border-top:1px dashed var(--line,#3334);cursor:pointer"><div style="display:flex;gap:8px;align-items:center"><div class="grow"><div class="sm"><b>${esc(x.komoditas)}</b> <span class="mut">· ${esc(x.no_pesanan)} · ${tgl(x.tanggal_waktu)}${g.poktan.size > 1 ? ' · ' + esc(x.nama_poktan) : ''}</span></div>
        ${g.rows.length > 1 ? `<div class="sm">${jml(x.ba)}</div>` : ''}</div><button class="btn sm pri" style="flex:none;white-space:nowrap" data-ambil="${esc(x.no_pesanan)}">${I.truck} Ambil</button></div></div>`).join('')}</div>`).join('') || '<span class="ok">Tidak ada, semuanya sudah diambil.</span>'}</div>`;
  } else {
    // dikelompokkan per NIK: satu baris per petani, rincian per komoditas di bawahnya
    const grp = new Map();
    S.petani.filter(p => sum(p.bi) > 0).forEach(p => { const key = p.nik || 'id' + p.id_data; if (!grp.has(key)) grp.set(key, { key, nama: p.nama, nik: p.nik, poktan: new Set(), rows: [], bi: z() }); const g = grp.get(key); g.rows.push(p); g.poktan.add(p.poktan); KODE.forEach(k => g.bi[k] += p.bi[k] || 0); });
    const r = saring([...grp.values()], g => g.bi);
    const jml = o => KODE.filter(k => o[k] > 0).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} <b>${n(o[k])}</b> kg <span class="mut">(${n(sak(o[k], berat(k)))} sak)</span></span>`).join(' &nbsp; ');
    body = `<p class="mut sm">Petani yang sudah mengambil barang tetapi belum diinput di aplikasi pupuk resmi. Saat penjualannya diinput, centang "Sudah mengambil sebelum diinput" agar otomatis pindah.</p>
    <div class="bar"><button class="btn sm pri" id="biAdd">${I.plus} Catat ambil sebelum input</button></div>
    ${filt}${totBar(r, g => g.bi).replace('data petani', 'petani')}<div class="card list">${r.map(g => `<div class="li bigrp" data-gnik="${esc(g.key)}" style="display:block"><div style="display:flex;gap:10px;align-items:flex-start"><div class="av">${esc(ini(g.nama))}</div><div class="grow"><div class="t b">${esc(g.nama)} <span class="mut sm">· ${esc([...g.poktan].join(', '))}${g.rows.length > 1 ? ` · ${g.rows.length} data` : ''}</span></div>
      <div class="sm">${jml(g.bi)}</div></div>${g.rows.length === 1 ? `<button class="btn sm pri" data-jual="${g.rows[0].id_data}">${I.plus} Input</button>` : ''}</div>
      ${g.rows.map(p => `<div class="bisub" style="margin:6px 0 0 46px;padding:6px 0 0;border-top:1px dashed var(--line,#3334)"><div style="display:flex;gap:8px;align-items:flex-start"><div class="grow"><div class="sm"><b>${esc(p.komoditas)}</b>${g.poktan.size > 1 ? ` <span class="mut">· ${esc(p.poktan)}</span>` : ''}${g.rows.length > 1 ? ' &nbsp; ' + jml(p.bi) : ''}</div>
        <div class="sm bfl">${bfList(p.id_data).map(bfItem).join('')}</div></div>${g.rows.length > 1 ? `<button class="btn sm pri" style="flex:none;white-space:nowrap" data-jual="${p.id_data}">${I.plus} Input</button>` : ''}</div></div>`).join('')}</div>`).join('') || '<span class="ok">Tidak ada, semuanya sudah diinput.</span>'}</div>`;
  }
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Belum ambil / belum input</h2></div>
    <div class="bar"><span class="chip ${tab === 'ba' ? 'on' : ''}" data-t="ba">Belum ambil</span><span class="chip ${tab === 'bi' ? 'on' : ''}" data-t="bi">Belum input</span></div>${body}`;
  $$('[data-t]', el).forEach(c => c.onclick = () => { F.bs = c.dataset.t; belum(el); });
  $$('[data-bk]', el).forEach(c => c.onclick = () => { const k = c.dataset.bk; F.bk = F.bk.includes(k) ? F.bk.filter(x => x !== k) : [...F.bk, k]; belum(el); });
  const ba = $('#bAll'); if (ba) ba.onchange = () => { F.bAll = ba.checked; belum(el); };
  $('#bSort').onchange = e => { F.bSort = e.target.value; belum(el); };
  $$('[data-ambil]', el).forEach(b => b.onclick = e => { e.stopPropagation(); openAmbil(b.dataset.ambil); });
  $$('[data-jual]', el).forEach(b => b.onclick = e => { e.stopPropagation(); openJual(S.pid[b.dataset.jual]); });
  $$('.li[data-pid]', el).forEach(c => c.onclick = () => hooks.openNik(S.pid[c.dataset.pid].nik || 'id' + c.dataset.pid));
  $$('.li[data-gnik]', el).forEach(c => c.onclick = e => { if (e.target.closest('button,a,input,label')) return; hooks.openNik(c.dataset.gnik); });
  $$('.li[data-no]', el).forEach(c => c.onclick = () => openSale(c.dataset.no));
  $$('.bisub[data-no]', el).forEach(c => c.onclick = e => { if (e.target.closest('button')) return; e.stopPropagation(); openSale(c.dataset.no); });
  $$('[data-pnik]', el).forEach(b => b.onclick = e => { e.stopPropagation(); hooks.openNik(b.dataset.pnik); });
  const a = $('#biAdd'); if (a) a.onclick = () => openBelumInput();
}

// ===== gudang =====
const docBtn = (s, k, lab) => { const p = s[k + '_path']; return (p ? `<button class="btn xs2" data-dopen="${esc(p)}">${I.file} ${lab}</button>` : '')
  + (isAdmin() ? `<label class="btn xs2 ${p ? '' : 'mutb'}" title="${p ? 'Ganti' : 'Unggah'} ${lab}">${p ? I.edit : I.upload + ' ' + lab}<input type="file" hidden accept="image/*,application/pdf" data-dup="${esc(s.id_stok)}|${k}"></label>` : ''); };
function gudang(el) {
  const st = stokProduk(), batas = Number(S.set.batas_stok_menipis) || 2000;
  const aktif = st.filter(x => x.masuk || x.fisik || x.awal || x.input || x.lkIn);
  const L = aktif.length ? aktif : st;
  if (!L.some(x => x.k === F.gk)) F.gk = L[0]?.k;
  const x = L.find(o => o.k === F.gk);
  const sk = (v, k) => n(sak(v, berat(k)));
  const tanda = v => v < 0 ? 'bad' : v > 0 ? 'ok' : 'mut';
  const pm = v => (v > 0 ? '+' : '') + n(v);
  // kartu ringkas per pupuk (ketuk untuk memilih)
  const ring = o => {
    const tot = Math.max(1, o.fisik), dep = Math.max(0, o.depan) / tot * 100;
    return `<button class="gs c-${o.k} ${o.k === F.gk ? 'on' : ''}" data-gk="${o.k}">
      <div class="gs-h"><span><i class="dot"></i>${esc(NAMA[o.k])}</span>${o.fisik < batas && o.masuk > 0 ? '<span class="tag bad">menipis</span>' : ''}</div>
      <div class="gs-v"><b data-cnt="${sak(o.fisik, berat(o.k))}">${sk(o.fisik, o.k)}</b> <span>sak</span></div>
      <div class="mut sm">depan ${sk(o.depan, o.k)} · belakang ${sk(o.belakang, o.k)}</div>
      <div class="gs-bar" title="depan / belakang"><i style="width:${o.fisik > 0 ? dep : 0}%"></i></div>
      <div class="gs-f sm"><span class="mut">Lebih/kurang</span><b class="${tanda(o.lebih)}">${pm(sak(o.lebih, berat(o.k)))} sak</b></div></button>`;
  };
  const baris = (l, v, k, cls = '', tip = '') => `<div class="gal ${cls}"><span>${l}${tip ? `<small>${tip}</small>` : ''}</span><b>${sk(v, k)} <small>sak</small></b><em>${n(v)} kg</em></div>`;
  const detail = !x ? '' : (() => {
    const k = x.k;
    return `<div class="card gdet c-${k}">
      <div class="sec" style="margin-top:0"><h3><i class="dot"></i>${esc(x.pr.nama)}</h3>${isAdmin() ? `<button class="btn sm" data-gb="${k}">${I.gdg} Gudang belakang</button>` : ''}</div>
      <div class="gt">
        <div class="gti"><span>Stok gudang</span><b data-cnt="${sak(x.fisik, berat(k))}">${sk(x.fisik, k)}</b><small>depan ${sk(x.depan, k)} · belakang ${sk(x.belakang, k)}</small></div>
        <div class="gti"><span>Stok i-pubers</span><b>${sk(x.sistem, k)}</b><small>${n(x.sistem)} kg</small></div>
        <div class="gti"><span>Selisih</span><b class="${tanda(x.selisih)}">${pm(sak(x.selisih, berat(k)))}</b><small>gudang − i-pubers</small></div>
        <div class="gti"><span>Titipan petani</span><b class="${x.titip > 0 ? 'warn' : ''}">${sk(x.titip, k)}</b><small>sudah input, belum ambil</small></div>
        <div class="gti big ${x.lebih < 0 ? 'neg' : 'pos'}"><span>Lebih / kurang</span><b>${pm(sak(x.lebih, berat(k)))} sak</b><small>selisih − titipan · ${n(x.lebih)} kg</small></div>
      </div>
      <details class="gx" open><summary>Alur stok ${S.tahun}</summary>
        ${baris('Stok awal', x.awal, k, '', x.awal !== x.awalIp ? `i-pubers ${sk(x.awalIp, k)} sak` : '')}
        ${baris('+ Masuk dari distributor', x.masuk, k, 'plus')}
        ${x.lkIn ? baris('+ Masuk dari luar', x.lkIn, k, 'plus') : ''}
        ${baris('− Diambil petani', x.ambil + x.bi, k, 'min', x.bi ? `termasuk belum input ${sk(x.bi, k)} sak` : '')}
        ${x.lkOut ? baris('− Dijual ke luar kelompok', x.lkOut, k, 'min') : ''}
        ${baris('= Stok gudang', x.fisik, k, 'hasil')}
      </details>
      <details class="gx"><summary>Keterangan lain</summary>
        ${baris('Input i-pubers', x.input, k)}${baris('Rencana ke petani', x.rencana, k)}${baris('Milik kios', x.kios, k, '', 'input − rencana')}
        ${baris('Sisa lebih', x.sisaLebih, k, '', 'selisih stok awal + jual luar + lebih/kurang')}
      </details></div>`;
  })();
  const ms = [...S.stok].filter(r => !F.gm || S.byId[r.id_produk]?.kode === F.gm).sort((a, b) => String(b.tanggal_input).localeCompare(String(a.tanggal_input)));
  const masukItem = r => { const k = S.byId[r.id_produk]?.kode;
    return `<div class="gm c-${k}"><div class="gm-a"><i class="dot"></i></div><div class="grow">
      <div class="gm-t"><b>${esc(NAMA[k] || S.byId[r.id_produk]?.nama || '')}</b><b>${sk(r.jumlah_masuk, k)} sak</b></div>
      <div class="gm-t mut sm"><span>${tgl(r.tanggal_input)} · ${jam(r.tanggal_input)}</span><span>${n(r.jumlah_masuk)} kg · ${rp(r.harga_beli_total)}</span></div>
      <div class="gm-d"><span class="mut sm">${esc(r.id_stok)}${r.keterangan ? ' · ' + esc(r.keterangan) : ''}</span><span class="dokb">${docBtn(r, 'bast', 'BAST')}${docBtn(r, 'nota', 'Nota')}${isAdmin() ? `<button class="btn xs2" data-sted="${esc(r.id_stok)}" title="Ubah">${I.edit}</button><button class="btn xs2 bad" data-stdel="${esc(r.id_stok)}" title="Hapus">${I.trash}</button>` : ''}</span></div>
    </div></div>`; };
  const totM = ms.reduce((a, r) => a + Number(r.harga_beli_total || 0), 0);
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Gudang</h2><button class="btn sm" id="keAmbil">${I.truck} Riwayat ambil</button>${isAdmin() ? `<button class="btn pri" id="terima">${I.plus} Terima barang</button>` : ''}</div>
    <div class="gsum ${L.length === 3 ? 'n3' : ''}">${L.map(ring).join('')}</div>
    ${detail}
    <div class="card"><div class="sec" style="margin-top:0"><h3>Barang masuk</h3><span class="mut sm">${ms.length} kali · ${rp(totM)}</span></div>
      <div class="chips" style="margin-bottom:6px">${[['', 'Semua'], ...L.map(o => [o.k, NAMA[o.k]])].map(([k, l]) => `<span class="chip ${(F.gm || '') === k ? 'on' : ''}" data-gm="${k}">${l}</span>`).join('')}</div>
      <div class="gml">${ms.slice(0, F.glim || 8).map(masukItem).join('') || '<span class="mut">Belum ada barang masuk</span>'}</div>
      ${ms.length > (F.glim || 8) ? `<div class="c" style="padding-top:8px"><button class="btn sm" id="gmMore">Tampilkan semua (${ms.length})</button></div>` : ''}</div>`;
  const t = $('#terima'); if (t) t.onclick = () => terimaBarang();
  $('#keAmbil').onclick = () => go('ambil');
  $$('[data-gk]', el).forEach(b => b.onclick = () => { F.gk = b.dataset.gk; gudang(el); const d = $('.gdet', el); d.classList.add('flash'); countUp(d); });
  $$('[data-gm]', el).forEach(c => c.onclick = () => { F.gm = c.dataset.gm; F.glim = 8; gudang(el); });
  const gmm = $('#gmMore'); if (gmm) gmm.onclick = () => { F.glim = 9999; gudang(el); };
  $$('[data-sted]', el).forEach(b => b.onclick = () => terimaBarang(S.stok.find(x => x.id_stok === b.dataset.sted)));
  $$('[data-stdel]', el).forEach(b => b.onclick = () => hapusStok(b.dataset.stdel));
  $$('[data-gb]', el).forEach(b => b.onclick = () => formGudangBelakang(st.find(x => x.k === b.dataset.gb)));
  $$('[data-dopen]', el).forEach(b => b.onclick = () => bukaBerkas(b.dataset.dopen));
  $$('input[data-dup]', el).forEach(i => i.onchange = async () => { const [id, k] = i.dataset.dup.split('|'); if (!i.files[0]) return; toast('Mengunggah…'); try { await unggahStok(id, k, i.files[0]); toast('Tersimpan'); gudang(el); } catch (e) { toast('Gagal: ' + (e.message || e)); } });
}
function formGudangBelakang(x) {
  const b = berat(x.k), tot = x.fisik, bl0 = Number(x.pr.gudang_belakang) || 0;
  openDrawer(`<p class="sm mut">Jumlah stok gudang dihitung otomatis dari barang masuk dan keluar. Isi stok yang ada di <b>gudang belakang</b>; gudang depan otomatis = jumlah − belakang.</p>
    <div class="card" style="padding:10px"><div class="sdr"><span>Jumlah stok gudang</span><b>${n(sak(tot, b))} sak <span class="mut">(${n(tot)} kg)</span></b></div></div>
    <div class="fld" style="margin-top:10px"><label>Gudang belakang (sak)</label><span class="nst"><input class="in b" id="gbS" type="number" inputmode="decimal" min="0" value="${bl0}"><span class="stp"><button type="button" class="btn" data-gs="1">▲</button><button type="button" class="btn" data-gs="-1">▼</button></span></span><span class="sm mut" id="gbKg"></span></div>
    <div class="card" style="padding:10px"><div class="sdr"><span>Gudang depan (otomatis)</span><b id="gbD"></b></div></div>`,
    {
      title: 'Gudang belakang · ' + NAMA[x.k], footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="gbOk">Simpan</button>', onOpen: d => {
        const i = $('#gbS', d);
        const upd = () => { const v = Number(i.value) || 0, dep = tot - v * b; $('#gbKg', d).textContent = n(v * b) + ' kg'; $('#gbD', d).innerHTML = `<span class="${dep < 0 ? 'bad' : ''}">${n(sak(dep, b))} sak</span> <span class="mut">(${n(dep)} kg)</span>`; };
        i.oninput = upd; $$('[data-gs]', d).forEach(t => t.onclick = () => { i.value = Math.max(0, (Number(i.value) || 0) + Number(t.dataset.gs)); upd(); }); upd();
        $('#gbOk', d).onclick = async () => {
          const v = Number(i.value) || 0; if (v < 0) return toast('Tidak boleh minus');
          if (v * b > tot && !confirm('Gudang belakang melebihi jumlah stok gudang (gudang depan jadi minus). Tetap simpan?')) return;
          const { error } = await sb.from('produk_kios').upsert({ kios_id: S.kios, tahun: S.tahun, id_produk: x.pr.id, gudang_belakang: v }); if (error) return toast(error.message);
          x.pr.gudang_belakang = v; toast('Tersimpan'); closeDrawer(); render(true);
        };
      }
    });
}
function terimaBarang(rec) {
  const ed = !!rec, r = rec || {};
  openDrawer(`<div class="row2"><div class="fld"><label>Produk</label><select class="in" id="tP">${KODE.map(k => S.byKode[k]).filter(Boolean).map(p => `<option value="${p.id}" ${p.id === r.id_produk ? 'selected' : ''}>${esc(p.nama)}</option>`).join('')}</select></div>
    <div class="fld"><label>Tanggal & jam</label><input class="in" id="tTg" type="datetime-local" value="${dtLocal(r.tanggal_input || new Date())}"></div></div>
    <div class="fld"><label>No. dokumen / BAST${ed ? '' : ' (opsional)'}</label><input class="in" id="tN" placeholder="PKP…" value="${esc(r.id_stok || '')}" ${ed ? 'readonly' : ''}></div>
    <div class="row2"><div class="fld"><label>Jumlah masuk (kg)</label><input class="in" id="tJ" type="number" inputmode="decimal" value="${r.jumlah_masuk ?? ''}"></div><div class="fld"><label>Harga beli total (Rp)</label><input class="in" id="tH" type="number" inputmode="decimal" value="${r.harga_beli_total ?? ''}"></div></div>
    <div class="fld"><label>Keterangan</label><input class="in" id="tK" value="${esc(r.keterangan || '')}"></div><div class="mut sm" id="tKg"></div>
    <div class="row2"><div class="fld"><label>File BAST ${r.bast_path ? '(ganti)' : '(foto/PDF)'}</label><input class="in" id="tFb" type="file" accept="image/*,application/pdf"></div><div class="fld"><label>File nota penebusan ${r.nota_path ? '(ganti)' : ''}</label><input class="in" id="tFn" type="file" accept="image/*,application/pdf"></div></div>`,
    {
      title: ed ? 'Ubah barang masuk' : 'Terima barang', footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="tS">Simpan</button>', onOpen: d => {
        const u = () => { const j = Number($('#tJ', d).value), h = Number($('#tH', d).value), b = Number(S.byId[$('#tP', d).value]?.berat_sak) || 50; $('#tKg', d).textContent = (j > 0 ? `= ${n(j / b)} sak` : '') + (j > 0 && h > 0 ? ' · harga beli per kg: ' + rp(h / j) : ''); };
        $('#tJ', d).oninput = $('#tH', d).oninput = $('#tP', d).onchange = u; u();
        $('#tS', d).onclick = async () => {
          if (!isAdmin()) return toast('Hanya admin');
          const j = Number($('#tJ', d).value), h = Number($('#tH', d).value) || null; if (!(j > 0)) return toast('Isi jumlah');
          const pr = S.byId[$('#tP', d).value];
          const idS = ed ? r.id_stok : ($('#tN', d).value.trim() || 'M' + uid());
          const row = { id_produk: pr.id, tanggal_input: fromLocal($('#tTg', d).value), jumlah_masuk: j, harga_beli_total: h, harga_beli_kg: h ? h / j : null, keterangan: $('#tK', d).value || null, berat_sak: pr.berat_sak };
          const { error } = ed ? await sb.from('stok').update(row).eq('id_stok', idS) : await sb.from('stok').insert({ id_stok: idS, tahun: S.tahun, kios_id: S.kios, ...row });
          if (error) return toast(error.message);
          for (const [sel, k] of [['#tFb', 'bast'], ['#tFn', 'nota']]) { const f = $(sel, d)?.files?.[0]; if (f) { if (!S.stok.find(x => x.id_stok === idS)) S.stok.push({ id_stok: idS }); try { await unggahStok(idS, k, f); } catch (e) { toast('Berkas ' + k + ' gagal: ' + (e.message || e)); } } }
          toast('Tersimpan'); closeDrawer(); await boot(true);
        };
      }
    });
}
async function hapusStok(id) {
  const r = S.stok.find(x => x.id_stok === id); if (!r || !isAdmin()) return;
  if (!confirm(`Hapus barang masuk ${r.id_stok}?\n${S.byId[r.id_produk]?.nama || ''} ${n(r.jumlah_masuk)} kg · ${tglJam(r.tanggal_input)}\n\nStok gudang akan ikut berkurang. Tidak bisa dibatalkan.`)) return;
  const { error } = await sb.from('stok').delete().eq('id_stok', id); if (error) return toast(error.message);
  const files = [r.bast_path, r.nota_path].filter(Boolean).filter(p => !S.stok.some(x => x.id_stok !== id && (x.bast_path === p || x.nota_path === p)));
  if (files.length) await sb.storage.from('berkas').remove(files);
  toast('Dihapus'); await boot(true);
}

// ===== riwayat pengambilan gudang (per petani/pembeli, per tanggal, terbaru di atas) =====
function dataAmbil() {
  const M = {};
  const orang = (key, nama, ket, jenis, rs) => M[key] ||= { key, nama, ket, jenis, rs, q: z(), tot: z(), hari: {}, last: '' };
  const tambah = (o, tw, v, tag) => {
    const d = tglWIB(tw); if (!d) return;
    const h = o.hari[d] ||= { d, v: z(), tag: new Set(), jam: {} };
    const jm = jam(tw), J = h.jam[jm] ||= { jm, v: z(), tag: new Set() };
    for (const k of KODE) { const x = +v[k] || 0; h.v[k] += x; J.v[k] += x; o.tot[k] += x; }
    if (tag) { h.tag.add(tag); J.tag.add(tag); } if (String(tw) > o.last) o.last = String(tw); if (String(tw) > (h.last || '')) h.last = String(tw);
  };
  for (const [nik, rs] of Object.entries(S.byNik)) {
    const o = orang('p:' + nik, rs[0].nama, [...new Set(rs.map(r => r.poktan).filter(Boolean))].join(', '), 'p', rs);
    for (const r of rs) for (const k of KODE) o.q[k] += r.q[k];
  }
  const pOf = id => { const p = S.pid[id]; return p && M['p:' + (p.nik || 'id' + p.id_data)]; };
  for (const r of S.kgK) { const o = pOf(r.id_data); if (o) tambah(o, r.tanggal_waktu, r); }
  for (const r of S.bfK) { const o = pOf(r.id_data); if (o) tambah(o, r.tanggal_waktu, r, KODE.some(k => k !== 'organik' && +r[k] > 0) ? 'bi' : 'bio'); }
  for (const h of S.lk) {
    const v = z(); S.dlk.filter(d => d.id_lk === h.id_lk).forEach(d => { const k = S.byId[d.id_produk]?.kode; if (k) v[k] += +d.jumlah; });
    if (!sum(v)) continue;
    const nm = (h.pembeli || '-').trim(); tambah(orang('l:' + nm.toLowerCase(), nm, 'luar kelompok', 'l'), h.tanggal_waktu, v);
  }
  return Object.values(M).filter(o => o.last).sort((a, b) => b.last.localeCompare(a.last));
}
const abOpen = new Set(), abDay = new Set();
function ambil(el) {
  const sk = (v, k) => n(sak(v, berat(k)));
  const q = F.aq.toLowerCase();
  const L = dataAmbil().filter(o => (!F.aj || o.jenis === F.aj) && (!q || o.nama.toLowerCase().includes(q) || o.key.includes(q)));
  const pupuk = v => KODE.filter(k => v[k] > 0).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} <b>${sk(v[k], k)}</b></span>`).join(' ');
  const tg = tags => tags.size ? ` <span class="tag ${tags.has('bi') ? 'bad' : 'kng'}">belum input</span>` : '';   // kuning bila yang belum input hanya organik
  const baris = (o, h) => {
    const J = Object.values(h.jam).sort((a, b) => b.jm.localeCompare(a.jm)), banyak = J.length > 1, id = o.key + '|' + h.d, buka = abDay.has(id);
    return `<div class="abx ${buka ? 'on' : ''}"><div class="abr ${banyak ? 'click' : ''}" ${banyak ? `data-abday="${esc(id)}"` : ''}>
      <span class="abt">${tgl(h.d + 'T12:00:00+07:00')}<span class="mut sm"> ${banyak ? J.length + '×' : J[0].jm}</span></span><span class="grow">${pupuk(h.v)}${tg(h.tag)}</span>${banyak ? `<span class="chv">›</span>` : ''}</div>
      ${banyak ? `<div class="abj">${J.map(x => `<div class="abr"><span class="abt">jam ${x.jm}</span><span class="grow">${pupuk(x.v)}${tg(x.tag)}</span></div>`).join('')}</div>` : ''}</div>`;
  };
  const kartu = o => {
    const hari = Object.values(o.hari).sort((a, b) => b.d.localeCompare(a.d)), buka = abOpen.has(o.key);
    const kuota = sum(o.q) ? `<div class="sm"><span class="mut">Kuota</span> ${pupuk(o.q)} <span class="mut">sak</span></div>` : '';
    const pk = o.rs ? [...byPok(o.rs)].map(([nm, rs]) => [nm, dptInfo(rs)]).filter(x => x[1]) : [];
    const dp = Object.fromEntries(pk);
    const pkH = o.rs ? [...byPok(o.rs)].map(([nm]) => `<span class="mut sm">${esc(nm)}${dp[nm] ? ` <small class="dptk">${esc(dp[nm])}</small>` : ''}</span>`).join(' · ') : `<span class="mut sm">${esc(o.ket)}</span>`;
    return `<div class="ab ${buka ? 'on' : ''}">
      <div class="abh click" data-abk="${esc(o.key)}"><span class="grow"><b>${esc(o.nama)}</b> ${pkH}</span>
        ${o.jenis === 'p' ? `<button class="btn xs" data-abnik="${esc(o.key.slice(2))}" title="Buka data petani">${I.users}</button>` : ''}</div>
      ${kuota}<div class="sm"><span class="mut">Diambil</span> ${pupuk(o.tot)} <span class="mut">sak</span></div>${(() => { const bb = z(); (o.rs || []).forEach(r => KODE.forEach(k => bb[k] += r.bb?.[k] || 0)); return sum(bb) ? `<div class="sm"><span class="mut">Dijual ke admin</span> ${pupuk(bb)} <span class="mut">sak (tidak diambil, jadi milik admin)</span></div>` : ''; })()}
      <div class="sm click abs" data-abk="${esc(o.key)}"><span class="mut">Terakhir ${tgl(o.last)} ${jam(o.last)} · ${hari.length} tanggal</span><span class="chv">›</span></div>
      <div class="abd">${buka ? hari.map(h => baris(o, h)).join('') : ''}</div></div>`;
  };
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Riwayat pengambilan <span class="mut sm">${n(L.length)} orang</span></h2></div>
    <div class="bar"><input class="in sm-in" style="max-width:220px" id="aq" placeholder="Cari nama / NIK" value="${esc(F.aq)}">
      ${[['', 'Semua'], ['p', 'Petani'], ['l', 'Luar kelompok']].map(([k, l]) => `<span class="chip ${F.aj === k ? 'on' : ''}" data-aj="${k}">${l}</span>`).join('')}</div>
    <div class="mut sm" style="margin:0 2px 6px">Dalam sak · urut pengambilan terakhir · ketuk nama untuk rincian per tanggal</div>
    <div class="card" id="ablist" style="padding:4px 10px">${L.slice(0, F.alim).map(kartu).join('') || '<span class="mut">Tidak ada data</span>'}
    ${L.length > F.alim ? `<div class="c" style="padding:10px"><button class="btn" id="amore">Tampilkan lebih banyak</button></div>` : ''}</div>`;
  $('#aq').oninput = debounce(e => { F.aq = e.target.value; F.alim = 40; ambil(el); const i = $('#aq'); i.focus(); i.setSelectionRange(F.aq.length, F.aq.length); });
  $$('[data-aj]', el).forEach(c => c.onclick = () => { F.aj = c.dataset.aj; F.alim = 40; ambil(el); });
  const m = $('#amore'); if (m) m.onclick = () => { F.alim += 60; ambil(el); };
  const byKey = Object.fromEntries(L.map(o => [o.key, o]));
  $('#ablist').onclick = e => {
    const t = e.target;
    const nb = t.closest('[data-abnik]'); if (nb) { e.stopPropagation(); return hooks.openNik(nb.dataset.abnik); }
    const dy = t.closest('[data-abday]'); if (dy) { const id = dy.dataset.abday; abDay.has(id) ? abDay.delete(id) : abDay.add(id); dy.parentElement.classList.toggle('on'); return; }
    const kk = t.closest('[data-abk]'); if (!kk) return;
    const key = kk.dataset.abk, card = kk.closest('.ab'), o = byKey[key];
    if (abOpen.has(key)) { abOpen.delete(key); card.classList.remove('on'); }
    else { abOpen.add(key); card.classList.add('on'); const d = $('.abd', card); if (!d.innerHTML && o) d.innerHTML = Object.values(o.hari).sort((a, b) => b.d.localeCompare(a.d)).map(h => baris(o, h)).join(''); }
  };
}

// ===== luar kelompok =====
async function luar(el) {
  el.innerHTML = '<span class="mut">Memuat…</span>';
  const ket = (det, idk, id) => det.filter(d => d[idk] === id).map(d => { const k = S.byId[d.id_produk]?.kode; return `${NAMA[k] || ''} ${n(sak(d.jumlah, berat(k)))} sak <span class="mut">(${n(d.jumlah)} kg)</span>`; }).join('<br>');
  const [lk, lkm] = [[...S.lkRaw || []], []];
  const lkH = [...S.lk], lkmH = [...S.lkm];
  lkH.sort((a, b) => String(b.tanggal_waktu).localeCompare(String(a.tanggal_waktu))); lkmH.sort((a, b) => String(b.tanggal_waktu).localeCompare(String(a.tanggal_waktu)));
  const blok = (jud, hdr, det, idk, nm) => `<div class="sec"><h3>${jud}</h3></div><div class="card"><div class="tw"><table class="dn"><tr><th>Tanggal</th><th>${nm === 'pembeli' ? 'Pembeli' : 'Dari'}</th><th>Barang</th><th class="num">Total</th></tr>
    ${hdr.map(h => `<tr><td>${tgl(h.tanggal_waktu)}<div class="mut sm">${jam(h.tanggal_waktu)}</div>${isAdmin() ? `<div class="rab"><button class="btn xs" data-lked="${nm === 'pembeli' ? 'k' : 'm'}|${esc(h[idk])}" title="Ubah">${I.edit}</button><button class="btn xs bad" data-lkdel="${nm === 'pembeli' ? 'k' : 'm'}|${esc(h[idk])}" title="Hapus">${I.trash}</button></div>` : ''}</td><td>${esc(h[nm])}</td><td>${ket(det, idk, h[idk])}</td><td class="num">${rp(h.total_harga)}</td></tr>`).join('')}</table></div></div>`;
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Luar kelompok</h2>${isAdmin() ? `<button class="btn pri" id="lkJ">${I.plus} Jual luar</button><button class="btn" id="lkM">${I.plus} Terima dari luar</button>` : ''}</div>
    <div class="grid g4">${kpi('Penjualan luar', rp(S.dlk.reduce((a, b) => a + Number(b.subtotal), 0)), I.out, n(lkH.length) + ' transaksi')}${kpi('Barang masuk dari luar', rp(S.dlm.reduce((a, b) => a + Number(b.subtotal), 0)), I.truck, n(lkmH.length) + ' transaksi')}</div>
    ${blok('Penjualan luar kelompok', lkH, S.dlk, 'id_lk', 'pembeli')}${blok('Barang masuk dari luar', lkmH, S.dlm, 'id_lkm', 'dari')}`;
  const j = $('#lkJ'); if (j) j.onclick = () => formLK(true); const m = $('#lkM'); if (m) m.onclick = () => formLK(false);
  $$('[data-lked]', el).forEach(b => { const [t, id] = b.dataset.lked.split('|'); b.onclick = () => formLK(t === 'k', (t === 'k' ? S.lk : S.lkm).find(x => (x.id_lk || x.id_lkm) === id)); });
  $$('[data-lkdel]', el).forEach(b => { const [t, id] = b.dataset.lkdel.split('|'); b.onclick = () => hapusLK(t === 'k', id); });
}
async function hapusLK(keluar, id) {
  if (!isAdmin()) return;
  const h = (keluar ? S.lk : S.lkm).find(x => (keluar ? x.id_lk : x.id_lkm) === id); if (!h) return;
  if (!confirm(`Hapus ${keluar ? 'penjualan luar ke ' + h.pembeli : 'barang masuk dari ' + h.dari}?\n${tglJam(h.tanggal_waktu)} · ${rp(h.total_harga)}\n\nStok gudang ikut berubah. Tidak bisa dibatalkan.`)) return;
  let r = await sb.from(keluar ? 'detail_lk' : 'dlk_masuk').delete().eq(keluar ? 'id_lk' : 'id_lkm', id); if (r.error) return toast(r.error.message);
  r = await sb.from(keluar ? 'luar_kelompok' : 'lk_masuk').delete().eq(keluar ? 'id_lk' : 'id_lkm', id); if (r.error) return toast(r.error.message);
  toast('Dihapus'); await boot(true);
}
function formLK(keluar, rec) {
  const prods = KODE.map(k => S.byKode[k]).filter(Boolean);
  const ed = !!rec, idk = keluar ? 'id_lk' : 'id_lkm';
  const dets = ed ? (keluar ? S.dlk : S.dlm).filter(x => x[idk] === rec[idk]) : [];
  const dv = (p, f) => { const x = dets.find(y => y.id_produk === p.id); if (!x) return ''; const b = Number(p.berat_sak) || 50; return f === 'j' ? +(x.jumlah / b).toFixed(2) : Math.round(x.harga_satuan * b); };
  const hSak = p => Math.round((Number(keluar ? p.harga_luar : p.hlm) || 0) * (Number(p.berat_sak) || 50)) || '';
  openDrawer(`<div class="row2"><div class="fld"><label>Tanggal & jam</label><input class="in" id="lTg" type="datetime-local" value="${dtLocal(ed ? rec.tanggal_waktu : new Date())}"></div>
    <div class="fld ac"><label>${keluar ? 'Pembeli' : 'Dari'}</label><input class="in" id="lN" autocomplete="off" placeholder="ketik / pilih" value="${esc(ed ? (rec.pembeli || rec.dari || '') : '')}"><div class="acl hide" id="lNl"></div></div></div>
    ${prods.map(p => `<div class="card c-${p.kode}" style="margin-bottom:8px;padding:9px" data-p="${p.id}" data-k="${p.kode}"><b><i class="dot"></i>${NAMA[p.kode]}</b> <span class="mut sm">(1 sak = ${n(p.berat_sak)} kg)</span>
      <div class="row2"><div class="fld"><label>Jumlah (sak)</label><span class="nst"><input class="in" type="number" inputmode="decimal" min="0" data-f="j" value="${dv(p, 'j')}"><span class="stp"><button type="button" class="btn" data-ls="1">▲</button><button type="button" class="btn" data-ls="-1">▼</button></span></span><span class="sm mut" data-o="kg"></span></div>
      <div class="fld"><label>Harga / sak (Rp)</label><input class="in" type="number" inputmode="decimal" data-f="h" value="${ed ? (dv(p, 'h') || hSak(p)) : hSak(p)}"><span class="sm mut" data-o="hkg"></span></div></div><div class="sm r" data-o="sub"></div></div>`).join('')}
    <div class="fld"><label>Keterangan</label><input class="in" id="lK" value="${esc(ed ? rec.keterangan || '' : '')}"></div><div class="card" style="display:flex;justify-content:space-between"><span class="mut">Total</span><b id="lT">Rp 0</b></div>`,
    {
      title: (ed ? 'Ubah ' : '') + (keluar ? 'jual luar kelompok' : 'terima dari luar').replace(/^./, c => ed ? c : c.toUpperCase()), footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="lS">Simpan</button>', onOpen: async d => {
        const calc = () => {
          let t = 0;
          $$('[data-p]', d).forEach(c => {
            const b = Number(S.byId[c.dataset.p].berat_sak) || 50, j = Number($('[data-f=j]', c).value) || 0, h = Number($('[data-f=h]', c).value) || 0;
            $('[data-o=kg]', c).textContent = j ? `= ${n(j * b)} kg` : '';
            $('[data-o=hkg]', c).textContent = h ? `= ${rp(h / b)} /kg` : '';
            $('[data-o=sub]', c).innerHTML = j && h ? `Subtotal <b>${rp(j * h)}</b>` : '';
            t += j * h;
          });
          $('#lT', d).textContent = rp(t); return t;
        };
        $$('input', d).forEach(i => i.addEventListener('input', calc));
        $$('[data-ls]', d).forEach(t => t.onclick = () => { const i = t.closest('.nst').querySelector('input'); i.value = Math.max(0, (Number(i.value) || 0) + Number(t.dataset.ls)) || ''; calc(); });
        calc();
        // daftar nama yang pernah diisi (semua tahun) -> popup kecil di bawah kolom
        const inp = $('#lN', d), box = $('#lNl', d); let names = [];
        try {
          const { data } = await sb.from(keluar ? 'luar_kelompok' : 'lk_masuk').select(keluar ? 'pembeli' : 'dari').limit(5000);
          const cnt = {}; (data || []).forEach(r => { const v = (r.pembeli || r.dari || '').trim(); if (v) cnt[v] = (cnt[v] || 0) + 1; });
          names = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b));
        } catch { }
        const show = () => {
          const q = inp.value.trim().toLowerCase(); const L = names.filter(x => !q || x.toLowerCase().includes(q)).slice(0, 8);
          if (!L.length || (L.length === 1 && L[0].toLowerCase() === q)) return box.classList.add('hide');
          box.innerHTML = L.map(x => `<div class="aci">${esc(x)}</div>`).join(''); box.classList.remove('hide');
          $$('.aci', box).forEach((e, i) => e.onmousedown = ev => { ev.preventDefault(); inp.value = L[i]; box.classList.add('hide'); });
        };
        inp.onfocus = show; inp.oninput = show; inp.onblur = () => setTimeout(() => box.classList.add('hide'), 150);
        $('#lS', d).onclick = async () => {
          if (!isAdmin()) return toast('Hanya admin');
          const nm = inp.value.trim(), id = ed ? rec[idk] : uid(), det = [];
          $$('[data-p]', d).forEach(c => {
            const pr = S.byId[c.dataset.p], b = Number(pr.berat_sak) || 50, j = Number($('[data-f=j]', c).value) || 0, h = Number($('[data-f=h]', c).value) || 0;
            if (j > 0) det.push({ id_produk: pr.id, nama_produk: pr.nama, jumlah: j * b, harga_satuan: h / b, subtotal: j * h, berat_sak: b });
          });
          if (!nm || !det.length) return toast('Isi nama dan jumlah');
          const tot = det.reduce((a, b) => a + b.subtotal, 0), tw = fromLocal($('#lTg', d).value) || new Date().toISOString();
          const hd = keluar ? { id_lk: id, tahun: S.tahun, kios_id: S.kios, tanggal_waktu: tw, pembeli: nm, total_harga: tot, keterangan: $('#lK', d).value || null } : { id_lkm: id, tahun: S.tahun, kios_id: S.kios, tanggal_waktu: tw, dari: nm, total_harga: tot, keterangan: $('#lK', d).value || null };
          let r;
          if (ed) {
            delete hd[idk]; delete hd.tahun; delete hd.kios_id;
            r = await sb.from(keluar ? 'luar_kelompok' : 'lk_masuk').update(hd).eq(idk, id); if (r.error) return toast(r.error.message);
            r = await sb.from(keluar ? 'detail_lk' : 'dlk_masuk').delete().eq(idk, id); if (r.error) return toast(r.error.message);
          } else { r = await sb.from(keluar ? 'luar_kelompok' : 'lk_masuk').insert(hd); if (r.error) return toast(r.error.message); }
          r = await sb.from(keluar ? 'detail_lk' : 'dlk_masuk').insert(det.map((x, i) => keluar ? { id_dlk: id + '-' + Date.now().toString(36) + i, tahun: ed ? rec.tahun : S.tahun, id_lk: id, pembeli: nm, ...x } : { id_dlkm: id + '-' + Date.now().toString(36) + i, tahun: ed ? rec.tahun : S.tahun, id_lkm: id, dari: nm, ...x }));
          if (r.error) return toast(r.error.message);
          toast('Tersimpan'); closeDrawer(); await boot(true);
        };
      }
    });
}

// ===== poktan =====
function poktan(el) {
  el.innerHTML = `<div class="bar"><h2>Poktan & kuota</h2></div><div class="grid g2">${perPoktan().map(o => `<div class="card"><div style="display:flex;justify-content:space-between"><b>${esc(o.nama)}</b><span class="mut sm">${o.niks.size} petani</span></div>
    ${KODE.filter(k => o.q[k] > 0).map(k => `<div class="pk c-${k}" style="margin-top:6px"><span class="pn"><i class="dot"></i>${NAMA[k]}</span>${lbar(o.q[k], o.in[k], o.rc[k], o.ak[k], k)}<span class="pt">kuota <b>${n(o.q[k])}</b> · input <b>${n(o.in[k])}</b> (${pct(o.in[k], o.q[k]).toFixed(1)}%) · rencana <b>${n(o.rc[k])}</b> · ambil <b>${n(o.ak[k])}</b> · sisa <b>${n(o.q[k] - o.in[k])}</b></span></div>`).join('')}</div>`).join('')}</div>`;
}

// ===== keuangan (rumus sheet Keu lama) =====
// ===== kas admin (kios koperasi / KDMP) =====
function hitungKas() {
  const b = k => berat(k), koli = Number(S.set.koli_per_sak) || 0;
  const ev = [];   // kejadian urut waktu: lot masuk (modal) & barang keluar (terjual)
  const nota = [];
  let wajib = 0, petani = 0, talang = 0, koliKeluar = 0, koliPetani = 0, sakKeluar = 0;
  for (const s of S.pen) {
    const h = hargaNota(s.no_pesanan), u = uangNota(s.in, s.rc, s.bayar_petani, h);
    if (!u.nilaiIn && !u.nilaiRc) continue;
    // setoran ke kasir = murni harga resmi i-pubers; koli dihitung terpisah
    wajib += u.nilaiIn; petani += u.petani; talang += u.talang; koliKeluar += u.koli * u.sakIn; koliPetani += u.koli * u.sakRc; sakKeluar += u.sakIn; nota.push({ s, u, h });
    const pos = Object.entries(u.milik).filter(([, v]) => v > 0), nilaiPos = pos.reduce((a, [k, v]) => a + v * h(k), 0);
    for (const [k, v] of Object.entries(u.milik)) {
      const kg = Math.abs(v), nilai = kg * h(k);   // barang lebih: modal = harga kasir; koli baru dibayar saat dibawa keluar
      if (v > 0) ev.push({ t: s.tanggal_waktu, k, kg, cost: nilai + (nilaiPos ? (Number(s.bayar_petani) || 0) * v * h(k) / nilaiPos : 0), src: 'nota', ref: s });
      else ev.push({ t: s.tanggal_waktu, k, kg: -kg, rev: nilai, src: 'petani', ref: s });
    }
  }
  // dibeli dari petani (dari nota): koli yang dikembalikan ke petani bukan modal — koli dibayar lagi saat dibawa keluar
  for (const r of S.kas) if (r.jenis === 'beli' && r.id_produk) { const k = S.byId[r.id_produk]?.kode; if (k) ev.push({ t: r.tanggal, k, kg: Number(r.jumlah) || 0, cost: (Number(r.nominal) || 0) - (r.no_pesanan ? (Number(r.koli) || 0) * (Number(r.jumlah) || 0) / b(k) : 0), src: 'beli', ref: r }); }
  const lkTgl = Object.fromEntries(S.lk.map(h => [h.id_lk, h]));
  for (const d of S.dlk) { const k = S.byId[d.id_produk]?.kode, hd = lkTgl[d.id_lk]; if (k && hd) ev.push({ t: hd.tanggal_waktu, k, kg: -(Number(d.jumlah) || 0), rev: Number(d.subtotal) || 0, src: 'luar', ref: hd }); }
  ev.sort((a, c) => tglWIB(a.t).localeCompare(tglWIB(c.t)) || ((c.kg > 0) - (a.kg > 0)) || String(a.t).localeCompare(String(c.t)));
  // FIFO per pupuk
  const lots = Object.fromEntries(KODE.map(k => [k, []])), jual = {}, kurang = []; let modal = 0, omzet = 0, hpp = 0, kurangStok = 0, koliLuar = 0, sakLuar = 0;
  for (const e of ev) {
    if (e.kg > 0) { lots[e.k].push({ kg: e.kg, cpk: e.cost / e.kg }); modal += e.cost; continue; }
    let need = -e.kg, c = 0;
    while (need > 1e-9 && lots[e.k].length) { const l = lots[e.k][0], q = Math.min(need, l.kg); c += q * l.cpk; l.kg -= q; need -= q; if (l.kg <= 1e-9) lots[e.k].shift(); }
    if (need > 1e-9) { kurangStok += need; kurang.push({ e, kg: need }); }
    omzet += e.rev; hpp += c;
    if (e.src === 'luar') { const kl = koli * -e.kg / b(e.k); koliLuar += kl; sakLuar += -e.kg / b(e.k); const j = jual[e.ref.id_lk] ||= { hd: e.ref, rev: 0, hpp: 0, koli: 0, kurang: 0 }; j.rev += e.rev; j.hpp += c; j.koli += kl; j.kurang += need; }
  }
  const stok = Object.fromEntries(KODE.map(k => [k, { kg: lots[k].reduce((a, l) => a + l.kg, 0), nilai: lots[k].reduce((a, l) => a + l.kg * l.cpk, 0) }]));
  const setor = S.kas.filter(r => r.jenis === 'setoran').reduce((a, r) => a + Number(r.nominal), 0);
  // rincian yang belum disetor: setoran menutup nota paling lama lebih dulu
  const rin = {}; let sisaSetor = setor, notaBelum = 0, sejak = null;
  for (const { s, h } of [...nota].sort((a, c) => String(a.s.tanggal_waktu).localeCompare(String(c.s.tanggal_waktu)))) {
    let ada = false;
    for (const k of KODE) {
      const kg = Number(s.in[k]) || 0, hk = h(k), v = kg * hk; if (!v) continue;
      const tutup = Math.min(sisaSetor, v); sisaSetor -= tutup; const blm = v - tutup; if (blm < 0.5) continue;
      const key = k + '|' + hk, o = rin[key] ||= { k, h: hk, kg: 0, nilai: 0 }; o.kg += blm / hk; o.nilai += blm; ada = true;
    }
    if (ada) { notaBelum++; sejak ||= s.tanggal_waktu; }
  }
  const biaya = S.kas.filter(r => r.jenis === 'biaya').reduce((a, r) => a + Number(r.nominal), 0);
  return { wajib, petani, talang, setor, sisa: wajib - setor, koliKeluar, koliPetani, sakKeluar, rin: Object.values(rin).sort((a, c) => KODE.indexOf(a.k) - KODE.indexOf(c.k)), notaBelum, sejak, modal, omzet, hpp, biaya, koliLuar, sakLuar, laba: omzet - hpp - koliLuar - biaya, stok, kurangStok, kurang, nota, jual: Object.values(jual).sort((a, c) => String(c.hd.tanggal_waktu).localeCompare(String(a.hd.tanggal_waktu))) };
}
// rincian uang yang belum disetor ke kasir, per pupuk: kg × harga = nilai
function rincianSetor(K) {
  if (!(K.sisa > 0.5) || !K.rin.length) return K.sisa < -0.5 ? `<div class="kas-rin sm">Setoran melebihi nilai i-pubers sebesar <b>${rp(-K.sisa)}</b>.</div>` : `<div class="kas-rin sm ok">Semua transaksi sudah disetor ke kasir.</div>`;
  const kg = v => n(Math.round(v * 100) / 100);
  return `<div class="kas-rin"><div class="sm mut">Rincian belum disetor · ${n(K.notaBelum)} nota sejak ${tgl(K.sejak)}</div>
    ${K.rin.map(o => `<div class="kas-rr c-${o.k}"><span><i class="dot"></i>${NAMA[o.k]} ${kg(o.kg)} kg × ${rp(o.h)}</span><b>${rp(o.nilai)}</b></div>`).join('')}
    <div class="kas-rr tot"><span>Total setor ke kasir</span><b>${rp(K.rin.reduce((a, o) => a + o.nilai, 0))}</b></div></div>`;
}
function kasAdmin(el) {
  const K = hitungKas(), adm = isAdmin();
  const sk = (kg, k) => n(Math.round(kg / berat(k) * 10) / 10);
  const box = (l, v, sub, cls = '') => `<div class="kas-b ${cls}"><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const man = S.kas.filter(r => r.jenis !== 'setoran').sort((a, c) => String(c.tanggal).localeCompare(String(a.tanggal)));
  const setoran = S.kas.filter(r => r.jenis === 'setoran').sort((a, c) => String(c.tanggal).localeCompare(String(a.tanggal)));
  const aksi = r => adm ? `<button class="btn xs2" data-kase="${r.id}" title="Ubah">${I.edit}</button><button class="btn xs2 bad" data-kasd="${r.id}" title="Hapus">${I.trash}</button>` : '';
  const lim = F.kasLim || 10;
  el.innerHTML = `<div class="bar"><h2 style="flex:1">Kas admin <span class="mut sm">${esc(namaKios(S.kios).split(' (')[0])} · ${S.tahun}</span></h2>
      ${adm ? `<button class="btn sm" id="kSet">${I.money} Catat setoran</button><button class="btn sm" id="kBeli">${I.plus} Barang admin lain</button><button class="btn sm" id="kBiaya">${I.plus} Biaya lain</button>` : ''}</div>
    <div class="kas-g">
      <div class="card"><h3>Uang koperasi (kasir)</h3>
        <div class="kas-row">${box('Wajib setor', rp(K.wajib), 'harga resmi i-pubers')}${box('Sudah disetor', rp(K.setor), setoran.length + ' kali')}${box(K.sisa > 0.5 ? 'Belum disetor' : K.sisa < -0.5 ? 'Lebih setor' : 'Belum disetor', rp(Math.abs(K.sisa)), '', K.sisa > 0.5 ? 'warn' : 'ok')}</div>
        ${rincianSetor(K)}
        ${(() => { const kl = Number(S.set.koli_per_sak) || 0, sakP = stokProduk().reduce((a, x) => a + (x.ambil + x.bi) / berat(x.k), 0);
          return `<div class="kas-koli"><b>Koli</b> <span class="mut sm">${rp(kl)}/sak saat barang dibawa keluar gudang · tidak disetor ke kasir</span>
            <div class="kas-rr"><span>Diambil petani ${n(Math.round(sakP * 10) / 10)} sak <small class="mut">(uang petani)</small></span><b>${rp(sakP * kl)}</b></div>
            ${K.sakLuar ? `<div class="kas-rr"><span>Barang admin dibawa keluar ${n(Math.round(K.sakLuar * 10) / 10)} sak <small class="mut">(penjualan luar, uang admin)</small></span><b>${rp(K.koliLuar)}</b></div>` : ''}
            <div class="kas-rr tot"><span>Total koli</span><b>${rp(sakP * kl + K.koliLuar)}</b></div></div>`; })()}
        <div class="mut sm" style="margin-top:6px">Dari petani ${rp(K.petani)} · ditalangi admin ${rp(K.talang)}</div></div>
      <div class="card"><h3>Uang admin</h3>
        <div class="kas-row">${box('Modal barang', rp(K.modal), 'barang lebih dari nota + dibeli dari petani')}${box('Penjualan luar', rp(K.omzet), 'modal ' + rp(K.hpp) + (K.koliLuar ? ' · koli ' + rp(K.koliLuar) : ''))}${box('Laba bersih', rp(K.laba), K.biaya ? 'setelah biaya ' + rp(K.biaya) : 'urut pembelian (FIFO)', K.laba >= 0 ? 'ok' : 'neg')}</div>
        <div class="kas-st">${KODE.filter(k => K.stok[k].kg > 0.01).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} <b>${sk(K.stok[k].kg, k)} sak</b> <small class="mut">modal ${rp(K.stok[k].nilai)}</small></span>`).join('') || '<span class="mut">Stok milik admin kosong</span>'}</div>
        ${K.kurangStok > 0.01 ? `<div class="nb warn sm"><b>Barang milik admin keluar melebihi stok milik admin</b> (modalnya dihitung 0):
          <ul style="margin:4px 0 0;padding-left:18px">${K.kurang.map(({ e, kg }) => `<li>${tgl(e.t)} · ${NAMA[e.k]} ${n(kg)} kg · ${e.src === 'luar' ? 'penjualan luar ' + esc(e.ref.pembeli || '') : 'nota ' + esc(e.ref.nama_petani) + ' (petani menerima lebih dari input)'}</li>`).join('')}</ul>
          <span class="mut">Bila memang ada barang lebih di gudang sebelumnya, catat lewat "Barang admin lain" dengan tanggal lebih awal.</span></div>` : ''}</div>
    </div>
    <div class="card"><div class="sec" style="margin-top:0"><h3>Per nota petani</h3><span class="mut sm">${K.nota.length} nota</span></div>
      <div class="tw"><table class="dn kas-t"><tr><th>Tanggal</th><th>Petani</th><th class="num">Petani bayar</th><th class="num">Setor kasir</th><th class="num">Talangan admin</th><th>Barang admin</th></tr>
      ${K.nota.slice(0, lim).map(({ s, u }) => `<tr><td>${tgl(s.tanggal_waktu)}<div class="mut sm">${esc(s.no_pesanan)}</div></td><td>${esc(s.nama_petani)}<div class="mut sm">${esc(s.komoditas || '')}</div></td><td class="num">${rp(u.petani)}</td><td class="num">${rp(u.nilaiIn)}</td><td class="num ${u.talang < 0 ? 'bad' : ''}">${rp(u.talang)}${s.bayar_petani ? `<div class="mut sm">termasuk ke petani ${rp(s.bayar_petani)}</div>` : ''}</td>
        <td class="sm">${Object.entries(u.milik).map(([k, v]) => `<span class="c-${k}"><i class="dot"></i>${v > 0 ? '+' : ''}${sk(v, k)}</span>`).join(' ') || '–'}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Belum ada penjualan</td></tr>'}</table></div>
      ${K.nota.length > lim ? `<div class="c" style="padding-top:8px"><button class="btn sm" id="kMore">Tampilkan semua (${K.nota.length})</button></div>` : ''}</div>
    <div class="kas-g">
      <div class="card"><h3>Setoran ke kasir</h3><div class="list">${setoran.map(r => `<div class="li" style="cursor:default"><div class="grow"><b>${rp(r.nominal)}</b><div class="mut sm">${tgl(r.tanggal)} ${jam(r.tanggal)}${r.keterangan ? ' · ' + esc(r.keterangan) : ''}</div></div>${aksi(r)}</div>`).join('') || '<span class="mut">Belum ada setoran</span>'}</div></div>
      <div class="card"><h3>Dibeli dari petani, barang lain & biaya</h3><div class="list">${man.map(r => { const k = S.byId[r.id_produk]?.kode; return `<div class="li" style="cursor:default"><div class="grow"><b>${r.jenis === 'beli' ? `<span class="c-${k}"><i class="dot"></i>${NAMA[k] || ''}</span> ${sk(r.jumlah, k)} sak` : 'Biaya'}</b> <span class="mut sm">${rp(r.nominal)}</span><div class="mut sm">${tgl(r.tanggal)}${r.jenis === 'beli' ? ` · kasir ${rp(r.harga_kasir)}/sak · koli ${rp(r.koli)}/sak${Number(r.biaya_lain) ? ' · lain ' + rp(r.biaya_lain) : ''}` : ''}${r.keterangan ? ' · ' + esc(r.keterangan) : ''}</div></div>${aksi(r)}</div>`; }).join('') || '<span class="mut">Belum ada</span>'}</div></div>
    </div>
    <div class="card"><div class="sec" style="margin-top:0"><h3>Penjualan luar & laba</h3><button class="btn sm" data-go="luar">Luar kelompok ›</button></div>
      <div class="list">${K.jual.map(j => `<div class="li" style="cursor:default"><div class="grow"><b>${esc(j.hd.pembeli || '-')}</b><div class="mut sm">${tgl(j.hd.tanggal_waktu)} · jual ${rp(j.rev)} · modal ${rp(j.hpp)}${j.koli ? ' · koli ' + rp(j.koli) : ''}${j.kurang > 0.01 ? ' <span class="bad">(stok admin kurang)</span>' : ''}</div></div><b class="${j.rev - j.hpp - j.koli >= 0 ? 'ok' : 'bad'}">${rp(j.rev - j.hpp - j.koli)}</b></div>`).join('') || '<span class="mut">Belum ada penjualan luar</span>'}</div></div>`;
  wireCommon(el);
  const m = $('#kMore'); if (m) m.onclick = () => { F.kasLim = 9999; kasAdmin(el); };
  if (adm) {
    $('#kSet').onclick = () => formKas('setoran', null, K);
    $('#kBeli').onclick = () => formKas('beli');
    $('#kBiaya').onclick = () => formKas('biaya');
    $$('[data-kase]', el).forEach(b => b.onclick = () => { const r = S.kas.find(x => x.id === b.dataset.kase); formKas(r.jenis, r, K); });
    $$('[data-kasd]', el).forEach(b => b.onclick = async () => { if (!confirm('Hapus catatan ini?')) return; const { error } = await sb.from('kas_admin').delete().eq('id', b.dataset.kasd); if (error) return toast(error.message); S.kas = S.kas.filter(x => x.id !== b.dataset.kasd); toast('Dihapus'); render(true); });
  }
}
function formKas(jenis, rec, K) {
  const r = rec || {}, ed = !!rec, koli = Number(S.set.koli_per_sak) || 0, st = stokProduk();
  const judul = { setoran: 'Setoran ke kasir', beli: 'Barang admin lain', biaya: 'Biaya lain' }[jenis];
  const k0 = S.byId[r.id_produk]?.kode || 'urea';
  const isi = jenis === 'beli' ? `<div class="nb sm">Hanya untuk barang milik admin yang <b>tidak</b> berasal dari nota (mis. sisa barang lebih sebelum aplikasi dipakai). Barang lebih dari nota (input − rencana) sudah otomatis jadi milik admin karena sudah disetor ke kasir. Petani menjual jatahnya? Isi di form penjualan bagian "Dibeli admin dari petani".</div>
    <div class="row2"><div class="fld"><label>Pupuk</label><select class="in" id="kP">${KODE.filter(k => S.byKode[k]).map(k => `<option value="${k}" ${k === k0 ? 'selected' : ''}>${NAMA[k]}</option>`).join('')}</select></div>
      <div class="fld"><label>Jumlah (sak)</label><input class="in" id="kJ" type="number" inputmode="decimal" min="0" value="${r.jumlah ? Math.round(r.jumlah / berat(k0) * 100) / 100 : ''}"></div></div>
    <div class="mut sm" id="kHint"></div>
    <div class="row2"><div class="fld"><label>Bayar ke kasir per sak</label><input class="in" id="kH" type="number" inputmode="numeric" value="${r.harga_kasir ?? ''}"></div>
      <div class="fld"><label>Koli per sak</label><input class="in" id="kK" type="number" inputmode="numeric" value="${r.koli ?? 0}"></div></div>
    <div class="fld"><label>Biaya lain total (mis. dibayar ke petani)</label><input class="in" id="kL" type="number" inputmode="numeric" value="${r.biaya_lain ?? ''}" placeholder="0"></div>
    <div class="card kop"><div class="kop-r big"><span>Modal</span><b id="kTot">Rp 0</b></div><div class="kop-s" id="kRin"></div></div>` : `
    <div class="fld"><label>Jumlah (Rp)</label><input class="in" id="kN" type="number" inputmode="numeric" value="${r.nominal ?? (jenis === 'setoran' && K && K.sisa > 0 ? Math.round(K.sisa) : '')}"></div>
    ${jenis === 'setoran' && K && !ed ? rincianSetor(K) : ''}`;
  openDrawer(`<div class="fld"><label>Tanggal & jam</label><input class="in" id="kT" type="datetime-local" value="${dtLocal(r.tanggal || new Date())}"></div>${isi}
    <div class="fld"><label>Keterangan</label><input class="in" id="kKet" value="${esc(r.keterangan || '')}" placeholder="opsional"></div>`,
    { title: (ed ? 'Ubah ' : '') + judul.toLowerCase().replace(/^./, c => c.toUpperCase()), footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="kOk">Simpan</button>', onOpen: d => {
      const hitung = () => {
        if (jenis !== 'beli') return Number($('#kN', d).value) || 0;
        const k = $('#kP', d).value, j = Number($('#kJ', d).value) || 0, h = Number($('#kH', d).value) || 0, kl = Number($('#kK', d).value) || 0, l = Number($('#kL', d).value) || 0;
        const tot = j * (h + kl) + l, x = st.find(o => o.k === k);
        $('#kTot', d).textContent = rp(tot);
        $('#kRin', d).textContent = `${n(j)} sak × (${rp(h)} + koli ${rp(kl)})${l ? ' + lain ' + rp(l) : ''}${j ? ' = ' + rp(j ? tot / j : 0) + '/sak' : ''}`;
        $('#kHint', d).innerHTML = x ? `Lebih/kurang gudang saat ini: <b>${n(Math.round(x.lebih / berat(k) * 10) / 10)} sak</b> · stok milik admin: ${n(Math.round((K || hitungKas()).stok[k].kg / berat(k) * 10) / 10)} sak` : '';
        return tot;
      };
      if (jenis === 'beli') {
        const setH = () => { if (!ed || $('#kP', d).dataset.ch) $('#kH', d).value = Math.round((Number(S.byKode[$('#kP', d).value]?.harga_jual) || 0) * berat($('#kP', d).value)); };
        if (!ed) setH(); $('#kP', d).onchange = () => { $('#kP', d).dataset.ch = 1; setH(); hitung(); };
      }
      $$('input', d).forEach(i => i.oninput = hitung); hitung();
      $('#kOk', d).onclick = async () => {
        const nom = hitung(); if (!(nom > 0)) return toast('Isi jumlahnya');
        const row = { jenis, tahun: S.tahun, kios_id: S.kios, tanggal: fromLocal($('#kT', d).value), nominal: nom, keterangan: $('#kKet', d).value || null };
        if (jenis === 'beli') { const k = $('#kP', d).value; Object.assign(row, { id_produk: S.byKode[k].id, jumlah: (Number($('#kJ', d).value) || 0) * berat(k), harga_kasir: Number($('#kH', d).value) || 0, koli: Number($('#kK', d).value) || 0, biaya_lain: Number($('#kL', d).value) || 0 }); }
        const q = ed ? sb.from('kas_admin').update(row).eq('id', r.id).select() : sb.from('kas_admin').insert(row).select();
        const { data, error } = await q; if (error) return toast(error.message);
        S.kas = [...S.kas.filter(x => x.id !== r.id), ...data]; toast('Tersimpan'); closeDrawer(); render(true);
      };
    } });
}

function keuangan(el) {
  if (isKoperasi()) return kasAdmin(el);
  const st = stokProduk(), s = S.set;
  const hsak = k => Number(s['harga_sak_' + k]) || 0;
  const tebus = st.reduce((a, x) => a + (Number(x.pr.stok_awal) + x.masuk + x.lkIn) * Number(x.pr.harga_beli_kg), 0);
  const tebusLuar = S.dlm.reduce((a, b) => a + Number(b.subtotal), 0);
  const jual = st.reduce((a, x) => a + ((x.ambil + x.bi) / berat(x.k)) * hsak(x.k), 0);
  const jualLuar = S.dlk.reduce((a, b) => a + Number(b.subtotal), 0);
  const lebih = jualLuar + jual - tebusLuar - tebus;
  const sisaGud = st.reduce((a, x) => a + x.fisik * Number(x.pr.harga_beli_kg), 0);
  el.innerHTML = `<div class="bar"><h2>Keuangan</h2></div><div class="grid g4">
    ${kpi('Penebusan (modal)', rp(tebus), I.truck, 'stok awal + masuk, x harga beli')}${kpi('Penebusan luar', rp(tebusLuar), I.out, 'barang masuk dari luar')}
    ${kpi('Penjualan', rp(jual), I.cart, 'pengambilan x harga per sak')}${kpi('Penjualan luar', rp(jualLuar), I.out)}
    ${kpi('Sisa lebih', rp(lebih), I.money, 'penjualan + luar − modal')}${kpi('Nilai sisa gudang', rp(sisaGud), I.box, 'stok gudang x harga beli')}${kpi('Total', rp(lebih + sisaGud), I.chart, 'sisa lebih + sisa gudang')}</div>
    <div class="sec"><h3>Total penjualan per hari (dari input)</h3></div><div class="card"><div class="tw"><table class="dn"><tr><th>Tanggal</th><th class="num">Transaksi</th><th class="num">Omzet</th></tr>
    ${Object.entries(S.pen.reduce((m, p) => { const k = tglWIB(p.tanggal_waktu); (m[k] ||= [0, 0]); m[k][0]++; m[k][1] += Number(p.total_harga); return m; }, {})).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 60).map(([k, v]) => `<tr><td>${tgl(k)}</td><td class="num">${v[0]}</td><td class="num">${rp(v[1])}</td></tr>`).join('')}</table></div></div>`;
}

// ===== lainnya (HP) =====
function lainnya(el) {
  el.innerHTML = `<div class="bar"><h2>Menu lain</h2></div><div class="grid g4">${MENU.filter(m => !BNAV.includes(m[0])).map(m => `<div class="card kpi click" data-go="${m[0]}"><div class="l"><span class="ic">${m[2]}</span>${m[1]}</div></div>`).join('')}
    <div class="card kpi click" id="mHit"><div class="l"><span class="ic">${I.calc}</span>Hitung cepat</div></div><div class="card kpi click" id="mOut"><div class="l"><span class="ic">${I.out}</span>Keluar</div></div></div>
    <div class="mut sm c" style="margin-top:14px">Aplikasi z26 · versi <b>${VERSI}</b> · ${VERSI_TGL}</div>`;
  wireCommon(el); $('#mHit').onclick = openHitung; $('#mOut').onclick = async () => { await sb.auth.signOut(); boot(); };
}

// ===== pengaturan =====
async function pengaturan(el) {
  const th = lsGet('theme', 'light'), ac = lsGet('accent', 'hijau');
  el.innerHTML = `<div class="bar"><h2>Pengaturan</h2></div><div class="pset">
  ${isAdmin() ? `<div class="card pw"><div class="sec" style="margin-top:0"><h3>Harga</h3><div class="seg" id="hUnit"><button data-u="kg">Per kg</button><button data-u="sak">Per sak</button></div></div><div id="hargaF"></div></div>` : ''}
  <div class="card"><h3>Tampilan & akun</h3>
    <div class="ps-r"><span class="mut sm">Tema</span><div class="seg">${[['light', 'Terang'], ['dark', 'Gelap']].map(([k, l]) => `<button class="${th === k ? 'on' : ''}" data-th="${k}">${l}</button>`).join('')}</div></div>
    <div class="ps-r"><span class="mut sm">Warna</span><div class="chips">${[['hijau', '#16a34a'], ['biru', '#2563eb'], ['oranye', '#ea580c']].map(([k, c]) => `<span class="chip ${ac === k ? 'on' : ''}" data-ac="${k}"><i class="dot" style="--c:${c}"></i>${k}</span>`).join('')}</div></div>
    <div class="ps-r"><span class="mut sm">${esc(S.user.email)} · ${esc(S.prof.role)}</span></div>
    <div class="ps-r"><input class="in" type="password" id="np" minlength="6" placeholder="Kata sandi baru"><button class="btn sm" id="npS">Ganti</button></div>
    ${standalone() ? '' : `<button class="btn sm" id="sInst" style="margin-top:6px">${I.install} Pasang aplikasi di perangkat ini</button>`}</div>
  ${isSuper() ? `<div class="card"><h3>Pengguna</h3><div id="usr" class="list"><span class="mut">Memuat…</span></div></div>
  <div class="card"><h3>Kelompok tani per kios</h3><p class="mut sm" style="margin-top:-4px">Kios yang melayani setiap kelompok tani. Riwayat sebelum tanggal pindah tetap di kios lama.</p><div id="pkk"></div></div>
  <div class="card"><details class="gx" style="margin:0;border:0;padding:0"><summary>Data lama (AppSheet)</summary>
    <p class="mut sm">Berkas: tanda tangan (Data_Images), BAST & nota penebusan. File dikenali otomatis dari namanya.</p><button class="btn sm" id="ibOpen">${I.upload} Impor berkas lama</button>
    <p class="mut sm" style="margin-top:10px">Data: file <b>import_z26.json</b> hasil migrasi. Aman diulang (tidak dobel).</p><input type="file" id="imp" accept=".json"><div id="impLog" class="sm mut" style="margin-top:8px;white-space:pre-line"></div></details></div>` : ''}
  </div>`;
  $$('[data-th]', el).forEach(c => c.onclick = () => { lsSet('theme', c.dataset.th); applyTheme(); pengaturan(el); });
  $$('[data-ac]', el).forEach(c => c.onclick = () => { lsSet('accent', c.dataset.ac); applyTheme(); pengaturan(el); });
  const si = $('#sInst'); if (si) si.onclick = pasang;
  const ib = $('#ibOpen'); if (ib) ib.onclick = openImporBerkas;
  $('#npS').onclick = async () => { const v = $('#np').value; if (v.length < 6) return toast('Minimal 6 karakter'); const { error } = await sb.auth.updateUser({ password: v }); toast(error ? error.message : 'Kata sandi diperbarui'); };
  if (isAdmin()) {
    // harga: disimpan apa adanya (jual & luar per kg, hitung cepat per sak); tampilan bisa per kg atau per sak
    const brt = k => Number(S.byKode[k]?.berat_sak) || 50;
    const kol = [['jual', 'Nota resmi', 'kg'], ['sak', 'Hitung cepat', 'sak'], ['luar', 'Luar klpk', 'kg']];
    const asli = (k, c) => c === 'jual' ? Number(S.byKode[k].harga_jual) || 0 : c === 'luar' ? Number(S.byKode[k].harga_luar) || 0 : Number(S.set['harga_sak_' + k]) || 0;
    const tampil = (k, c, u) => { const v = asli(k, c), dasar = kol.find(x => x[0] === c)[2]; return dasar === u ? v : u === 'sak' ? v * brt(k) : Math.round(v / brt(k) * 100) / 100; };
    const lain = [['koli_per_sak', 'Koli per sak (Rp)'], ['batas_stok_menipis', 'Batas stok menipis (kg)']];
    const nota = [['nama_kios', 'Nama kios'], ['kode_kios', 'Kode kios'], ['alamat_kios', 'Alamat'], ['judul_nota_1', 'Judul nota 1'], ['judul_nota_2', 'Judul nota 2']];
    const isi = () => {
      const u = lsGet('hUnit', 'kg');
      $$('#hUnit button').forEach(b => b.classList.toggle('on', b.dataset.u === u));
      $('#hargaF').innerHTML = `<div class="tw"><table class="dn ht"><tr><th>Pupuk</th>${kol.map(c => `<th class="num">${c[1]}<div class="mut">/${u}</div></th>`).join('')}</tr>
        ${KODE.filter(k => S.byKode[k]).map(k => `<tr class="c-${k}"><td><i class="dot"></i>${NAMA[k]}<div class="mut sm">${brt(k)} kg</div></td>${kol.map(([c]) => `<td><input class="in" type="number" inputmode="decimal" data-hk="${k}|${c}" data-u="${u}" value="${tampil(k, c, u)}"></td>`).join('')}</tr>`).join('')}</table></div>
        <div class="row2">${lain.map(([k, l]) => `<div class="fld"><label>${l}</label><input class="in" type="number" data-set="${k}" value="${esc(S.set[k] ?? '')}"></div>`).join('')}</div>
        <details class="gx"><summary>Identitas kios & judul nota</summary><div class="row2">${nota.map(([k, l]) => `<div class="fld"><label>${l}</label><input class="in" data-set="${k}" value="${esc(S.set[k] ?? '')}"></div>`).join('')}</div></details>
        <button class="btn pri" id="hS" style="margin-top:10px">Simpan</button>`;
      $('#hS').onclick = simpan;
    };
    const simpan = async () => {
      const ubah = {};
      for (const i of $$('[data-hk]')) {
        const [k, c] = i.dataset.hk.split('|'), u = i.dataset.u; if (String(tampil(k, c, u)) === i.value) continue;   // hanya yang diubah
        const dasar = kol.find(x => x[0] === c)[2], v = Number(i.value) || 0;
        const simpanV = dasar === u ? v : dasar === 'kg' ? Math.round(v / brt(k) * 100) / 100 : Math.round(v * brt(k));
        (ubah[k] ||= {})[c] = simpanV;
      }
      for (const [k, o] of Object.entries(ubah)) {
        const patch = {}; if ('jual' in o) patch.harga_jual = o.jual; if ('luar' in o) patch.harga_luar = o.luar;
        if (Object.keys(patch).length) { const { error } = await sb.from('produk_kios').upsert({ kios_id: S.kios, tahun: S.tahun, id_produk: S.byKode[k].id, ...patch }); if (error) return toast(error.message); }
        if ('sak' in o) await sb.from('pengaturan').upsert({ kios_id: S.kios, kunci: 'harga_sak_' + k, nilai: String(o.sak) });
      }
      for (const i of $$('[data-set]')) if ((S.set[i.dataset.set] ?? '') !== i.value) await sb.from('pengaturan').upsert({ kios_id: S.kios, kunci: i.dataset.set, nilai: i.value });
      toast('Tersimpan'); await boot(true);
    };
    $$('#hUnit button').forEach(b => b.onclick = () => { lsSet('hUnit', b.dataset.u); isi(); });
    isi();
  }
  if (isSuper()) { $('#imp').onchange = e => impor(e.target.files[0]); kelolaPoktanKios(); }
  if (isSuper()) {
    const { data } = await sb.from('profiles').select('*').order('created_at');
    const sel = (attr, id, opts, v) => `<select class="in sm-in" data-${attr}="${id}">${opts.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    $('#usr').innerHTML = (data || []).map(u => `<div class="usr ${u.status === 'pending' ? 'baru' : ''}"><div class="t"><b>${esc(u.nama || u.email)}</b>${u.super ? ' <span class="tag ok">admin utama</span>' : ''}${u.status === 'pending' ? ' <span class="tag warn">menunggu persetujuan</span>' : ''}<div class="mut sm">${esc(u.email)}</div></div>
      ${u.super ? '' : `<div class="usr-f">${sel('uk', u.id, [['', '— pilih kios —'], ...S.kiosList.map(k => [k.id, k.nama.split(' (')[0]])], u.kios_id || '')}${sel('r', u.id, [['karyawan', 'karyawan (lihat)'], ['owner', 'owner (lihat)'], ['admin', 'admin (kelola)']], u.role)}${sel('s', u.id, [['pending', 'menunggu'], ['approved', 'disetujui'], ['rejected', 'ditolak']], u.status)}
        <label class="sm usr-l"><input type="checkbox" data-ul="${u.id}" ${u.lihat_lain ? 'checked' : ''}> boleh melihat kios lain</label></div>`}</div>`).join('');
    const upd = async (id, patch) => { const { error } = await sb.from('profiles').update(patch).eq('id', id); toast(error ? error.message : 'Diperbarui'); };
    $$('[data-r]').forEach(s => s.onchange = () => upd(s.dataset.r, { role: s.value }));
    $$('[data-s]').forEach(s => s.onchange = () => { const u = data.find(x => x.id === s.dataset.s); if (s.value === 'approved' && !u.kios_id) { toast('Pilih kiosnya dulu'); s.value = u.status; return; } upd(s.dataset.s, { status: s.value, ...(s.value === 'approved' ? { approved_at: new Date().toISOString(), approved_by: S.user.id } : {}) }); u.status = s.value; });
    $$('[data-uk]').forEach(s => s.onchange = () => { data.find(x => x.id === s.dataset.uk).kios_id = s.value || null; upd(s.dataset.uk, { kios_id: s.value || null }); });
    $$('[data-ul]').forEach(c => c.onchange = () => upd(c.dataset.ul, { lihat_lain: c.checked }));
  }
}
async function impor(file) {
  if (!file) return; const log = $('#impLog'); const say = t => log.textContent += t + '\n'; log.textContent = '';
  const D = JSON.parse(await file.text());
  const order = [['poktan', 'id'], ['kuota_ipuber', 'id'], ['petani', 'id_data'], ['stok', 'id_stok'], ['penjualan', 'no_pesanan'], ['detail', 'id_detail'], ['diambil', 'id_diambil'], ['keluar_gudang', 'id_kg'], ['blum_foto', 'id_blmfoto'], ['luar_kelompok', 'id_lk'], ['detail_lk', 'id_dlk'], ['lk_masuk', 'id_lkm'], ['dlk_masuk', 'id_dlkm']];
  for (const p of D.produk_update || []) await sb.from('produk').update(p).eq('id', p.id);
  say('Produk diperbarui');
  for (const [t, pk] of order) {
    const rows = D[t] || []; let ok = 0;
    for (let i = 0; i < rows.length; i += 400) {
      const { error } = await sb.from(t).upsert(rows.slice(i, i + 400), { onConflict: pk });
      if (error) { say(`✗ ${t}: ${error.message}`); break; } ok += Math.min(400, rows.length - i);
    }
    say(`${ok === rows.length ? '✓' : '!'} ${t}: ${ok}/${rows.length}`);
  }
  say('Selesai. Memuat ulang…'); await boot(true);
}

// ===== mulai =====
let booting = false;
function tutupSplash() {
  const el = document.getElementById('splash'); if (!el || el.dataset.t) return; el.dataset.t = 1;
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, Math.max(0, 1300 - performance.now()));
}
async function boot(keep) {
  if (booting) return; booting = true;
  try {
    await loadProfile();
    if (!S.user) return loginScreen();
    if (!S.prof || S.prof.status !== 'approved') return pendingScreen();
    if (!keep || !$('#page')) { $('#root').innerHTML = '<div class="c mut" style="padding:40px">Memuat data…</div>'; }
    await loadAll();
    if (!$('#page')) {
      shell(); view = hashView();
      try { nav.scroll = JSON.parse(sessionStorage.getItem('z26scroll') || '{}'); } catch { }
      nav.eid = (history.state && history.state.id) || uid(); history.replaceState({ id: nav.eid }, '', '#/' + view);
    }
    render();
    if (nav.scroll[nav.eid]) restoreScroll(nav.scroll[nav.eid]);
  } catch (e) { console.error(e); $('#root').innerHTML = `<div class="c bad" style="padding:40px">Gagal memuat: ${esc(e.message)}<br><button class="btn" onclick="location.reload()">Coba lagi</button></div>`; }
  finally { booting = false; tutupSplash(); }
}
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_IN' && !S.loaded) boot(); if (ev === 'SIGNED_OUT') { S.loaded = false; boot(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
boot();
window.z26S = S;   // untuk pemeriksaan dari konsol

// ===== kelompok tani per kios (admin utama) =====
function kelolaPoktanKios() {
  const el = $('#pkk'); if (!el) return;
  const hari = tglWIB(new Date());
  const pok = [...new Set(S.pkAll.map(x => x.poktan))].sort();
  el.innerHTML = `<div class="list">${pok.map(p => {
    const rw = S.pkAll.filter(x => x.poktan === p).sort((a, b) => a.mulai.localeCompare(b.mulai));
    const now = rw.filter(x => x.mulai <= hari && (!x.sampai || x.sampai >= hari)).pop();
    return `<div class="li" style="cursor:default"><div class="grow"><b>${esc(p)}</b> <span class="tag ${now?.kios_id === 'misfalah' ? 'ok' : 'warn'}">${esc(namaKios(now?.kios_id).split(' (')[0] || '—')}</span>
      <div class="mut sm">${rw.map(x => `${esc(namaKios(x.kios_id).split(' (')[0])}: ${x.mulai <= '2000-01-01' ? 'awal' : tgl(x.mulai + 'T12:00:00+07:00')} – ${x.sampai ? tgl(x.sampai + 'T12:00:00+07:00') : 'sekarang'}`).join(' · ')}</div></div>
      <button class="btn sm" data-pkp="${esc(p)}">Pindahkan</button></div>`; }).join('')}</div>`;
  $$('[data-pkp]', el).forEach(b => b.onclick = () => {
    const p = b.dataset.pkp, cur = S.pkAll.filter(x => x.poktan === p && !x.sampai).pop();
    openDrawer(`<p>Pindahkan <b>${esc(p)}</b> dari <b>${esc(namaKios(cur?.kios_id))}</b> ke:</p>
      <div class="row2"><div class="fld"><label>Kios baru</label><select class="in" id="pkK">${S.kiosList.filter(k => k.id !== cur?.kios_id).map(k => `<option value="${k.id}">${esc(k.nama)}</option>`).join('')}</select></div>
      <div class="fld"><label>Mulai tanggal</label><input class="in" type="date" id="pkT" value="${hari}"></div></div>
      <p class="mut sm">Nota & pengambilan sebelum tanggal ini tetap tercatat di kios lama (titipan tetap diambil di sana). Sisa kuota petani dilayani kios baru.</p>`,
      { title: 'Pindah kios', footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="pkOk">Pindahkan</button>', onOpen: d => {
        $('#pkOk', d).onclick = async () => {
          const k = $('#pkK', d).value, t = $('#pkT', d).value; if (!t) return toast('Isi tanggal');
          const kemarin = new Date(new Date(t + 'T12:00:00Z').getTime() - 864e5).toISOString().slice(0, 10);
          if (cur) { const { error } = await sb.from('poktan_kios').update({ sampai: kemarin }).eq('id', cur.id); if (error) return toast(error.message); }
          const { error } = await sb.from('poktan_kios').insert({ poktan: p, kios_id: k, mulai: t }); if (error) return toast(error.message);
          toast('Dipindahkan'); closeDrawer(); await boot(true);
        };
      } });
  });
}

// ===== tahun baru / tahun sebelumnya =====
function openTahunBaru() {
  if (!isAdmin()) return toast('Hanya admin');
  // tiap kios ditutup sendiri: bila tahun terakhir sudah dibuka kios lain tetapi kios ini belum menutup tahun sebelumnya, tutup tahun sebelumnya
  const mx = Math.max(...S.tahunList), blmTutup = S.tahunList.includes(mx - 1) && !S.set['tutup_tahun_' + (mx - 1)];
  const dari = blmTutup && (S.tahun === mx - 1 || !S.petani.length) ? mx - 1 : mx, ke = dari + 1, kn = namaKios(S.kios);
  openDrawer(`<p>Tutup tahun <b>${dari}</b> dan buka tahun <b>${ke}</b> untuk <b>${esc(kn)}</b>.</p>
    <ul class="sm" style="padding-left:18px;margin:6px 0 10px">
      <li>Petani & kuota disalin ke ${ke} (kuota sama, bisa diubah). DPT dikosongkan.</li>
      <li>Sisa kuota ${dari} yang belum diinput <b>hangus</b>.</li>
      <li>Yang sudah diinput tapi belum diambil petani menjadi <b>milik kios</b>.</li>
      <li>Stok awal ${ke}: gudang = stok fisik akhir ${dari}, i-pubers = stok i-pubers akhir ${dari}.</li></ul>
    <div id="tbPrev" class="card"><span class="mut">Menghitung ringkasan…</span></div>`,
    {
      title: 'Tutup tahun & buka tahun baru', footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="tGo" disabled>Jalankan</button>', onOpen: async d => {
        const run = jalan => sb.rpc('buka_tahun', { p_kios: S.kios, p_dari: dari, p_ke: ke, p_jalan: jalan });
        const { data: r, error } = await run(false);
        if (error) { $('#tbPrev', d).innerHTML = `<span class="bad">${esc(error.message)}</span>`; return; }
        const kg2 = (o, k) => `${n(sak(o || 0, berat(k)))} sak`;
        const ti = KODE.filter(k => r.titipan_kg?.[k] > 0).map(k => `${NAMA[k]} ${kg2(r.titipan_kg[k], k)}`).join(', ');
        $('#tbPrev', d).innerHTML = `${r.sudah_ditutup ? `<div class="nb warn">Tahun ${dari} di kios ini sudah pernah ditutup (${tglJam(r.sudah_ditutup)}). Menjalankan lagi hanya melengkapi yang belum.</div>` : ''}
          <div class="gal"><span>Petani disalin ke ${ke}</span><b>${n(r.petani)}</b><em>data</em></div>
          <div class="gal"><span>Titipan jadi milik kios<small>${r.nota_titipan} nota</small></span><b>${ti || '–'}</b><em></em></div>
          ${KODE.map(k => `<div class="gal"><span>Stok awal ${NAMA[k]}<small>i-pubers ${kg2(r.stok?.[k]?.sistem, k)}</small></span><b>${kg2(r.stok?.[k]?.fisik, k)}</b><em>gudang</em></div>`).join('')}`;
        const b = $('#tGo', d); b.disabled = false;
        b.onclick = async () => {
          if (!confirm(`Tutup tahun ${dari} untuk ${kn}? Titipan menjadi milik kios dan tidak bisa dibatalkan dari aplikasi.`)) return;
          b.disabled = true; const { data: h, error } = await run(true);
          if (error) { b.disabled = false; return toast('Gagal: ' + error.message); }
          toast(`Tahun ${ke} dibuka · ${h.petani_disalin} petani disalin`);
          S.tahun = ke; lsSet('tahun', ke); closeDrawer(); await boot(true);
        };
      }
    });
}
