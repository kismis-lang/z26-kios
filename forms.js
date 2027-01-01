import { $, $$, esc, n, rp, KODE, NAMA, tglJam, jam, ini, uid, toast, I, sak, kgsak, dtLocal, fromLocal, lsGet, lsSet, LOGO_MONO } from './util.js';
import { sb, S, reloadTx, isMgr, isAdmin, sum, z, isKoperasi, uangNota, ptDari, PT_BULAN, sisaPt, ptBawaan, batasPt, rincianBatasPt, tambahSak } from './data.js';
// metode penyaluran sesuai pilihan di i-Pubers
export const METODE = ['Langsung', 'Diwakilkan keluarga', 'Diwakilkan petani penggarap', 'Petani meninggal (ahli waris)'];
export const metodeDari = t => /keluarga/i.test(t) ? METODE[1] : /penggarap|kuasa/i.test(t) ? METODE[2] : /waris|meninggal/i.test(t) ? METODE[3] : /langsung/i.test(t) ? METODE[0] : null;
const KET_K = { urea: 'urea', phonska: 'phonska', organik: 'organik', za: 'za' };
import { hooks, openDrawer, closeDrawer, pickerHtml, wirePicker, ringkasPetani, berat } from './ui.js';
import { berkasHtml, wireBerkas, ttdUrl } from './berkas.js';

const done = async () => { await reloadTx(); hooks.refresh(); };

// ===== no. pesanan otomatis (rumus: prefix tetap + 1 karakter sesi + 5 karakter hitung basis-36) =====
const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const fromB36 = t => [...t.toUpperCase()].reduce((a, c) => a * 36 + Math.max(0, B36.indexOf(c)), 0);
const toB36 = (v, len = 5) => { let t = ''; do { t = B36[v % 36] + t; v = Math.floor(v / 36); } while (v > 0); return t.padStart(len, '0').slice(-len); };
const NO_RE = /^(.*\\)([0-9A-Za-z])([0-9A-Za-z]{5})$/;
export function nextNo() {
  let pref = '', max = -1;
  for (const s of S.pen) { const m = NO_RE.exec(s.no_pesanan); if (!m) continue; if (!pref) pref = m[1] + m[2]; max = Math.max(max, fromB36(m[3])); }
  const saved = lsGet('noPref', ''); if (saved) pref = saved;
  if (!pref) return '';
  let v = max + 1, no; do { no = pref + toB36(v++); } while (S.sale[no]);
  return no;
}

// ===== baca screenshot transaksi aplikasi resmi (OCR di peramban, tanpa kirim data ke mana pun) =====
let tessP;
const loadTess = () => tessP ||= new Promise((res, rej) => {
  if (window.Tesseract) return res(window.Tesseract);
  const el = document.createElement('script'); el.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  el.onload = () => res(window.Tesseract); el.onerror = () => { tessP = null; rej(new Error('Gagal memuat pembaca gambar (cek koneksi)')); }; document.head.appendChild(el);
});
const BLN3 = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, jun: 6, jul: 7, agu: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const AMB = { 0: '[0O]', O: '[0O]', 1: '[1Il|]', I: '[1Il|]', L: '[1Il|]', '|': '[1Il|]', 5: '[5S]', S: '[5S]', 8: '[8B]', B: '[8B]', 2: '[2Z]', Z: '[2Z]' };
const canon = t => [...String(t).toUpperCase()].map(c => ({ O: '0', I: '1', L: '1', '|': '1', S: '5', B: '8', Z: '2' }[c] || c)).join('');
export function parseShot(text, hint) {
  const t = text.replace(/\r/g, ''), r = { items: {} };
  // no. pesanan: awalan (6 huruf/angka) + pemisah "\" + 6 karakter (sesi + hitung)
  const pre = ((hint || '').split('\\')[0] || '').toUpperCase();
  let m = null;
  if (pre.length >= 4) m = new RegExp('(?:' + [...pre].map(c => AMB[c] || c).join('') + ')\\s*[^0-9A-Za-z\\s]{0,3}\\s*([0-9A-Za-z]{6})', 'i').exec(t);
  if (!m) m = /S[0-9A-Z]{5}\s*[^0-9A-Z\s]{0,3}\s*([0-9A-Z]{6})/i.exec(t);
  if (m) r.no = ((pre.length >= 4 ? pre : m[0].slice(0, 6).toUpperCase()) + '\\' + m[1].toUpperCase());
  const nik = /\b(\d{16})\b/.exec(t.replace(/(\d)\s(?=\d{4}\b)/g, '$1')); if (nik) r.nik = nik[1];
  const dm = /(\d{1,2})\s+([A-Za-z]{3,10})\s+(20\d{2})/.exec(t);
  if (dm && BLN3[dm[2].slice(0, 3).toLowerCase()]) {
    const before = t.slice(Math.max(0, dm.index - 16), dm.index), tm = /(\d{1,2})\s*[.:]\s*(\d{2})\D*$/.exec(before);
    r.tgl = `${dm[3]}-${String(BLN3[dm[2].slice(0, 3).toLowerCase()]).padStart(2, '0')}-${dm[1].padStart(2, '0')}T${tm ? tm[1].padStart(2, '0') + ':' + tm[2] : '08:00'}`;
  }
  r.langsung = /petani\s*langsung/i.test(t);
  const kom = /(jagung|padi|tebu)/i.exec(t.slice(t.search(/komoditas/i) >= 0 ? t.search(/komoditas/i) : 0)); if (kom) r.kom = kom[1].toLowerCase();
  const prodRe = { urea: /urea/i, phonska: /phonska|npk/i, organik: /organik/i, za: /\bZA\b/ };
  const from = Math.max(0, t.search(/produk/i));
  for (const k of KODE) { const i = t.slice(from).search(prodRe[k]); if (i < 0) continue; const seg = t.slice(from + i, from + i + 90); const q = /(\d[\d.,]*)\s*kg/i.exec(seg); if (q) r.items[k] = Number(q[1].replace(/[.,]/g, '')) || 0; }
  return r;
}
// baca dengan AI (Cloudflare Workers AI) — lebih akurat; bila gagal, pakai pembaca di peramban (Tesseract)
const SCAN_AI = 'https://z26-scan.kismis-z26.workers.dev';
async function kecilkan(file, maxW = 1000) {
  const img = await createImageBitmap(file); const sc = Math.min(1, maxW / img.width);
  const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85);
}
const kodeProduk = nm => { const t = String(nm || '').toLowerCase(); return /urea/.test(t) ? 'urea' : /phonska|npk/.test(t) ? 'phonska' : /organik/.test(t) ? 'organik' : /\bza\b|amonium|ammonium/.test(t) ? 'za' : null; };
async function scanAI(file, onStatus) {
  onStatus('Menyiapkan gambar…'); const gambar = await kecilkan(file);
  const { data: { session } } = await sb.auth.getSession(); if (!session) throw new Error('Belum login');
  onStatus('AI sedang membaca…');
  const res = await fetch(SCAN_AI, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ gambar }) });
  const j = await res.json().catch(() => ({})); if (!res.ok || !j.data) throw new Error(j.error || 'AI tidak menjawab');
  const d = j.data, r = { items: {}, ai: j.model };
  const no = String(d.no_pesanan || '').trim().replace(/^#/, '').replace(/\s+/g, '').replace(/\//g, '\\'); if (/^[0-9A-Za-z]{4,8}\\[0-9A-Za-z]{4,8}$/.test(no)) r.no = no.toUpperCase();
  const nik = String(d.nik || '').replace(/\D/g, ''); if (nik.length === 16) r.nik = nik;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d.tanggal || '')) r.tgl = d.tanggal + 'T' + (/^\d{1,2}[:.]\d{2}$/.test(d.jam || '') ? d.jam.replace('.', ':').padStart(5, '0') : '08:00');
  r.langsung = /langsung/i.test(d.metode || '');
  r.metode = metodeDari(d.metode || d.jenis || '');
  const kom = /(jagung|padi|tebu)/i.exec(d.komoditas || ''); if (kom) r.kom = kom[1].toLowerCase();
  const pt = Number(d.periode) || Number((/(?:MT|PT|periode tanam)\s*(\d)/i.exec(d.komoditas || '') || [])[1]); if (pt >= 1 && pt <= 3) r.pt = pt;
  for (const p of d.produk || []) { const k = kodeProduk(p.nama), kg = Number(String(p.kg ?? '').replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.')); if (k && kg > 0) r.items[k] = (r.items[k] || 0) + kg; }
  r.nama = d.nama || ''; r.total = Number(d.total) || 0;
  return r;
}
export async function scanShot(file, onStatus) {
  let r;
  try { r = await scanAI(file, onStatus); }
  catch (e) {
    onStatus('AI gagal (' + e.message + '), memakai pembaca biasa…');
    const T = await loadTess(); const w = await T.createWorker('eng');
    try { const { data } = await w.recognize(file); const hint = lsGet('noPref', '') || (S.pen.find(x => NO_RE.test(x.no_pesanan)) || {}).no_pesanan || ''; r = parseShot(data.text || '', hint); r.raw = data.text; }
    finally { await w.terminate(); }
  }
  if (r.no) { const pred = nextNo(); if (pred && canon(pred) === canon(r.no)) r.no = pred; } // samakan huruf O/0, I/1 yang sering tertukar
  return r;
}

// pindahkan status buka/tutup daftar riwayat ke nomor baru
const F_OPEN_RENAME = (a, b) => { try { const o = hooks.fOpen; if (!o) return; for (const k of [...o]) if (k.endsWith(':' + a)) { o.delete(k); o.add(k.slice(0, k.length - a.length) + b); } } catch { } };
// tombol panah naik/turun: +/- 1 sak (berat sak produk)
const STP = '<span class="stp"><button type="button" class="btn" data-st="1" tabindex="-1" aria-label="Tambah 1 sak">▲</button><button type="button" class="btn" data-st="-1" tabindex="-1" aria-label="Kurangi 1 sak">▼</button></span>';
document.addEventListener('click', e => {
  const b = e.target.closest('[data-st]'); if (!b) return;
  const w = b.closest('.nst'), i = w && $('input', w); if (!i) return;
  const k = b.closest('[data-k],[data-pk]'); const kode = k?.dataset.k || k?.dataset.pk;
  const step = Number(S.byKode[kode]?.berat_sak) || 50;
  i.value = Math.max(0, (Number(i.value) || 0) + step * Number(b.dataset.st)) || '';
  i.dispatchEvent(new Event('input', { bubbles: true }));
});

// ===== tambah / ubah penjualan =====
export function openJual(rec, edit) {
  if (!isAdmin()) return toast('Hanya admin yang bisa menambah / mengubah data');
  let cur = rec || null, pend = null, picks = null;
  const sale = edit || null;
  const prods = () => KODE.map(k => S.byKode[k]).filter(k => k && cur && (cur.q[k.kode] > 0 || cur.in[k.kode] > 0 || (sale && (sale.in[k.kode] || sale.rc[k.kode]))));
  const scanBar = `<div class="bar"><label class="btn sm" style="cursor:pointer">${I.camera} Scan screenshot transaksi<input type="file" accept="image/*" id="jScan" hidden></label><span class="sm mut" id="jScanSt"></span></div>`;
  const sisaK = k => cur.q[k] + (cur.pt ? tambahSak(cur, k).reduce((a, v) => a + v, 0) : 0) - cur.in[k] + (sale ? sale.in[k] : 0);   // termasuk tambahan genap 1 sak
  const bfPicks = () => S.bfK.filter(x => x.id_data === cur.id_data).map(x => ({ tgl: dtLocal(x.tanggal_waktu), bf: true, am: Object.fromEntries(KODE.map(k => [k, +x[k] || 0])) }));
  const initPicks = () => {
    if (picks) return;
    if (sale) picks = sale.picks.map(x => ({ tgl: dtLocal(x.tanggal_waktu), am: Object.fromEntries(KODE.map(k => [k, +x[k] || 0])) }));
    else picks = sum(cur.bi) > 0 ? bfPicks() : [];
  };
  // KDMP: petani menjual jatahnya (dari rencana) ke admin → jadi barang milik admin (modal)
  const bbLama = sale ? S.kas.filter(r => r.jenis === 'beli' && r.no_pesanan === sale.no_pesanan) : [];
  const bb0 = {}; let bbT0 = 20000;
  bbLama.forEach(r => { const k = S.byId[r.id_produk]?.kode; if (k) { bb0[k] = (bb0[k] || 0) + Number(r.jumlah); const sk = Number(r.jumlah) / berat(k); if (sk) bbT0 = Math.round(Number(r.biaya_lain) / sk); } });
  const bbHtml = () => `<div class="card js" id="jBb" style="margin-bottom:8px;padding:9px"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>Dibeli admin dari petani</b><button class="btn sm" id="qBb">= rencana</button></div>
    <div class="mut sm" style="margin-bottom:3px">Bila petani menjual jatahnya ke admin. Rencana tetap tercatat; admin membayar petani harga resmi + koli + tambahan per sak. Barangnya <b>tidak dicatat di pengambilan</b> — tetap di gudang sebagai milik admin, keluar lewat Penjualan luar.</div>
    ${prods().map(p => `<div class="jr c-${p.kode}" data-bbk="${p.kode}"><span class="jn"><i class="dot"></i>${NAMA[p.kode]}</span><span class="nst"><input class="in" type="number" inputmode="decimal" min="0" data-f="bb" value="${bb0[p.kode] || ''}">${STP}</span><span class="jk mut sm" data-i="bb"></span></div>`).join('')}
    <div class="fld" style="margin-top:6px"><label>Tambahan ke petani per sak (Rp)</label><input class="in" id="jBbT" type="number" inputmode="numeric" min="0" value="${bbT0}"></div>
    <div class="sm" id="jBbS"></div></div>`;
  const bbBaca = d => { const o = {}; $$('[data-bbk]', d).forEach(r => { const v = Number($('[data-f=bb]', r).value) || 0; if (v > 0) o[r.dataset.bbk] = v; }); return o; };
  const bbHitung = d => {
    const kl = Number(S.set.koli_per_sak) || 0, t = Number($('#jBbT', d)?.value) || 0, o = bbBaca(d), rows = [];
    for (const [k, kg] of Object.entries(o)) { const h = Number(S.byKode[k]?.harga_jual) || 0, sk = kg / berat(k); rows.push({ k, kg, sk, hSak: Math.round(h * berat(k)), pupuk: kg * h, koli: kl * sk, tambah: t * sk, nominal: kg * h + kl * sk + t * sk }); }
    return { rows, kl, t, total: rows.reduce((a, r) => a + r.nominal, 0) };
  };
  // pilihan periode tanam + sisa alokasi per periode (satu transaksi, satu periode)
  const ptHtml = pt0 => `<div class="card pt-box" style="margin:8px 0;padding:9px"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>Periode tanam</b>
    ${[1, 2, 3].map(pt => { const s = sisaPt(cur, pt, sale), tot = cur.pt ? KODE.reduce((a, k) => a + (cur.pt[k][pt - 1] || 0), 0) : 0; return `<label class="chip pt-c ${+pt0 === pt ? 'on' : ''} ${tot ? '' : 'mut'}"><input type="radio" name="jPt" value="${pt}" ${+pt0 === pt ? 'checked' : ''} hidden>PT ${pt} <small>${PT_BULAN[pt]}</small></label>`; }).join('')}</div>
    <div class="sm" id="jPtS" style="margin-top:5px"></div><div class="sm" id="jPtW"></div></div>`;
  const ptPilih = d => Number($('[name=jPt]:checked', d)?.value) || 0;
  const pkHtml = (pk, i) => `<div class="pkb" data-pi="${i}"${pk.bf ? ' data-bf="1"' : ''}><div class="pkh"><input class="in" type="datetime-local" data-f="tgl" value="${pk.tgl}"${pk.auto ? ' data-auto="1"' : ''}>${pk.bf ? '<span class="tag bad">sebelum input</span>' : ''}<button class="btn xs bad" data-delpk title="Hapus pengambilan ini">${I.trash}</button></div>
    ${prods().map(p => `<div class="jr c-${p.kode}" data-pk="${p.kode}"><span class="jn"><i class="dot"></i>${NAMA[p.kode]}</span><span class="nst"><input class="in" type="number" inputmode="decimal" min="0" data-f="am" value="${pk.am[p.kode] || ''}">${STP}</span><span class="jk mut sm" data-i="am"></span></div>`).join('')}</div>`;
  const body = () => {
    if (!cur) return `${sale ? '' : scanBar}<div class="fld"><label>Petani</label>${pickerHtml('jPk')}</div><p class="mut sm">Pilih petani dulu (atau scan screenshot). Satu NIK bisa punya beberapa data (komoditas / poktan); pilih yang sesuai.</p>`;
    initPicks();
    const bi = sum(cur.bi), P = prods();
    const row = (p, f, val, extra = '') => `<div class="jr c-${p.kode}" data-k="${p.kode}"><span class="jn"><i class="dot"></i>${NAMA[p.kode]}</span><span class="nst"><input class="in" type="number" inputmode="decimal" min="0" data-f="${f}" value="${val}">${STP}</span>${extra}<span class="jk mut sm" data-i="${f}"></span></div>`;
    const sec = (no, jud, sub, btn, rows) => `<div class="card js" style="margin-bottom:8px;padding:9px"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>${no}. ${jud}</b>${btn}</div><div class="mut sm" style="margin-bottom:3px">${sub}</div>${rows}</div>`;
    return `${ringkasPetani(cur)}${sale ? '' : scanBar}
    <div class="row2"><div class="fld"><label>No. pesanan ${sale ? '(boleh diganti, harus unik)' : '(otomatis, boleh diubah)'}</label><input class="in b" id="jNo" placeholder="mis. S0CFJ1\\7002OW" value="${esc(sale?.no_pesanan || pend?.no || nextNo())}" autocomplete="off"></div>
    <div class="fld"><label>Tanggal & jam transaksi</label><input class="in" id="jTg" type="datetime-local" value="${pend?.tgl || dtLocal(sale?.tanggal_waktu || new Date())}"></div></div>
    <div class="fld"><label>Metode penyaluran</label><select class="in" id="jMt">${METODE.map(m => `<option ${(sale?.metode || pend?.metode || 'Langsung') === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    ${cur.pt ? ptHtml(sale?.periode || pend?.pt || ptBawaan(cur, pend?.tgl || sale?.tanggal_waktu || new Date(), sale)) : ''}
    ${bi > 0 ? `<label class="card" style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;padding:9px"><input type="checkbox" id="jBi" ${picks.some(x => x.bf) ? 'checked' : ''}><span><b>Sudah mengambil sebelum diinput</b><br><span class="sm">${KODE.filter(k => cur.bi[k] > 0).map(k => `${NAMA[k]} ${n(cur.bi[k])} kg`).join(' · ')} — dimasukkan sebagai pengambilan (sesuai tanggal catatannya). Kalau jumlahnya dikurangi, sisanya tetap tercatat sebagai Belum input.</span></span></label>` : ''}
    ${P.length ? `${sec(1, 'Input (aplikasi resmi)', 'Jumlah yang diinput di aplikasi pupuk resmi. Mengurangi stok resmi dan kuota.', '', P.map(p => row(p, 'inp', sale ? sale.in[p.kode] || '' : (pend?.items?.[p.kode] || ''), `<button class="btn sm" data-q="sisa" title="Isi sisa kuota">Sisa</button>`)).join(''))}
    ${sec(2, 'Rencana diberikan ke petani', 'Yang akan diberikan ke petani. Selisih dengan input menjadi milik kios (boleh lebih / kurang / ditukar). Tidak mengurangi stok resmi.', '<button class="btn sm" id="qRc">= input</button>', P.map(p => row(p, 'rc', sale ? sale.rc[p.kode] || '' : '')).join('') + '<div class="sm" id="jKios" style="margin-top:4px"></div>')}
    ${sec(3, 'Diambil', 'Boleh lebih dari satu pengambilan dengan tanggal berbeda: sebelum input, saat transaksi, atau sesudahnya. Mengurangi stok gudang; total tidak boleh melebihi rencana.', '<button class="btn sm" id="qAddPk">+ Pengambilan</button>', `<div id="jPks">${picks.map(pkHtml).join('')}</div><div class="sm" id="jAmSum" style="margin-top:4px"></div>`)}` : '<p class="mut">Petani ini belum punya kuota.</p>'}
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:9px"><span class="mut">Total harga (dari input)</span><b style="font-size:17px" id="jTot">Rp 0</b></div>
    ${isKoperasi() ? `<div class="card kop" id="jKop"></div>
    ${bbHtml()}` : ''}
    <div class="fld"><label>Keterangan</label><input class="in" id="jKet" placeholder="opsional" value="${esc(sale?.keterangan || '')}"></div>
    `;
  };
  const val = (d, k, f) => Number($(`[data-k=${k}] [data-f=${f}]`, d)?.value) || 0;
  const readPicks = d => $$('.pkb', d).map(b => ({ tgl: $('[data-f=tgl]', b).value, bf: b.dataset.bf === '1', auto: !!$('[data-f=tgl]', b).dataset.auto, am: Object.fromEntries(KODE.map(k => [k, Number($(`[data-pk=${k}] [data-f=am]`, b)?.value) || 0])) }));
  const wire = () => {
    const d = $('#drawer');
    const sc = $('#jScan', d);
    if (sc) sc.onchange = async e => {
      const f = e.target.files[0]; if (!f) return; const st = $('#jScanSt', d);
      try {
        const r = await scanShot(f, t => st.textContent = t); if (!r.no && !r.nik && !Object.keys(r.items).length) { st.textContent = 'Tidak ada data terbaca. Coba screenshot yang lebih jelas.'; return; }
        pend = r; picks = null;
        if (!cur && r.nik) {
          const c = (S.byNik[r.nik] || []);
          cur = (r.kom && c.find(x => (x.komoditas || '').toLowerCase().includes(r.kom))) || (c.length === 1 ? c[0] : null);
        }
        if (cur) { initPicks(); if (r.langsung && !picks.length) picks.push({ tgl: r.tgl || dtLocal(), auto: true, am: Object.fromEntries(KODE.map(k => [k, r.items[k] || 0])) }); }
        render();
        const s2 = $('#jScanSt', $('#drawer')); if (s2) s2.textContent = cur ? `${r.ai ? 'Dibaca AI' : 'Terbaca'}${r.no ? ': ' + r.no : ''}. Periksa lagi sebelum menyimpan.` : 'Petani dengan NIK ' + (r.nik || '?') + ' belum ditemukan / pilih manual.';
      } catch (er) { st.textContent = er.message; }
    };
    if (!cur) return wirePicker(d, 'jPk', p => { cur = p; picks = null; render(); });
    const calc = () => {
      let tot = 0; const kios = [], am = [];
      const ptB = $('#jPtS', d); if (ptB) {
        const pt = ptPilih(d), sp = sisaPt(cur, pt, sale), now = ptDari(fromLocal($('#jTg', d).value)), warn = [];
        $$('.pt-c', d).forEach(c => c.classList.toggle('on', $('input', c).checked));
        ptB.innerHTML = 'Sisa alokasi PT ' + pt + ': ' + (prods().map(p => { const r = rincianBatasPt(cur, pt, p.kode, sale, now); return `<span class="c-${p.kode}"><i class="dot"></i>${NAMA[p.kode]} <b>${n(Math.max(sp[p.kode], 0))}</b>${r.pool ? ` <span class="ok">+${n(r.pool)} genap 1 sak</span>` : ''}${r.dulu && pt <= now ? ` <span class="mut">(sisa PT lalu ${n(r.dulu)}, perlu surat)</span>` : ''}</span>`; }).join(' &nbsp; ') || '-');
        if (pt < now) warn.push(`PT ${pt} sudah lewat (sekarang PT ${now}): menebus sisa PT ${pt} perlu surat pernyataan.`);
        const info = [];
        for (const p of prods()) {
          const k = p.kode, inp = val(d, k, 'inp'); if (!(inp > 0)) continue;
          const r = rincianBatasPt(cur, pt, k, sale, now);
          if (inp <= r.bebas + 1e-9) { if (r.pool && inp > (pt === now ? r.sisaIni : 0) + 1e-9) info.push(`${NAMA[k]}: ${n(Math.min(inp - (pt === now ? r.sisaIni : 0), r.pool))} kg tambahan genap 1 sak (alokasi PT ${pt - 1} kurang dari 1 sak), tanpa surat pernyataan.`); continue; }
          if (pt < now) continue;   // sudah diperingatkan di atas
          if (pt > now) warn.push(`${NAMA[k]} ${n(inp)} kg: PT ${pt} belum waktunya (sekarang PT ${now})${r.pool ? `, tanpa surat hanya tambahan genap 1 sak ${n(r.pool)} kg` : ''}.`);
          else warn.push(`${NAMA[k]} ${n(inp)} kg melebihi sisa PT ${pt} (${n(r.sisaIni)}${r.pool ? ` + tambahan ${n(r.pool)}` : ''})${r.dulu ? `, termasuk sisa PT sebelumnya ${n(Math.min(r.dulu, inp - r.bebas))} kg` : ''}.`);
        }
        for (const p of prods()) { const k = p.kode, inp = val(d, k, 'inp'), mx = batasPt(cur, pt, k, sale); if (inp > mx + 1e-9) warn.push(`${NAMA[k]} ${n(inp)} kg juga melebihi semua sisa alokasi (${n(mx)} kg).`); }
        $('#jPtW', d).innerHTML = (info.length ? `<div class="nb ok" style="margin-top:6px">${info.join(' ')}</div>` : '') + (warn.length ? `<div class="nb warn" style="margin-top:6px"><b>Perlu dokumen pendukung</b> (surat pernyataan petani bermeterai, unggah di i-Pubers): ${warn.join(' ')}</div>` : '');
      }
      const pk = readPicks(d);
      for (const p of prods()) {
        const k = p.kode, inp = val(d, k, 'inp'), rc = val(d, k, 'rc'), sisa = sisaK(k), amT = pk.reduce((a, x) => a + (x.am[k] || 0), 0);
        tot += inp * p.harga_jual;
        $(`[data-k=${k}] [data-i=inp]`, d).innerHTML = inp > sisa ? `<span class="bad">&gt; sisa kuota ${n(sisa)}</span>` : `${n(sak(inp, p.berat_sak))} sak`;
        $(`[data-k=${k}] [data-i=rc]`, d).innerHTML = `${n(sak(rc, p.berat_sak))} sak`;
        if (inp || rc) kios.push(`${NAMA[k]} ${n(inp - rc)}`);
        if (rc || amT) am.push(`<span class="${amT > rc ? 'bad' : ''}">${NAMA[k]} ${n(amT)}/${n(rc)}${amT > rc ? ' (melebihi)' : ''}</span>`);
      }
      $$('.pkb', d).forEach(b => $$('[data-pk]', b).forEach(r => { const q = Number($('[data-f=am]', r).value) || 0; $('[data-i=am]', r).textContent = q ? n(sak(q, berat(r.dataset.pk))) + ' sak' : ''; }));
      $('#jTot', d).textContent = rp(tot);
      const kp = $('#jKop', d); if (kp) {
        const inn = {}, rcc = {}; for (const p of prods()) { inn[p.kode] = val(d, p.kode, 'inp'); rcc[p.kode] = val(d, p.kode, 'rc'); }
        const u = uangNota(inn, rcc, 0), sk = v => n(Math.round(v * 10) / 10), B = bbHitung(d);
        $$('[data-bbk]', d).forEach(r => { const q = Number($('[data-f=bb]', r).value) || 0; $('[data-i=bb]', r).textContent = q ? n(sak(q, berat(r.dataset.bbk))) + ' sak' : ''; });
        const bs = $('#jBbS', d); if (bs) bs.innerHTML = B.total ? `Admin membeli dari petani <b>${rp(B.total)}</b> <span class="mut">(pupuk ${rp(B.rows.reduce((a, r) => a + r.pupuk, 0))} + koli ${rp(B.rows.reduce((a, r) => a + r.koli, 0))} + tambahan ${rp(B.rows.reduce((a, r) => a + r.tambah, 0))})</span><br>${B.total >= u.petani ? `Uang bersih ke petani: <b>${rp(B.total - u.petani)}</b>` : `Petani masih membayar: <b>${rp(u.petani - B.total)}</b>`}<br>Total modal admin dari nota ini: <b>${rp(B.total + Math.max(0, u.talang))}</b>` : '';
        kp.innerHTML = `<div class="kop-r big"><span>Petani bayar</span><b>${rp(u.petani)}</b></div><div class="kop-s">pupuk ${rp(u.nilaiRc)} + koli ${sk(u.sakRc)} sak × ${rp(u.koli)}</div>
          <div class="kop-r"><span>Setor ke kasir</span><b>${rp(u.nilaiIn)}</b></div><div class="kop-s">${KODE.filter(k => inn[k] > 0).map(k => `${NAMA[k]} ${n(inn[k])} × ${rp(S.byKode[k]?.harga_jual)}`).join(' · ') || 'harga resmi i-pubers'}</div>
          ${(() => { let sakA = 0; $$('.pkb [data-pk]', d).forEach(r => sakA += (Number($('[data-f=am]', r).value) || 0) / berat(r.dataset.pk)); return `<div class="kop-r"><span>Koli (saat diambil)</span><b>${rp(u.koli * sakA)}</b></div><div class="kop-s">${sakA ? sk(sakA) + ' sak diambil × ' + rp(u.koli) : 'belum ada barang yang diambil, koli dibayar saat diambil'}</div>`; })()}
          <div class="kop-r ${u.talang < 0 ? 'neg' : ''}"><span>${u.talang < 0 ? 'Admin menerima lebih' : 'Ditalangi admin (modal)'}</span><b>${rp(Math.abs(u.talang))}</b></div>
          <div class="kop-s">${Object.entries(u.milik).map(([k, v]) => `${NAMA[k]} ${v > 0 ? '+' : ''}${sk(v / berat(k))} sak`).join(' · ') || 'tidak ada barang milik admin'}</div>`;
      }
      const kk = $('#jKios', d); if (kk) kk.innerHTML = 'Milik kios (input − rencana): <b>' + (kios.join(' · ') || '-') + '</b>';
      const as = $('#jAmSum', d); if (as) as.innerHTML = 'Total diambil / rencana: ' + (am.join(' · ') || '-');
    };
    const touched = {};
    $$('.jr[data-k]', d).forEach(c => {
      const k = c.dataset.k, pr = S.byKode[k], I_ = $('[data-f=inp]', c), R = $(`[data-k=${k}] [data-f=rc]`, d);
      $$('input', c).forEach(inp => inp.oninput = () => { if (inp.dataset.f === 'rc') touched[k] = true; calc(); });
      $$('[data-q]', c).forEach(b => b.onclick = () => { if (b.dataset.q === 'sisa') { const pt = ptPilih(d); let v = sisaK(k); if (pt && cur.pt) { const r = rincianBatasPt(cur, pt, k, sale, ptDari(fromLocal($('#jTg', d).value))); v = Math.min(r.bebas > 0 ? r.bebas : r.maks, v); } I_.value = Math.max(0, v); } calc(); });
    });
    $$('#jBb input', d).forEach(i => i.oninput = calc);
    const qb = $('#qBb', d); if (qb) qb.onclick = () => { $$('[data-bbk]', d).forEach(r => { $('[data-f=bb]', r).value = val(d, r.dataset.bbk, 'rc') || ''; }); calc(); };
    const qr = $('#qRc', d); if (qr) qr.onclick = () => { $$('[data-f=rc]', d).forEach(R => { R.value = $(`[data-k=${R.closest('.jr').dataset.k}] [data-f=inp]`, d).value; touched[R.closest('.jr').dataset.k] = true; }); calc(); };
    const wirePk = () => {
      $$('.pkb', d).forEach(b => {
        $$('input', b).forEach(i => i.oninput = () => { if (i.dataset.f === 'tgl') delete i.dataset.auto; calc(); });
        $('[data-delpk]', b).onclick = () => { picks = readPicks(d).filter((x, i) => i !== Number(b.dataset.pi)); $('#jPks', d).innerHTML = picks.map(pkHtml).join(''); wirePk(); calc(); };
      });
    };
    const qa = $('#qAddPk', d); if (qa) qa.onclick = () => {
      picks = readPicks(d); const am = {};
      for (const p of prods()) { const k = p.kode; am[k] = Math.max(0, val(d, k, 'rc') - (Number($(`[data-bbk=${k}] [data-f=bb]`, d)?.value) || 0) - picks.reduce((a, x) => a + (x.am[k] || 0), 0)); }
      picks.push({ tgl: $('#jTg', d).value, auto: true, am }); $('#jPks', d).innerHTML = picks.map(pkHtml).join(''); wirePk(); calc();
    };
    $('#jTg', d).onchange = () => { $$('[data-f=tgl][data-auto]', d).forEach(i => i.value = $('#jTg', d).value); calc(); };
    $$('[name=jPt]', d).forEach(r => r.onchange = calc);
    const bi = $('#jBi', d); if (bi) bi.onchange = () => {
      const manual = readPicks(d).filter(x => !x.bf); picks = bi.checked ? [...bfPicks(), ...manual] : manual;
      $('#jPks', d).innerHTML = picks.map(pkHtml).join(''); wirePk(); calc();
    };
    wirePk(); calc();
    const cv = $('#sig', d); if (!cv) return;
    const r = cv.getBoundingClientRect(), ratio = window.devicePixelRatio || 1;
    cv.width = r.width * ratio; cv.height = r.height * ratio;
    const g = cv.getContext('2d'); g.scale(ratio, ratio); g.lineWidth = 2; g.lineCap = 'round'; g.strokeStyle = '#111';
    let down = false; const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    cv.onpointerdown = e => { down = true; cv.dataset.d = 1; g.beginPath(); g.moveTo(...pos(e)); cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => { if (down) { g.lineTo(...pos(e)); g.stroke(); } }; cv.onpointerup = () => down = false;
    $('#sigClr', d).onclick = () => { g.clearRect(0, 0, cv.width, cv.height); delete cv.dataset.d; };
  };
  const render = () => {
    const d = $('#drawer'); $('.bd', d).innerHTML = body();
    $$('#jSave,#jSavePrint,#jSaveShare').forEach(b => b.disabled = !cur); wire();
  };
  const save = async cetak => {
    const d = $('#drawer'); if (!cur) return;
    const no = ($('#jNo', d).value || '').trim();
    if (!no) return toast('Isi no. pesanan dari aplikasi pupuk resmi');
    const ganti = sale && no !== sale.no_pesanan;
    if ((!sale || ganti) && S.sale[no]) return toast('No. pesanan ' + no + ' sudah dipakai transaksi lain');
    if (ganti && !confirm(`Ganti no. pesanan\n${sale.no_pesanan}\nmenjadi\n${no} ?\n\nRincian input, rencana, dan pengambilan ikut pindah ke nomor baru.`)) return;
    const items = [], pk = readPicks(d);
    for (const p of prods()) {
      const k = p.kode, v = { inp: val(d, k, 'inp'), rc: val(d, k, 'rc') }, amT = pk.reduce((a, x) => a + (x.am[k] || 0), 0);
      const bbk = isKoperasi() ? (Number($(`[data-bbk=${k}] [data-f=bb]`, d)?.value) || 0) : 0;
      if (amT + bbk > v.rc + 1e-9) return toast(bbk ? `${NAMA[k]}: diambil petani (${n(amT)}) + dibeli admin (${n(bbk)}) melebihi rencana (${n(v.rc)}). Barang yang dibeli admin jangan dicatat di pengambilan.` : `${NAMA[k]}: total diambil (${n(amT)}) melebihi rencana (${n(v.rc)}). Perbaiki dulu.`);
      if (v.inp > sisaK(k) && !confirm(`${NAMA[k]}: input ${n(v.inp)} melebihi sisa kuota ${n(sisaK(k))}. Tetap simpan?`)) return;
      if (v.inp > 0 || v.rc > 0) items.push({ id_produk: p.id, ...v });
    }
    if (!items.length) return toast('Isi jumlah dulu');
    $$('#jSave,#jSavePrint,#jSaveShare').forEach(b => b.disabled = true);
    let ttd = null; const cv = $('#sig', d);
    if (cv && cv.dataset.d) {
      const blob = await new Promise(r => cv.toBlob(r, 'image/png')); const path = `${uid()}${uid()}.png`;
      const up = await sb.storage.from('ttd').upload(path, blob, { contentType: 'image/png' }); if (!up.error) ttd = path;
    }
    const BB = isKoperasi() ? bbHitung(d) : null;
    if (BB) for (const r of BB.rows) if (r.kg > val(d, r.k, 'rc') + 1e-9) { toast(`Dibeli dari petani (${NAMA[r.k]} ${n(r.kg)} kg) melebihi rencana`); $$('#jSave,#jSavePrint,#jSaveShare').forEach(b => b.disabled = false); return; }
    const picksOut = pk.filter(x => KODE.some(k => x.am[k] > 0)).map(x => ({ tgl: fromLocal(x.tgl), ...x.am }));
    const p = { no, metode: $('#jMt', d)?.value || null, periode: cur.pt ? ptPilih(d) || null : null, kios: S.kios, bayar_petani: Number(sale?.bayar_petani) || 0, tanggal: fromLocal($('#jTg', d).value), id_data: cur.id_data, ttd, ket: $('#jKet', d).value || null, items, picks: picksOut, hapus_bi: !!($('#jBi', d) && $('#jBi', d).checked) };
    // "belum input" yang tidak terpakai semua: sisanya tetap jadi belum input (dicatat ulang setelah simpan)
    let sisaBi = null;
    if (p.hapus_bi) {
      const pakai = z(); pk.filter(x => x.bf).forEach(x => KODE.forEach(k => pakai[k] += x.am[k] || 0));
      const s0 = z(); let ada = false; KODE.forEach(k => { s0[k] = Math.max(0, (cur.bi[k] || 0) - pakai[k]); if (s0[k] > 0) ada = true; });
      if (ada) sisaBi = s0;
    }
    if (ganti) {
      const g = await sb.rpc('ganti_no_pesanan', { lama: sale.no_pesanan, baru: no });
      if (g.error) { toast('Gagal ganti no. pesanan: ' + g.error.message); $$('#jSave,#jSavePrint,#jSaveShare').forEach(b => b.disabled = false); return; }
      F_OPEN_RENAME(sale.no_pesanan, no);
    }
    const { error } = await sb.rpc(sale ? 'ubah_penjualan2' : 'simpan_penjualan2', { p });
    if (error) { toast('Gagal: ' + error.message); $$('#jSave,#jSavePrint,#jSaveShare').forEach(b => b.disabled = false); return; }
    if (BB && (BB.rows.length || bbLama.length)) {
      const del = await sb.from('kas_admin').delete().eq('no_pesanan', no).eq('jenis', 'beli'); if (del.error) toast('Gagal hapus catatan beli lama: ' + del.error.message);
      S.kas = S.kas.filter(r => !(r.jenis === 'beli' && (r.no_pesanan === no || (sale && r.no_pesanan === sale.no_pesanan))));
      if (BB.rows.length) {
        const rows = BB.rows.map(r => ({ jenis: 'beli', tahun: cur.tahun || S.tahun, kios_id: S.kios, tanggal: p.tanggal, id_produk: S.byKode[r.k].id, jumlah: r.kg, harga_kasir: r.hSak, koli: BB.kl, biaya_lain: Math.round(r.tambah), nominal: Math.round(r.nominal), keterangan: 'dibeli dari petani ' + cur.nama, no_pesanan: no }));
        const ins = await sb.from('kas_admin').insert(rows).select(); if (ins.error) toast('Catatan beli dari petani gagal: ' + ins.error.message); else S.kas = [...S.kas, ...ins.data];
      }
    }
    if (sisaBi) {
      const last = S.bfK.filter(x => x.id_data === cur.id_data).map(x => x.tanggal_waktu).sort().pop() || new Date().toISOString();
      const r = { id_blmfoto: uid() + uid().slice(0, 2), tahun: cur.tahun, kios_id: S.kios, tanggal_waktu: last, id_data: cur.id_data, nama_petani: cur.nama, nik: cur.nik, nama_poktan: cur.poktan, komoditas: cur.komoditas, keterangan: 'sisa belum input dari ' + no, ...sisaBi };
      const e2 = (await sb.from('blum_foto').insert(r)).error; if (e2) toast('Sisa belum input gagal dicatat: ' + e2.message);
    }
    const m = NO_RE.exec(no); if (m) lsSet('noPref', m[1] + m[2]);
    toast('Tersimpan'); closeDrawer(); await done(); if (cetak === 'bagi') bagikanNota(no); else if (cetak) cetakNota(no);
  };
  openDrawer(body(), {
    title: sale ? 'Ubah penjualan' : 'Tambah penjualan',
    footer: `<button class="btn" data-close>Batal</button><button class="btn" id="jSave">Simpan</button><button class="btn" id="jSaveShare">${I.share} Simpan & bagikan</button><button class="btn pri" id="jSavePrint">${I.print} Simpan & cetak</button>`,
    onOpen: d => { $('#jSave', d).onclick = () => save(false); $('#jSavePrint', d).onclick = () => save(true); $('#jSaveShare', d).onclick = () => save('bagi'); $$('#jSave,#jSavePrint,#jSaveShare', d).forEach(b => b.disabled = !cur); wire(); },
  });
}

// ===== detail penjualan =====
export function openSale(no) {
  const s = S.sale[no]; if (!s) return toast('Penjualan tidak ditemukan');
  const rows = KODE.filter(k => s.in[k] || s.rc[k] || s.ak[k]);
  const st = sum(s.ba) > 0 ? '<span class="tag warn">belum ambil</span>' : '<span class="tag ok">selesai</span>';
  openDrawer(`<div class="card" style="padding:10px"><div style="display:flex;align-items:center;gap:6px"><span class="mut sm">No. pesanan</span><button class="btn sm" id="cpNo">${I.copy}</button></div><div class="b" style="font-size:16px;word-break:break-all">${esc(s.no_pesanan)}</div>
      <div class="mut sm" style="margin-top:4px">${tglJam(s.tanggal_waktu)} · ${esc(s.nama_petani)} · ${esc(s.nama_poktan)} · ${esc(s.komoditas)}</div><div class="mut sm">NIK ${esc(s.nik)}</div><div style="margin-top:5px">${st} <b>${rp(s.total_harga)}</b></div></div>
    <div class="card" style="margin-top:9px;padding:6px"><table class="dn"><tr><th>Pupuk</th><th class="num">Input</th><th class="num">Rencana</th><th class="num">Diambil</th><th class="num">Belum</th></tr>
    ${rows.map(k => `<tr class="c-${k}"><td><i class="dot"></i>${NAMA[k]}</td><td class="num">${n(s.in[k])}</td><td class="num">${n(s.rc[k])}</td><td class="num">${n(s.ak[k])}</td><td class="num ${s.ba[k] > 0 ? 'warn b' : ''}">${n(s.ba[k])}</td></tr>`).join('')}</table>
    <div class="sm mut" style="padding:4px 6px">Milik kios (input − rencana): ${KODE.filter(k => s.in[k] - s.rc[k] > 0).map(k => `${NAMA[k]} ${n(s.in[k] - s.rc[k])}`).join(' · ') || '-'}</div></div>
    <div class="sec"><h3>Riwayat pengambilan</h3></div><div class="card list" style="padding:6px">${s.picks.length ? s.picks.map(r => `<div class="li" style="cursor:default"><div class="grow"><div class="sm b">${tglJam(r.tanggal_waktu)}</div><div class="sm mut">${KODE.filter(k => r[k] > 0).map(k => `${NAMA[k]} ${n(r[k])} kg`).join(' · ')}</div></div>${isMgr() ? `<button class="btn sm bad" data-delpick="${esc(r.id_kg)}">${I.trash}</button>` : ''}</div>`).join('') : '<span class="mut sm">Belum ada pengambilan</span>'}</div>
    ${s.keterangan ? `<div class="card" style="margin-top:9px;padding:9px">${esc(s.keterangan)}</div>` : ''}`,
    {
      title: 'Detail penjualan', footer: `${isAdmin() ? '<button class="btn bad" id="dDel">Hapus</button>' : ''}<button class="btn" id="dEdit">${I.edit} Ubah</button><button class="btn" id="dPrint">${I.print} Nota</button><button class="btn" id="dShare">${I.share} Bagikan</button><button class="btn pri" id="dAmbil">${I.truck} Catat ambil</button>`,
      onOpen: d => {
        $('#cpNo', d).onclick = () => { navigator.clipboard?.writeText(s.no_pesanan); toast('No. pesanan disalin'); };
        $('#dPrint', d).onclick = () => cetakNota(no); $('#dShare', d).onclick = () => bagikanNota(no); $('#dEdit', d).onclick = () => openJual(S.pid[s.id_data], s); $('#dAmbil', d).onclick = () => openAmbil(no);
        const del = $('#dDel', d); if (del) del.onclick = async () => { if (await hapusSale(no)) closeDrawer(); };
        $$('[data-delpick]', d).forEach(b => b.onclick = async () => {
          if (!confirm('Hapus catatan pengambilan ini?')) return;
          const { error } = await sb.from('keluar_gudang').delete().eq('id_kg', b.dataset.delpick); if (error) return toast(error.message);
          await done(); openSale(no);
        });
      },
    });
}

// ===== catat pengambilan (bisa berkali-kali, beda tanggal/jam) =====
export async function hapusSale(no) {
  const s = S.sale[no]; if (!s || !isAdmin()) return false;
  const brg = KODE.filter(k => s.in[k]).map(k => `${NAMA[k]} ${n(s.in[k])} kg`).join(', ');
  if (!confirm(`Hapus penjualan ${no}?\n${s.nama_petani} · ${tglJam(s.tanggal_waktu)}\n${brg} · ${rp(s.total_harga)}\n\nRencana dan catatan pengambilannya ikut terhapus. Tidak bisa dibatalkan.`)) return false;
  const picks = s.picks.filter(x => KODE.some(k => +x[k]));
  let balik = false;
  if (picks.length) {
    const ring = picks.map(x => `${tglJam(x.tanggal_waktu)}: ${KODE.filter(k => +x[k]).map(k => NAMA[k] + ' ' + n(x[k]) + ' kg').join(', ')}`).join('\n');
    balik = confirm(`Nota ini punya catatan pengambilan:\n${ring}\n\nKembalikan ke daftar BELUM INPUT? (barangnya memang sudah dibawa petani)\n\nOK = kembalikan ke belum input\nBatal = ikut dihapus`);
  }
  if (balik) {
    const p = S.pid[s.id_data] || {};
    const rows = picks.map(x => ({ id_blmfoto: uid() + uid().slice(0, 2), tahun: s.tahun || p.tahun || S.tahun, kios_id: s.kios_id || S.kios, tanggal_waktu: x.tanggal_waktu, id_data: s.id_data, nama_petani: s.nama_petani, nik: s.nik, nama_poktan: s.nama_poktan, komoditas: s.komoditas, keterangan: 'dari nota terhapus ' + no, urea: +x.urea || 0, phonska: +x.phonska || 0, organik: +x.organik || 0, za: +x.za || 0 }));
    const { error } = await sb.from('blum_foto').insert(rows); if (error) { toast('Gagal mengembalikan: ' + error.message); return false; }
  }
  for (const t of ['kas_admin', 'keluar_gudang', 'diambil', 'detail', 'penjualan']) { const { error } = await sb.from(t).delete().eq('no_pesanan', no); if (error) { toast(error.message); return false; } }
  toast(balik ? 'Penjualan dihapus, pengambilan kembali ke belum input' : 'Penjualan dihapus'); await done(); return true;
}
export function openAmbil(no) {
  if (!isAdmin()) return toast('Hanya admin yang bisa menambah / mengubah data');
  const s = S.sale[no]; if (!s) return; const p = S.pid[s.id_data];
  openDrawer(`<div class="card" style="padding:9px"><div class="b">${esc(s.nama_petani)} <span class="mut sm">· ${esc(s.komoditas)}</span></div><div class="mut sm">No. pesanan ${esc(s.no_pesanan)}</div></div>
    <div class="fld"><label>Tanggal & jam pengambilan</label><input class="in" id="aTg" type="datetime-local" value="${dtLocal()}"></div>
    ${KODE.filter(k => s.rc[k] > 0 || s.ak[k] > 0).map(k => `<div class="card c-${k}" style="margin-bottom:8px;padding:9px" data-k="${k}"><div style="display:flex;justify-content:space-between"><b><i class="dot"></i>${NAMA[k]}</b><span class="sm mut">rencana ${n(s.rc[k])} · diambil ${n(s.ak[k])} · <b>belum ${n(s.ba[k])} kg (${n(sak(s.ba[k], berat(k)))} sak)</b></span></div>
      <div class="fld"><label>Diambil sekarang (kg)</label><input class="in" type="number" inputmode="decimal" min="0" value="" data-f="am"></div><div style="display:flex;gap:5px"><button class="btn sm" data-q="sisa">Semua sisa</button><button class="btn sm" data-q="+sak">+1 sak</button><button class="btn sm" data-q="nol">0</button></div></div>`).join('') || '<p class="mut">Penjualan ini tidak punya rencana pemberian.</p>'}`,
    {
      title: 'Catat pengambilan', footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="aS">Simpan</button>',
      onOpen: d => {
        $$('[data-k]', d).forEach(c => { const k = c.dataset.k, A = $('[data-f=am]', c); $$('[data-q]', c).forEach(b => b.onclick = () => { const q = b.dataset.q; if (q === 'sisa') A.value = s.ba[k]; if (q === '+sak') A.value = (Number(A.value) || 0) + berat(k); if (q === 'nol') A.value = ''; }); });
        $('#aS', d).onclick = async () => {
          const rec = { id_kg: uid() + uid().slice(0, 2), tahun: s.tahun, no_pesanan: no, tanggal_waktu: fromLocal($('#aTg', d).value), id_data: s.id_data, nama_petani: s.nama_petani, nik: s.nik, nama_poktan: s.nama_poktan, komoditas: s.komoditas, ...z() };
          let any = false; $$('[data-k]', d).forEach(c => { const v = Number($('[data-f=am]', c).value) || 0; rec[c.dataset.k] = v; if (v > 0) any = true; });
          if (!any) return toast('Isi jumlah yang diambil');
          for (const k of KODE) if (rec[k] > s.ba[k] + 1e-9) return toast(`${NAMA[k]}: melebihi yang belum diambil (${n(s.ba[k])} kg)`);
          const { error } = await sb.from('keluar_gudang').insert(rec); if (error) return toast('Gagal: ' + error.message);
          toast('Pengambilan tercatat'); await reloadTx(); hooks.refresh(); openSale(no);
        };
      },
    });
}

// ===== ambil sebelum diinput (Blum Foto) =====
export function openBelumInput(rec, bf) {
  if (!isAdmin()) return toast('Hanya admin yang bisa menambah / mengubah data');
  let cur = bf ? S.pid[bf.id_data] : (rec || null);
  const ed = !!bf;
  const sesama = () => cur ? (S.byNik[cur.nik || 'id' + cur.id_data] || [cur]) : [];
  const body = () => !cur ? `<div class="fld"><label>Petani</label>${pickerHtml('bPk')}</div>` : `${ringkasPetani(cur)}
    ${sesama().length > 1 ? `<div class="fld"><label>Komoditas / poktan</label><select class="in" id="bRec">${sesama().map(p => `<option value="${p.id_data}" ${p.id_data === cur.id_data ? 'selected' : ''}>${esc(p.komoditas || '-')} · ${esc(p.poktan || '-')}</option>`).join('')}</select></div>` : ''}
    <div class="fld"><label>Tanggal & jam</label><input class="in" id="bTg" type="datetime-local" value="${dtLocal(ed ? bf.tanggal_waktu : new Date())}"></div>
    <div class="row2">${KODE.map(k => `<div class="fld c-${k}" data-k="${k}"><label><i class="dot"></i>${NAMA[k]} (kg)</label><span class="nst"><input class="in" type="number" inputmode="decimal" min="0" data-b="${k}" value="${ed && +bf[k] ? +bf[k] : ''}">${STP}</span></div>`).join('')}</div>
    <div class="fld"><label>Keterangan</label><input class="in" id="bKet" value="${esc(ed ? bf.keterangan || '' : '')}"></div>`;
  const wire = d => {
    if (!cur) return wirePicker(d, 'bPk', p => { cur = p; $('.bd', d).innerHTML = body(); wire(d); $('#bS', d).disabled = false; });
    const sr = $('#bRec', d); if (sr) sr.onchange = () => { cur = S.pid[sr.value]; };
  };
  openDrawer(body(), {
    title: ed ? 'Ubah belum input' : 'Ambil sebelum input', footer: (ed ? '<button class="btn bad" id="bDel">Hapus</button><span class="sp"></span>' : '') + '<button class="btn" data-close>Batal</button><button class="btn pri" id="bS">Simpan</button>',
    onOpen: d => {
      wire(d); $('#bS', d).disabled = !cur;
      const dl = $('#bDel', d); if (dl) dl.onclick = async () => { if (await hapusBf(bf.id_blmfoto)) closeDrawer(); };
      $('#bS', d).onclick = async () => {
        const r = { tanggal_waktu: fromLocal($('#bTg', d).value), id_data: cur.id_data, nama_petani: cur.nama, nik: cur.nik, nama_poktan: cur.poktan, komoditas: cur.komoditas, keterangan: $('#bKet', d).value || null, ...z() };
        let any = false; $$('[data-b]', d).forEach(i => { const v = Number(i.value) || 0; r[i.dataset.b] = v; if (v > 0) any = true; });
        if (!any) return toast('Isi jumlah');
        const { error } = ed ? await sb.from('blum_foto').update(r).eq('id_blmfoto', bf.id_blmfoto) : await sb.from('blum_foto').insert({ id_blmfoto: uid() + uid().slice(0, 2), tahun: cur.tahun, kios_id: S.kios, ...r });
        if (error) return toast('Gagal: ' + error.message);
        toast(ed ? 'Tersimpan' : 'Tercatat'); closeDrawer(); await done();
      };
    },
  });
}
export async function hapusBf(id) {
  const b = S.bf.find(x => x.id_blmfoto === id); if (!b || !isAdmin()) return false;
  const brg = KODE.filter(k => +b[k]).map(k => `${NAMA[k]} ${n(b[k])} kg`).join(', ');
  if (!confirm(`Hapus catatan belum input?\n${b.nama_petani} · ${b.komoditas || ''} · ${tglJam(b.tanggal_waktu)}\n${brg}\n\nTidak bisa dibatalkan.`)) return false;
  const { error } = await sb.from('blum_foto').delete().eq('id_blmfoto', id); if (error) { toast(error.message); return false; }
  toast('Dihapus'); await done(); return true;
}

// ===== ubah DPT & realisasi DPT per poktan =====
export function openDptForm(nik, poktan) {
  if (!isAdmin()) return toast('Hanya admin yang bisa menambah / mengubah data');
  const rs = (S.byNik[nik] || []).filter(r => (r.poktan || '-') === poktan); if (!rs.length) return;
  const tebu = rs.some(r => /tebu/i.test(r.komoditas || ''));
  const auto = (tebu ? ['urea', 'phonska', 'organik', 'za'] : ['urea', 'phonska', 'organik']).map(k => Math.round(rs.reduce((a, r) => a + (r.ak[k] || 0), 0) / berat(k) * 10) / 10).join(',');
  openDrawer(`<div class="card" style="padding:9px"><b>${esc(rs[0].nama)}</b><div class="mut sm">${esc(poktan)} · ${rs.map(r => esc(r.komoditas)).join(', ')} · ${S.tahun}</div></div>
    <div class="fld"><label>DPT (rencana dapat, dalam sak: urea, phonska, organik${tebu ? ', ZA' : ''})</label><input class="in" id="dP" value="${esc(rs.find(r => r.dpt)?.dpt || '')}" placeholder="${tebu ? '0,43,2,4' : '13,14,3'}" inputmode="text"></div>
    <div class="fld"><label>Realisasi DPT (boleh berbeda, mis. urea ditukar phonska)</label><input class="in" id="dR" value="${esc(rs.find(r => r.dpt_realisasi)?.dpt_realisasi || '')}" placeholder="kosong = otomatis dari jumlah diambil (${auto})"></div>
    <p class="mut sm">Urea dan phonska boleh saling tukar; organik dan ZA tidak. Sisa ditampilkan sebagai "(urea+phonska, organik${tebu ? ', ZA' : ''})"${tebu ? '. Tebu rakyat memakai 4 angka: urea, phonska, organik, ZA (mis. 0,43,2,4)' : ''}. Realisasi dikosongkan = dihitung otomatis dari jumlah yang sudah diambil di semua komoditas poktan ini.</p>`,
    {
      title: 'Ubah DPT', footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="dS">Simpan</button>', onOpen: d => {
        $('#dS', d).onclick = async () => {
          const ok = t => t === '' || /^\s*\d+(\.\d+)?(\s*,\s*\d+(\.\d+)?){0,3}\s*$/.test(t);
          const a = $('#dP', d).value.trim(), b = $('#dR', d).value.trim(); if (!ok(a) || !ok(b)) return toast('Format angka dipisah koma, mis. 13,14,3');
          const { error } = await sb.from('petani').update({ dpt: a.replace(/\s/g, '') || null, dpt_realisasi: b.replace(/\s/g, '') || null }).in('id_data', rs.map(r => r.id_data));
          if (error) return toast('Gagal: ' + error.message); toast('Tersimpan'); closeDrawer(); await done();
        };
      },
    });
}

// ===== tambah / ubah data petani =====
export function openPetaniForm(rec, nikPreset, person) {
  if (!person && !isAdmin()) return toast('Hanya admin yang bisa menambah / mengubah data');
  const ids = person ? (S.byNik[person] || []).map(x => x.id_data) : [];
  if (person) rec = S.byNik[person][0];
  const hasTx = person ? (S.penRaw.some(x => ids.includes(x.id_data)) || S.kg.some(x => ids.includes(x.id_data)) || S.bf.some(x => ids.includes(x.id_data))) : false;
  const src = rec || (nikPreset ? { ...(S.byNik[nikPreset]?.[0] || {}), id_data: null, poktan: '', komoditas: '', luas_lahan: '', q: z(), kuota_urea: '', kuota_phonska: '', kuota_organik: '', kuota_za: '', keterangan: '' } : { nama: '', nik: '', alamat: '', tempat_lahir: '', tanggal_lahir: '', komoditas: '', poktan: '', luas_lahan: '', kuota_urea: '', kuota_phonska: '', kuota_organik: '', kuota_za: '', keterangan: '', dpt: '' });
  const poktans = [...new Set(S.petani.map(p => p.poktan).filter(Boolean))].sort(), koms = [...new Set(S.petani.map(p => p.komoditas).filter(Boolean))].sort();
  // kuota per periode tanam (mulai 2027): dari kuota_pt, atau kuota lama dianggap PT 1
  const pakaiPt = !person && (S.tahun >= 2027 || src.kuota_pt);
  const ptAwal = Object.fromEntries(KODE.map(k => [k, (src.kuota_pt?.[k] || [Number(src['kuota_' + k]) || 0, 0, 0]).map(Number)]));
  const sumPt = a => a.reduce((x, y) => x + (Number(y) || 0), 0);
  const f = (id, lab, val, type = 'text', extra = '') => `<div class="fld"><label>${lab}</label><input class="in" id="${id}" type="${type}" value="${esc(val ?? '')}" ${extra}></div>`;
  openDrawer(`${f('pNama', 'Nama petani', src.nama)}${f('pNik', 'NIK', src.nik, 'text', 'inputmode="numeric" maxlength="16"')}${f('pAlamat', 'Alamat', src.alamat)}
    <div class="row2">${f('pTmp', 'Tempat lahir', src.tempat_lahir)}${f('pTgl', 'Tanggal lahir', src.tanggal_lahir, 'date')}</div>
    ${person ? '<p class="mut sm">Perubahan nama, NIK, alamat, dan TTL berlaku untuk semua data petani ini (semua poktan & komoditas). Ubah kuota/poktan lewat ikon pensil di dalam komoditasnya.</p>' + (hasTx ? `<p class="sm warn">Petani ini sudah punya transaksi di tahun ${S.tahun}, jadi tidak bisa dihapus. Cukup ubah (kurangi / tambah) kuotanya.</p>` : isMgr() ? `<p class="sm mut">Tidak ada transaksi di tahun ${S.tahun}: petani ini boleh dihapus dari tahun ${S.tahun}.</p>` : '') : `    <div class="row2"><div class="fld"><label>Kelompok tani (poktan)</label><input class="in" id="pPok" list="dlPok" value="${esc(src.poktan || '')}"><datalist id="dlPok">${poktans.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="fld"><label>Komoditas</label><input class="in" id="pKom" list="dlKom" value="${esc(src.komoditas || '')}"><datalist id="dlKom">${koms.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div></div>
    ${f('pLuas', 'Luas lahan (ha)', src.luas_lahan, 'number', 'step="0.01"')}
    ${pakaiPt ? `<div class="fld"><label>Kuota per periode tanam (kg)</label><div class="tw"><table class="dn ptq"><tr><th></th>${[1, 2, 3].map(i => `<th class="num">PT ${i}<div class="mut">${PT_BULAN[i]}</div></th>`).join('')}<th class="num">Total</th></tr>
      ${KODE.map(k => `<tr class="c-${k}"><td><i class="dot"></i>${NAMA[k]}</td>${[0, 1, 2].map(i => `<td><input class="in num" type="number" inputmode="numeric" min="0" id="pQ_${k}_${i}" value="${ptAwal[k][i] || ''}"></td>`).join('')}<td class="num"><b id="pT_${k}">${n(sumPt(ptAwal[k]))}</b></td></tr>`).join('')}</table></div>
      <div class="mut sm">Total setahun = PT 1 + PT 2 + PT 3. Perubahan kuota otomatis dicatat di keterangan.</div></div>`
    : `<div class="row2">${KODE.map(k => f('pK_' + k, `Kuota ${NAMA[k]} (kg)`, src['kuota_' + k], 'number')).join('')}</div>`}
    ${f('pKet', 'Keterangan', src.keterangan)}`}
    ${rec ? '' : '<p class="mut sm">Tips: kalau NIK ini sudah punya data di komoditas/poktan lain, tambahkan sebagai data baru dengan NIK yang sama.</p>'}
    ${person && rec.nik ? berkasHtml(rec.nik) : person ? '<p class="sm mut">Isi NIK dulu untuk bisa menyimpan tanda tangan, KTP, dan KK.</p>' : ''}`,
    {
      title: person ? (isAdmin() ? 'Ubah data petani' : 'Data petani') : rec ? 'Ubah komoditas / kuota' : 'Tambah petani', footer: (person && isAdmin() && !hasTx ? '<button class="btn bad" id="pDel">Hapus petani</button><span class="sp"></span>' : '') + '<button class="btn" data-close>Batal</button><button class="btn pri" id="pS">Simpan</button>',
      onOpen: d => {
        if (person && rec.nik) wireBerkas(d, rec.nik);
        if (pakaiPt) $$('.ptq input', d).forEach(i => i.oninput = () => KODE.forEach(k => $('#pT_' + k, d).textContent = n([0, 1, 2].reduce((a, j) => a + (Number($(`#pQ_${k}_${j}`, d).value) || 0), 0))));
        if (!isAdmin()) { $$('.bd > .fld input, .bd > .row2 input, .bd > .fld select', d).forEach(i => i.disabled = true); const s0 = $('#pS', d); if (s0) s0.remove(); }
        const dl = $('#pDel', d);
        if (dl) dl.onclick = async () => {
          const nm = rec.nama, np = (S.penRaw || []).filter(x => ids.includes(x.id_data)).length;
          if (!confirm(`Hapus petani "${nm}" dari tahun ${S.tahun}?\n\n${ids.length} data kuota akan terhapus. Tidak ada transaksi di tahun ini. Tindakan ini tidak bisa dibatalkan.\n\nYa = hapus, Batal = jangan hapus`)) return;
          for (const t of ['petani']) { const { error } = await sb.from(t).delete().in('id_data', ids); if (error) return toast('Gagal hapus ' + t + ': ' + error.message); }
          toast('Petani dihapus'); closeDrawer(); await done();
        };
        $('#pS', d).onclick = async () => {
          const v = id => $('#' + id, d).value.trim();
          if (!v('pNama')) return toast('Isi nama');
          if (v('pNik') && !/^\d{16}$/.test(v('pNik')) && !confirm('NIK bukan 16 digit. Tetap simpan?')) return;
          if (person) {
            const id = { nama: v('pNama'), nik: v('pNik') || null, alamat: v('pAlamat') || null, tempat_lahir: v('pTmp') || null, tanggal_lahir: v('pTgl') || null };
            let { error } = await sb.from('petani').update(id).in('id_data', ids); if (error) return toast('Gagal: ' + error.message);
            const pj = { nama_petani: id.nama, nik: id.nik };
            for (const t of ['penjualan']) await sb.from(t).update(pj).in('id_data', ids);
            for (const t of ['detail', 'diambil', 'keluar_gudang', 'blum_foto']) await sb.from(t).update({ nama_petani: id.nama, nik: id.nik }).in('id_data', ids);
            toast('Tersimpan'); closeDrawer(); await done(); return;
          }
          const row = { nama: v('pNama'), nik: v('pNik') || null, alamat: v('pAlamat') || null, tempat_lahir: v('pTmp') || null, tanggal_lahir: v('pTgl') || null, poktan: v('pPok') || null, komoditas: v('pKom') || null, luas_lahan: v('pLuas') === '' ? null : Number(v('pLuas')), keterangan: v('pKet') || null };
          if (pakaiPt) {
            const pt = Object.fromEntries(KODE.map(k => [k, [0, 1, 2].map(j => Number($(`#pQ_${k}_${j}`, d).value) || 0)]));
            row.kuota_pt = pt; KODE.forEach(k => row['kuota_' + k] = sumPt(pt[k]));
            // catat perubahan kuota di keterangan supaya kelihatan apa yang berubah
            const tgl0 = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
            const kg = x => String(x).replace('.', ',');
            if (rec) {
              const ch = KODE.map(k => { const a = ptAwal[k], b = pt[k], ta = Number(rec['kuota_' + k]) || 0, tb = sumPt(b); if (ta === tb && a.every((x, j) => x === b[j])) return null;
                const det = [0, 1, 2].filter(j => a[j] !== b[j]).map(j => `PT${j + 1} ${kg(a[j])}→${kg(b[j])}`).join(', ');
                return `${KET_K[k]} ${kg(ta)}→${kg(tb)}${det ? ` (${det})` : ''}`; }).filter(Boolean);
              const luas0 = rec.luas_lahan == null ? null : Number(rec.luas_lahan);
              if (luas0 !== row.luas_lahan && !(luas0 == null && row.luas_lahan == null)) ch.push(`luas ${kg(luas0 ?? 0)}→${kg(row.luas_lahan ?? 0)} ha`);
              if (ch.length) {
                const log = `Diubah ${tgl0}: ${ch.join(', ')}`;
                row.keterangan = row.keterangan && row.keterangan !== (rec.keterangan || '') ? row.keterangan : [log, rec.keterangan].filter(Boolean).join(' · ');
                if (rec.rdkk !== 'baru') row.rdkk = 'berubah';
              }
            } else { row.rdkk = 'baru'; row.keterangan = [`Petani baru, ditambah ${tgl0}`, row.keterangan].filter(Boolean).join(' · '); }
          } else KODE.forEach(k => row['kuota_' + k] = Number(v('pK_' + k)) || 0);
          let error;
          if (rec) ({ error } = await sb.from('petani').update(row).eq('id_data', rec.id_data));
          else { const id = ++S.maxId; ({ error } = await sb.from('petani').insert({ id_data: id, tahun: S.tahun, ...row })); }
          if (error) return toast('Gagal: ' + error.message);
          toast('Tersimpan'); closeDrawer(); await done();
        };
      },
    });
}

// ===== nota 58 mm =====
export async function cetakNota(no, mode = 'input', pickId = null) {
  const pj = S.sale[no]; if (!pj) return toast('Penjualan tidak ditemukan');
  let ttdUrl_ = '';
  if (mode === 'input') {                                    // tanda tangan diambil dari data petani (berkas), cadangan: ttd lama di penjualan
    if (pj.nik) ttdUrl_ = await ttdUrl(pj.nik).catch(() => '');
    if (!ttdUrl_ && pj.ttd_path) { const r = await sb.storage.from('ttd').createSignedUrl(pj.ttd_path, 600); ttdUrl_ = r.data?.signedUrl || ''; }
  }
  let rows = [], judul = 'Penyaluran Pupuk', when = pj.tanggal_waktu;
  const hj = id => Number(S.byId[id]?.harga_jual) || 0;
  if (mode === 'input') rows = S.det.filter(r => r.no_pesanan === no).map(r => ({ nama: S.byId[r.id_produk]?.nama || r.nama_produk, h: r.harga_satuan, q: r.jumlah, sub: r.subtotal }));
  else if (mode === 'rencana') { judul = 'Rencana Pemberian'; rows = S.amb.filter(r => r.no_pesanan === no).map(r => ({ nama: S.byId[r.id_produk]?.nama, h: hj(r.id_produk), q: r.jumlah, sub: r.jumlah * hj(r.id_produk) })); }
  else {
    judul = 'Pengambilan Pupuk'; const pk = pickId ? pj.picks.filter(x => x.id_kg === pickId) : pj.picks; if (pk[0]) when = pk[0].tanggal_waktu;
    rows = KODE.filter(k => pk.some(x => +x[k])).map(k => { const q = pk.reduce((a, x) => a + (+x[k] || 0), 0); const pr = S.byKode[k]; return { nama: pr.nama, h: pr.harga_jual, q, sub: q * pr.harga_jual }; });
  }
  const total = rows.reduce((a, r) => a + Number(r.sub), 0);
  const s = S.set, d = new Date(when);
  const tg = `${d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric' })} ${jam(when)}`;
  const info = (a, b) => `<tr><td style="width:40%">${a}</td><td style="width:2%;text-align:center">:</td><td style="padding-left:1ch">${esc(b)}</td></tr>`;
  $('#nota').innerHTML = `
  <img src="logo.png" style="width:200px;height:auto;display:block;margin:auto" alt="">
  <p class="center">${esc(s.judul_nota_1 || '')}</p><p class="center">${esc(s.judul_nota_2 || '')}</p>
  <p class="center">${esc(s.nama_kios || '')}</p><p class="center">${esc(s.kode_kios || '')}</p><p class="center">${esc(s.alamat_kios || '')}</p>
  <p style="height:20px"></p>
  <table>${info('No Pesanan', pj.no_pesanan)}</table><br>
  <table>${info('Nama Petani', pj.nama_petani)}${info('NIK', pj.nik)}${info('Nama Poktan', pj.nama_poktan)}${info('Komoditas', pj.komoditas)}</table><br>
  <table><tr><td>${judul}</td></tr></table><br>
  <table><tr><td>No.</td><td>Jenis pupuk<br>harga x volume</td><td style="text-align:right">Jumlah</td></tr></table><div class="garis"></div>
  ${rows.map(r => `<table><tr><td colspan="2">${esc(r.nama)}</td></tr><tr><td style="width:60%;padding-left:1em">${n(r.h)} x ${n(r.q)} kg</td><td style="text-align:right;width:40%">${n(r.sub)}</td></tr></table>`).join('')}
  <div style="height:5px"></div>
  <table><tr><td>Subtotal</td><td style="text-align:right">Rp. ${n(total)}</td></tr></table>
  <p style="text-align:right;margin-top:6px">${tg}</p><div style="height:5px"></div>
  <p class="center" style="margin-top:6px">Petani</p><br>
  ${ttdUrl_ ? `<div class="center"><img src="${ttdUrl_}" style="height:40px;margin:auto" alt=""></div>` : ''}
  <p class="center" style="margin-top:30px">${esc(pj.nama_petani)}</p><p style="height:30px"></p>`;
  const imgs = $$('#nota img'); await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
  document.body.classList.add('printing'); window.print(); setTimeout(() => document.body.classList.remove('printing'), 500);
}

// ===== hitung cepat =====
export function openHitung() {
  const s = S.set, koli = Number(s.koli_per_sak) || 0;
  const brt = k => Number(S.byKode[k]?.berat_sak) || 50;
  // harga per sak: resmi = Harga/sak di Pengaturan; luar = harga luar kelompok /kg × berat sak
  const hSak = (k, m) => m === 'luar' ? (Number(S.byKode[k]?.harga_luar) || 0) * brt(k) : Number(s['harga_sak_' + k]) || 0;
  let mode = lsGet('hcMode', 'resmi'), pakaiKoli = lsGet('hcKoli', '1') === '1';
  const seg = (id, opts, v) => `<div class="seg" id="${id}">${opts.map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>`;
  openDrawer(`
    <div class="hc-opt">${seg('hcM', [['resmi', 'Harga resmi'], ['luar', 'Harga luar']], mode)}${seg('hcK', [['1', 'Pakai koli'], ['0', 'Tanpa koli']], pakaiKoli ? '1' : '0')}</div>
    <div class="fld" style="margin:8px 0"><input class="in" id="hNama" placeholder="Nama pembeli (untuk hasil cetak)"></div>
    ${KODE.map(k => `<div class="card c-${k} hc-row"><div class="grow"><b><i class="dot"></i>${NAMA[k]}</b><div class="mut sm" data-hs="${k}"></div></div>
      <input class="in" style="width:76px" type="number" inputmode="numeric" min="0" placeholder="sak" data-h="${k}"><b class="hc-o" data-o="${k}">Rp 0</b></div>`).join('')}
    <div class="card hc-tot">
      <div class="hc-r"><span class="mut">Harga pupuk · <span id="hSak">0</span> sak</span><b id="hHrg">Rp 0</b></div>
      <div class="hc-r sm" id="hKoliR"><span class="mut">Koli: <span id="hSak2">0</span> sak × ${rp(koli)}</span><b id="hKoli">Rp 0</b></div>
      <div class="hc-r hc-big"><span>Total bayar</span><b id="hTot">Rp 0</b></div>
    </div>
    <div class="row2"><div class="fld"><label>Uang diterima</label><input class="in" id="hBayar" type="number" inputmode="numeric" placeholder="Rp"></div>
      <div class="fld"><label>Kembalian</label><div class="in hc-kem" id="hKem">Rp 0</div></div></div>
    <div class="sec"><h3>Tampilan hasil cetak</h3><span class="mut sm" id="hcKet"></span></div>
    <div class="hc-nota" id="hNota"></div>`,
    {
      title: 'Hitung cepat', footer: '<button class="btn" id="hReset">Reset</button><button class="btn" id="hCetak">Cetak</button><button class="btn pri" data-close>Selesai</button>', onOpen: d => {
        let rowsNow = [], totNow = 0;
        const nota = (rows, tot, kl) => {
          const now = new Date(), nm = $('#hNama', d).value.trim();
          return `<div class="hn-logo">${LOGO_MONO}</div>
            <table class="hn-info">${nm ? `<tr><td>Pembeli</td><td>${esc(nm)}</td></tr>` : ''}<tr><td>Tanggal</td><td>${tglJam(now)}</td></tr></table>
            <div class="garis"></div>
            ${rows.length ? `<table class="hn-t"><colgroup><col><col style="width:26px"><col style="width:78px"></colgroup>${rows.map(r => `<tr><td colspan="3">Pupuk ${esc(NAMA[r.k])}</td></tr><tr><td class="hn-d">${n(r.q)} sak x Rp. ${n(r.hs)}</td><td class="hn-rp">Rp.</td><td class="hn-v">${n(r.sub)}</td></tr>`).join('')}</table>` : '<div class="mut c">belum ada</div>'}
            <div class="garis"></div>
            <table class="hn-t"><colgroup><col><col style="width:26px"><col style="width:78px"></colgroup>${kl ? `<tr><td>Harga pupuk</td><td class="hn-rp">Rp.</td><td class="hn-v">${n(tot)}</td></tr><tr><td colspan="3">Koli</td></tr><tr><td class="hn-d">${n(rows.reduce((a, r) => a + r.q, 0))} sak x Rp. ${n(koli)}</td><td class="hn-rp">Rp.</td><td class="hn-v">${n(kl)}</td></tr>` : ''}
            <tr class="hn-tot"><td>Total</td><td class="hn-rp">Rp.</td><td class="hn-v">${n(tot + kl)}</td></tr></table>`;
        };
        const calc = () => {
          let hrg = 0, sk = 0; rowsNow = [];
          KODE.forEach(k => {
            const hs = hSak(k, mode); $(`[data-hs=${k}]`, d).textContent = `${rp(hs)} /sak`;
            const q = Number($(`[data-h=${k}]`, d).value) || 0, v = q * hs; hrg += v; sk += q; $(`[data-o=${k}]`, d).textContent = rp(v);
            if (q > 0) rowsNow.push({ k, q, hs, sub: v });
          });
          const kl = pakaiKoli ? sk * koli : 0, tot = hrg + kl; totNow = tot;
          $('#hSak', d).textContent = sk; $('#hSak2', d).textContent = sk; $('#hKoliR', d).style.display = pakaiKoli ? '' : 'none';
          $('#hHrg', d).textContent = rp(hrg); $('#hKoli', d).textContent = rp(kl); $('#hTot', d).textContent = rp(tot);
          const b = Number($('#hBayar', d).value) || 0; $('#hKem', d).textContent = rp(Math.max(0, b - tot));
          $('#hcKet', d).textContent = (mode === 'luar' ? 'harga luar' : 'harga resmi') + (pakaiKoli ? ' · koli ditulis terpisah' : ' · tanpa koli');
          $('#hNota', d).innerHTML = nota(rowsNow, hrg, kl);
        };
        const wireSeg = (id, f) => $$(`#${id} button`, d).forEach(b => b.onclick = () => { $$(`#${id} button`, d).forEach(x => x.classList.toggle('on', x === b)); f(b.dataset.v); calc(); });
        wireSeg('hcM', v => { mode = v; lsSet('hcMode', v); });
        wireSeg('hcK', v => { pakaiKoli = v === '1'; lsSet('hcKoli', v); });
        $$('input', d).forEach(i => i.oninput = calc);
        $('#hReset', d).onclick = () => { $$('input', d).forEach(i => i.value = ''); calc(); };
        $('#hCetak', d).onclick = () => {
          if (!rowsNow.length) return toast('Isi jumlah sak dulu');
          $('#nota').innerHTML = `<div class="hn-print">${$('#hNota', d).innerHTML}</div><p style="height:30px"></p>`;
          document.body.classList.add('printing'); window.print(); setTimeout(() => document.body.classList.remove('printing'), 500);
        };
        calc(); $('[data-h]', d).focus();
      }
    });
}

// ===== impor penjualan dari screenshot "Rekap Penyaluran > Rincian Penyaluran" =====
// Komoditas tidak ada di rekap: dipilih urut Padi → Jagung → lainnya, yang sisa kuotanya cukup (dihitung berurutan dari transaksi terlama).
const URUT_KOM = k => /padi/i.test(k || '') ? 0 : /jagung/i.test(k || '') ? 1 : 2;
export function openImporRekap() {
  if (!isAdmin()) return toast('Hanya admin');
  let rows = [], opsi = { rc: false, ambil: false };
  const baca = async (files, st) => {
    const { data: { session } } = await sb.auth.getSession(); if (!session) throw new Error('Belum login');
    const hasil = [];
    for (let i = 0; i < files.length; i++) {
      st(`AI membaca gambar ${i + 1} dari ${files.length}…`);
      const gambar = await kecilkan(files[i], 900);
      const res = await fetch(SCAN_AI, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ gambar, jenis: 'rekap' }) });
      const j = await res.json().catch(() => ({})); if (!res.ok || !j.data) throw new Error(j.error || 'AI tidak menjawab');
      hasil.push(...(j.data.transaksi || []));
    }
    return hasil;
  };
  const PREF = ((S.pen.find(x => NO_RE.test(x.no_pesanan)) || {}).no_pesanan || '').split('\\')[0];
  const susun = list => {
    const seen = new Set(), out = [];
    for (const t of list) {
      const no = String(t.no_pesanan || '').trim().replace(/^#/, '').replace(/\s+/g, '').replace(/\//g, '\\').toUpperCase();
      const nik = String(t.nik || '').replace(/\D/g, '');
      if (!no || seen.has(no)) continue; seen.add(no);
      { const [pf, sf] = no.split('\\'); if (pf && sf && PREF && pf !== PREF && canon(pf) === canon(PREF)) t._no = PREF + '\\' + sf; }
      const items = {}; for (const p of t.pupuk || []) { const k = kodeProduk(p.kode) || (/^UN/i.test(p.kode) ? 'urea' : /^NPK/i.test(p.kode) ? 'phonska' : /^ORG/i.test(p.kode) ? 'organik' : null); const kg = Number(String(p.kg ?? '').replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.')); if (k && kg > 0) items[k] = (items[k] || 0) + kg; }
      const tgl = /^\d{4}-\d{2}-\d{2}$/.test(t.tanggal || '') ? t.tanggal + 'T' + (/^\d{1,2}[:.]\d{2}$/.test(t.jam || '') ? t.jam.replace('.', ':').padStart(5, '0') : '08:00') : '';
      const pt = Number(t.periode) || Number((/(?:MT|PT|periode tanam)\s*(\d)/i.exec(t.komoditas || '') || [])[1]);
      const kom = (/(padi|jagung|tebu)/i.exec(t.komoditas || '') || [])[1];
      out.push({ no: t._no || no, nik, nama: t.nama || '', poktan: t.poktan || '', tgl, items, pilih: true, pt: pt >= 1 && pt <= 3 ? pt : ptDari(tgl || new Date()), ptAI: pt >= 1 && pt <= 3, kom });
    }
    // terlama dulu, supaya sisa kuota dihitung berurutan
    out.sort((a, b) => (a.tgl + a.no).localeCompare(b.tgl + b.no));
    const sisa = {}, sisaP = {}, pakai = {};   // id_data -> sisa kuota berjalan (setahun & per periode)
    for (const r of out) {
      if (S.sale[r.no]) { r.status = 'ada'; r.pilih = false; continue; }
      if (r.nik.length !== 16) { r.status = 'nik'; r.pilih = false; continue; }
      let cand = (S.byNik[r.nik] || []).filter(p => !p.pindah);
      const sp = cand.filter(p => (p.poktan || '').toLowerCase() === r.poktan.toLowerCase()); if (sp.length) cand = sp;
      if (!cand.length) { r.status = 'petani'; r.pilih = false; continue; }
      cand.sort((a, b) => URUT_KOM(a.komoditas) - URUT_KOM(b.komoditas));
      if (r.kom) { const ck = cand.filter(p => new RegExp(r.kom, 'i').test(p.komoditas || '')); if (ck.length) cand = ck; }
      r.cand = cand;
      for (const p of cand) { sisa[p.id_data] ||= Object.fromEntries(KODE.map(k => [k, p.q[k] - p.in[k]])); sisaP[p.id_data] ||= [1, 2, 3].map(pt => sisaPt(p, pt)); }
      const cukup = p => KODE.every(k => !(r.items[k] > 0) || sisa[p.id_data][k] >= r.items[k] - 1e-9);
      // periode: utamakan alokasi periode transaksi (Padi dulu lalu Jagung); bila tidak ada, cukup sisa setahun
      const cukupPt = (p, pt) => !p.pt || KODE.every(k => !(r.items[k] > 0) || batasPt(p, pt, k) - (pakai[p.id_data + '|' + pt + '|' + k] || 0) >= r.items[k] - 1e-9);
      let p = cand.find(x => cukup(x) && cukupPt(x, r.pt));
      if (!p && !r.ptAI) for (const pt of [1, 2, 3]) { p = cand.find(x => cukup(x) && x.pt && cukupPt(x, pt)); if (p) { r.pt = pt; r.lainPt = true; break; } }
      if (!p) { p = cand.find(cukup); if (p && p.pt) r.lebihPt = true; }
      r.id = (p || cand[0]).id_data; r.status = p ? 'ok' : 'kuota';
      { const pp = S.pid[r.id], nw = ptDari(r.tgl || new Date()); r.surat = !!pp?.pt && KODE.some(k => (r.items[k] || 0) > rincianBatasPt(pp, r.pt, k, undefined, nw).bebas - (pakai[r.id + '|' + r.pt + '|' + k] || 0) + 1e-9); }
      if (!S.pid[r.id].pindah) for (const k of KODE) { sisa[r.id][k] -= r.items[k] || 0; const key = r.id + '|' + r.pt + '|' + k; pakai[key] = (pakai[key] || 0) + (r.items[k] || 0); }
      r.bf = sum(S.pid[r.id].bi) > 0;
    }
    return out.reverse();   // tampil terbaru di atas
  };
  const ST = { ok: ['ok', 'siap'], kuota: ['bad', 'melebihi sisa kuota'], ada: ['mut', 'sudah ada'], nik: ['bad', 'NIK tidak terbaca'], petani: ['bad', 'petani tidak ditemukan'] };
  const pupuk = it => KODE.filter(k => it[k] > 0).map(k => `<span class="c-${k}"><i class="dot"></i>${NAMA[k]} ${n(it[k])}</span>`).join(' ');
  const tabel = () => rows.length ? `<div class="mut sm" style="margin:4px 0 8px">${rows.filter(r => r.status === 'ok').length} siap · ${rows.filter(r => r.status === 'ada').length} sudah ada · ${rows.filter(r => !['ok', 'ada'].includes(r.status)).length} perlu dicek</div>
    <div class="rk-list">${rows.map((r, i) => `<div class="rk ${r.status}"><label class="rk-c"><input type="checkbox" data-rp="${i}" ${r.pilih ? 'checked' : ''} ${['ada', 'nik', 'petani'].includes(r.status) ? 'disabled' : ''}></label>
      <div class="grow"><div class="rk-h"><b>${esc(S.pid[r.id]?.nama || r.nama)}</b><span class="tag ${ST[r.status][0]}">${ST[r.status][1]}</span>${r.bf ? '<span class="tag warn">ada belum input</span>' : ''}${S.pid[r.id]?.pt ? `<span class="tag">PT ${r.pt}</span>` : ''}${r.surat || r.lebihPt ? '<span class="tag warn">perlu surat pernyataan</span>' : ''}</div>
        <div class="mut sm">${esc(r.no)} · ${r.tgl ? tglJam(r.tgl + ':00+07:00') : '-'} · ${esc(r.poktan)}</div>
        <div class="sm rk-p">${pupuk(r.items)}</div>
        ${r.cand ? `<select class="in sm-in" data-rk="${i}">${r.cand.map(p => `<option value="${p.id_data}" ${p.id_data === r.id ? 'selected' : ''}>${esc(p.komoditas || '-')} · sisa ${KODE.filter(k => p.q[k] > 0).map(k => NAMA[k][0] + ' ' + n(p.q[k] - p.in[k])).join(', ')}</option>`).join('')}</select>` : ''}</div></div>`).join('')}</div>` : '';
  openDrawer(`<p class="mut sm">Pilih screenshot <b>Rekap Penyaluran → Rincian Penyaluran</b> (boleh beberapa). Komoditas dipilih otomatis: Padi dulu, lalu Jagung, yang sisa kuotanya cukup. Periode tanam mengikuti tanggal transaksi (PT I Jan–Apr, II Mei–Agu, III Sep–Des) bila tidak tertulis di screenshot. Periksa sebelum menyimpan.</p>
    <label class="btn" style="cursor:pointer">${I.camera} Pilih screenshot<input type="file" accept="image/*" multiple id="rkF" hidden></label> <span class="sm mut" id="rkSt"></span>
    <div class="rk-o"><label><input type="checkbox" id="rkRc"> Isi rencana = input</label><label><input type="checkbox" id="rkAm"> Langsung diambil saat transaksi</label><span class="mut">Bila tidak dicentang, hanya input i-pubers yang disimpan; rencana & pengambilan diisi nanti.</span></div>
    <div id="rkT"></div>`,
    {
      title: 'Impor dari rekap penyaluran', footer: '<button class="btn" data-close>Batal</button><button class="btn pri" id="rkOk" disabled>Simpan</button>', onOpen: d => {
        const gambar = () => {
          $('#rkT', d).innerHTML = tabel(); const n2 = rows.filter(r => r.pilih).length; $('#rkOk', d).disabled = !n2; $('#rkOk', d).textContent = n2 ? `Simpan ${n2} transaksi` : 'Simpan';
          $$('[data-rp]', d).forEach(c => c.onchange = () => { rows[c.dataset.rp].pilih = c.checked; gambar(); });
          $$('[data-rk]', d).forEach(s => s.onchange = () => { const r = rows[s.dataset.rk]; r.id = Number(s.value); r.status = 'ok'; r.bf = sum(S.pid[r.id].bi) > 0; gambar(); });
        };
        $('#rkRc', d).onchange = e => opsi.rc = e.target.checked; $('#rkAm', d).onchange = e => opsi.ambil = e.target.checked;
        $('#rkF', d).onchange = async e => {
          const fs = [...e.target.files]; if (!fs.length) return; const st = t => $('#rkSt', d).textContent = t;
          try { rows = susun(await baca(fs, st)); st(`${rows.length} transaksi terbaca.`); gambar(); } catch (er) { st('Gagal: ' + er.message); }
        };
        $('#rkOk', d).onclick = async () => {
          const pil = rows.filter(r => r.pilih).reverse(); if (!pil.length) return;
          if (pil.some(r => r.status === 'kuota') && !confirm('Ada transaksi yang melebihi sisa kuota. Tetap simpan?')) return;
          const b = $('#rkOk', d); b.disabled = true; let ok = 0, gagal = [];
          for (const r of pil) {
            b.textContent = `Menyimpan ${ok + gagal.length + 1}/${pil.length}…`;
            const tg = fromLocal(r.tgl);
            const items = KODE.filter(k => r.items[k] > 0).map(k => ({ id_produk: S.byKode[k].id, inp: r.items[k], rc: opsi.rc ? r.items[k] : 0 }));
            const picks = opsi.rc && opsi.ambil ? [{ tgl: tg, ...Object.fromEntries(KODE.map(k => [k, r.items[k] || 0])) }] : [];
            const { error } = await sb.rpc('simpan_penjualan2', { p: { no: r.no, periode: S.pid[r.id]?.pt ? r.pt : null, kios: S.kios, id_data: r.id, tanggal: tg, ket: 'impor rekap', items, picks } });
            if (error) gagal.push(r.no + ': ' + error.message); else { ok++; r.status = 'ada'; r.pilih = false; }
          }
          toast(`${ok} transaksi tersimpan${gagal.length ? ', ' + gagal.length + ' gagal' : ''}`);
          if (gagal.length) { alert('Gagal disimpan:\n' + gagal.join('\n')); b.disabled = false; gambar(); }
          await done(); if (!gagal.length) closeDrawer();
        };
      }
    });
}

// ===== nota untuk dibagikan (WhatsApp) — gambar seperti bukti penyaluran i-Pubers =====
let fontNota = null;
async function muatFontNota() {
  if (fontNota) return fontNota;
  const url = w => `https://cdn.jsdelivr.net/npm/@fontsource/plus-jakarta-sans@5/files/plus-jakarta-sans-latin-${w}-normal.woff2`;
  fontNota = Promise.all([500, 700].map(w => new FontFace('NotaJakarta', `url(${url(w)})`, { weight: String(w) }).load().then(f => document.fonts.add(f)))).then(() => 'NotaJakarta').catch(() => 'system-ui');
  return fontNota;
}
export async function bagikanNota(no) {
  const pj = S.sale[no]; if (!pj) return toast('Penjualan tidak ditemukan');
  toast('Menyiapkan nota…');
  const FF = await muatFontNota(), F_ = (w, px) => `${w} ${px}px ${FF}, system-ui, sans-serif`;
  const rows = S.det.filter(r => r.no_pesanan === no).map(r => ({ nama: String(S.byId[r.id_produk]?.nama || r.nama_produk || '').replace(/^pupuk\s+/i, ''), q: Number(r.jumlah), h: Number(r.harga_satuan), sub: Number(r.subtotal) }));
  const total = rows.reduce((a, r) => a + r.sub, 0);
  let ttd = null;
  try { const u = pj.nik ? await ttdUrl(pj.nik) : ''; const src = u || (pj.ttd_path ? (await sb.storage.from('ttd').createSignedUrl(pj.ttd_path, 600)).data?.signedUrl : ''); if (src) ttd = await createImageBitmap(await (await fetch(src)).blob()); } catch { ttd = null; }
  const rpx = v => 'Rp ' + Math.round(v).toLocaleString('id-ID'), nn = v => Number(v).toLocaleString('id-ID');
  const d = new Date(pj.tanggal_waktu), bln = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
  const tgl = `${jam(pj.tanggal_waktu).replace(':', '.')}  •  ${bln}`;
  const W = 1036, RH = 98, PH = 138, TH = 110;
  const cardTop = 148, cardH = RH * 3 + PH * rows.length + TH + 380, H = cardTop + cardH + 150;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const T = (t, x, y, font, col, al = 'left') => { g.font = font; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const INK = '#1c1c1c', MUT = '#5d5d5d', LINE = '#ececec';
  g.fillStyle = '#f2f2f2'; rr(0, 0, W, H, 26); g.fill();
  const s = S.set;
  T(`${String(s.nama_kios || 'Kios').toUpperCase()}${s.kode_kios ? '  ·  ' + s.kode_kios : ''}`, 40, 58, F_(700, 38), INK);
  T(`Bukti penyaluran pupuk bersubsidi  ·  ${no}`, 40, 101, F_(500, 32), MUT);
  g.fillStyle = '#fff'; rr(6, cardTop, W - 12, cardH, 30); g.fill();
  let y = cardTop;
  const garis = yy => { g.fillStyle = LINE; g.fillRect(6, yy, W - 12, 2); };
  const baris = (l, v) => { T(l, 40, y + RH / 2, F_(500, 32), MUT); T(v, W - 40, y + RH / 2, F_(700, 32), INK, 'right'); y += RH; garis(y); };
  baris('Tanggal', tgl); baris('Penerima manfaat', pj.nama_petani || '-'); baris('NIK', pj.nik || '-');
  for (const r of rows) { T(r.nama, 40, y + 48, F_(700, 34), INK); T(`${nn(r.q)} kg × ${rpx(r.h)}`, 40, y + 92, F_(500, 32), MUT); T(rpx(r.sub), W - 40, y + PH / 2, F_(500, 33), INK, 'right'); y += PH; garis(y); }
  T('Total pembayaran', 40, y + TH / 2, F_(700, 34), INK); T(rpx(total), W - 40, y + TH / 2, F_(700, 44), INK, 'right'); y += TH; garis(y);
  T('Tanda tangan penerima manfaat', 40, y + 56, F_(500, 32), MUT);
  const bx = 40, by = y + 98, bw = W - 80, bh = 240;
  g.strokeStyle = '#d9d9d9'; g.lineWidth = 2; rr(bx, by, bw, bh, 26); g.stroke();
  if (ttd) { const sc = Math.min((bw - 60) / ttd.width, (bh - 40) / ttd.height, 1.6), tw = ttd.width * sc, th = ttd.height * sc; g.drawImage(ttd, bx + (bw - tw) / 2, by + (bh - th) / 2, tw, th); }
  T('Terima kasih. Simpan struk ini sebagai bukti penyaluran pupuk', W / 2, cardTop + cardH + 48, F_(500, 30), MUT, 'center');
  T('bersubsidi.', W / 2, cardTop + cardH + 92, F_(500, 30), MUT, 'center');
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  const file = new File([blob], `Nota_${no.replace(/\\/g, '-')}.jpg`, { type: 'image/jpeg' });
  // pratinjau dulu; tombol Bagikan memanggil menu bagikan HP (WhatsApp, dll.) langsung dari ketukan
  const url = URL.createObjectURL(blob), bisa = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  openDrawer(`<img src="${url}" alt="Nota ${esc(no)}" style="width:100%;border-radius:12px;display:block">`, {
    title: 'Bagikan nota', footer: `<button class="btn" id="nsSave">${I.download} Simpan gambar</button>${bisa ? `<button class="btn pri" id="nsShare">${I.share} Bagikan (WA)</button>` : ''}`,
    onOpen: d => {
      $('#nsSave', d).onclick = () => { const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); toast('Gambar nota disimpan'); };
      const b = $('#nsShare', d); if (b) b.onclick = async () => { try { await navigator.share({ files: [file], title: 'Nota ' + no }); } catch (e) { if (e.name !== 'AbortError') toast('Gagal membagikan: ' + e.message); } };
    },
  });
}
