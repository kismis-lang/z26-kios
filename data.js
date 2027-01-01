import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { KODE, tglWIB, setTahunAktif } from './util.js';

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const S = { tahun: Number((() => { try { return localStorage.getItem('tahun') } catch { return null } })()) || new Date().getFullYear(), tahunList: [], user: null, prof: null, produk: [], set: {}, petani: [], pen: [], stok: [], loaded: false };

export const isMgr = () => S.prof && S.prof.status === 'approved' && (S.prof.role === 'admin' || S.prof.role === 'owner');
// admin hanya bisa mengubah data kios miliknya (admin utama: semua kios)
export const isAdmin = () => S.prof && S.prof.status === 'approved' && S.prof.role === 'admin' && (S.prof.super || S.prof.kios_id === S.kios);
export const isSuper = () => !!(S.prof && S.prof.status === 'approved' && S.prof.super);
export const bisaPindahKios = () => !!(S.prof && (S.prof.super || S.prof.lihat_lain));
// kios koperasi (KDMP): barang dibayar pusat, admin menyetor ke kasir & punya pembukuan sendiri
export const isKoperasi = () => S.set?.mode_keuangan === 'koperasi';
export const namaKios = id => S.kiosList?.find(k => k.id === id)?.nama || id || '';
export const z = () => ({ urea: 0, phonska: 0, organik: 0, za: 0 });
export const sum = o => KODE.reduce((a, k) => a + (Number(o[k]) || 0), 0);

// PostgREST membatasi 1000 baris per permintaan, jadi ambil bertahap (dengan urutan tetap).
export async function all(table, select = '*', ord, mod) {
  const out = []; const step = 1000;
  for (let from = 0; ; from += step) {
    let q = sb.from(table).select(select);
    if (mod) q = mod(q);
    if (ord) q = q.order(ord);
    const { data, error } = await q.range(from, from + step - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < step) break;
  }
  return out;
}

export async function loadProfile() {
  const { data: { session } } = await sb.auth.getSession();
  S.user = session?.user || null;
  if (!S.user) { S.prof = null; return; }
  const { data } = await sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle();
  S.prof = data;
  // kios aktif: pilihan terakhir (bila boleh pindah kios), selain itu kios milik pengguna
  let k = null; try { k = localStorage.getItem('kios'); } catch { }
  S.kios = (data && (data.super || data.lihat_lain) && k) ? k : (data?.kios_id || 'misfalah');
}

const yr = () => q => q.eq('tahun', S.tahun);
export async function loadTahun() {
  const r = await all('petani', 'tahun', 'tahun,id_data');
  S.tahunList = [...new Set([...r.map(x => x.tahun), S.tahun])].sort((a, b) => b - a);
}
export async function loadAll() {
  setTahunAktif(S.tahun);
  await loadTahun();
  const ks = () => q => q.eq('tahun', S.tahun).eq('kios_id', S.kios);
  const [kiosList, pk, pkios, produk, set, petani, pen, det, amb, kg, bf, stok, dlk, dlm, lk, lkm] = await Promise.all([
    all('kios', '*', 'urut'), all('poktan_kios', '*', 'id'), all('produk_kios', '*', 'id_produk', ks()),
    all('produk', '*', 'id'), all('pengaturan', '*', 'kunci', q => q.eq('kios_id', S.kios)),
    all('petani', '*', 'id_data', yr()),
    all('penjualan', '*', 'no_pesanan', yr()),
    all('detail', 'id_detail,no_pesanan,id_produk,id_data,jumlah,harga_satuan,subtotal', 'id_detail', yr()),
    all('diambil', 'id_diambil,no_pesanan,id_produk,id_data,jumlah,nomor_urut', 'id_diambil', yr()),
    all('keluar_gudang', 'id_kg,no_pesanan,tanggal_waktu,id_data,urea,phonska,organik,za,kios_id', 'id_kg', yr()),
    all('blum_foto', '*', 'id_blmfoto', yr()),
    all('stok', '*', 'id_stok', ks()),
    all('detail_lk', '*', 'id_dlk', ks()), all('dlk_masuk', '*', 'id_dlkm', ks()),
    all('luar_kelompok', '*', 'id_lk', ks()), all('lk_masuk', '*', 'id_lkm', ks()),
  ]);
  try { S.kas = await all('kas_admin', '*', 'tanggal', ks()); } catch { S.kas = []; }
  if (!kiosList.some(k => k.id === S.kios)) S.kios = S.prof?.kios_id || kiosList[0]?.id;
  // harga & stok awal per kios per tahun menimpa nilai bawaan produk
  const pkM = Object.fromEntries(pkios.map(r => [r.id_produk, r]));
  for (const p of produk) { const o = pkM[p.id]; Object.assign(p, { stok_awal: 0, gudang_stok_awal: 0, gudang_belakang: 0 }); if (o) for (const f of ['harga_jual', 'harga_luar', 'stok_awal', 'gudang_stok_awal', 'gudang_belakang']) if (o[f] != null) p[f] = o[f]; }
  Object.assign(S, { kiosList, pkAll: pk, produk, petaniRaw: petani, penRaw: pen, det, amb, kg, bf, stok, dlk, dlm, lk, lkm });
  await loadBerkas();
  S.set = Object.fromEntries(set.map(r => [r.kunci, r.nilai]));
  S.byKode = Object.fromEntries(produk.map(p => [p.kode, p]));
  S.byId = Object.fromEntries(produk.map(p => [p.id, p]));
  compute(); S.loaded = true;
}

// muat ulang tabel transaksi saja (setelah simpan/ubah)
export async function reloadTx() {
  const [petani, pen, det, amb, kg, bf] = await Promise.all([
    all('petani', '*', 'id_data', yr()), all('penjualan', '*', 'no_pesanan', yr()),
    all('detail', 'id_detail,no_pesanan,id_produk,id_data,jumlah,harga_satuan,subtotal', 'id_detail', yr()),
    all('diambil', 'id_diambil,no_pesanan,id_produk,id_data,jumlah,nomor_urut', 'id_diambil', yr()),
    all('keluar_gudang', 'id_kg,no_pesanan,tanggal_waktu,id_data,urea,phonska,organik,za,kios_id', 'id_kg', yr()),
    all('blum_foto', '*', 'id_blmfoto', yr()),
  ]);
  Object.assign(S, { petaniRaw: petani, penRaw: pen, det, amb, kg, bf }); compute();
}
export async function reloadAllData() { await loadAll(); }

// ===== hitung semua angka (aturan sama dengan AppSheet lama) =====
// input    = Detail         : jumlah yang diinput dari aplikasi resmi (dasar total harga & sisa kuota)
// rencana  = Diambil        : yang direncanakan diberikan ke petani (input - rencana = milik kios)
// ambil    = KeluarGudang   : yang benar-benar sudah diambil (bisa beberapa kali, beda tanggal/jam)
// belum ambil = rencana - ambil;  belum input = Blum Foto (diambil sebelum diinput)
// kios yang menangani kelompok tani pada tanggal tertentu (yyyy-mm-dd)
export function kiosPoktan(pk, tgl) { return (S.pkAll || []).filter(x => x.poktan === pk && x.mulai <= tgl && (!x.sampai || x.sampai >= tgl)).sort((a, b) => b.mulai.localeCompare(a.mulai))[0]?.kios_id || null; }
// kelompok tani yang pernah ditangani kios aktif dalam tahun aktif
const poktanKios = () => { const a = S.tahun + '-01-01', b = S.tahun + '-12-31'; return new Set((S.pkAll || []).filter(x => x.kios_id === S.kios && x.mulai <= b && (!x.sampai || x.sampai >= a)).map(x => x.poktan)); };
// Jumlah per petani (input, rencana, diambil, belum input semua kios) dipakai untuk kuota & DPT.
// Titipan (belum ambil), belum input, stok gudang & daftar penjualan hanya milik kios aktif.
export function compute() {
  const P = {}, SL = {}, PK = poktanKios(), now = tglWIB(new Date()), akhir = S.tahun + '-12-31', acuan = now < akhir ? now : akhir;
  const mine = r => (r.kios_id || 'misfalah') === S.kios;
  for (const r of S.petaniRaw) {
    if (S.pkAll && S.pkAll.length && r.poktan && !PK.has(r.poktan)) continue;
    const kn = kiosPoktan(r.poktan, acuan);
    P[r.id_data] = { ...r, kiosNow: kn, pindah: !!(kn && kn !== S.kios), q: { urea: +r.kuota_urea, phonska: +r.kuota_phonska, organik: +r.kuota_organik, za: +r.kuota_za }, in: z(), rc: z(), ak: z(), bi: z(), biAll: z(), ba: z(), bb: z(), sisa: z(), kios: z(), total: 0, n: 0, last: null, pt: r.kuota_pt ? Object.fromEntries(KODE.map(k => [k, (r.kuota_pt[k] || [0, 0, 0]).map(Number)])) : null, inPt: Object.fromEntries(KODE.map(k => [k, [0, 0, 0]])), baPt: Object.fromEntries(KODE.map(k => [k, [0, 0, 0]])) };
  }
  for (const r of S.penRaw) SL[r.no_pesanan] = { ...r, mine: mine(r), in: z(), rc: z(), ak: z(), ba: z(), bb: z(), picks: [] };
  const kd = id => S.byId[id]?.kode;
  for (const r of S.det) {
    const k = kd(r.id_produk); if (!k) continue; const v = +r.jumlah;
    const s = SL[r.no_pesanan]; if (s) s.in[k] += v;
    const p = P[r.id_data]; if (p) { p.in[k] += v; p.total += +r.subtotal; const pe = +s?.periode; if (pe >= 1 && pe <= 3) p.inPt[k][pe - 1] += v; }
  }
  for (const r of S.amb) {
    const k = kd(r.id_produk); if (!k) continue; const v = +r.jumlah;
    const s = SL[r.no_pesanan]; if (s) s.rc[k] += v;
    const p = P[r.id_data]; if (p) p.rc[k] += v;
  }
  for (const r of S.kg) {
    const s = SL[r.no_pesanan]; if (s) s.picks.push(r);
    for (const k of KODE) { const v = +r[k] || 0; if (s) s.ak[k] += v; const p = P[r.id_data]; if (p) p.ak[k] += v; }
  }
  // jatah yang dijual petani ke admin (KDMP): tidak diambil petani, tetap di gudang jadi milik admin
  for (const r of S.kas || []) { if (r.jenis !== 'beli' || !r.no_pesanan) continue; const s = SL[r.no_pesanan], k = kd(r.id_produk); if (!s || !k) continue; s.bb[k] += +r.jumlah || 0; const p = P[s.id_data]; if (p) p.bb[k] += +r.jumlah || 0; }
  for (const r of S.bf) { const p = P[r.id_data], m = mine(r); if (p) for (const k of KODE) { p.biAll[k] += +r[k] || 0; if (m) p.bi[k] += +r[k] || 0; } }
  for (const s of Object.values(SL)) {
    for (const k of KODE) s.ba[k] = Math.max(0, s.rc[k] - s.ak[k] - s.bb[k]);
    { const pe = +s.periode, pp = P[s.id_data]; if (pp && s.mine && pe >= 1 && pe <= 3) for (const k of KODE) pp.baPt[k][pe - 1] += s.ba[k]; }
    const p = P[s.id_data]; if (p) { p.n++; if (s.mine) for (const k of KODE) p.ba[k] += s.ba[k]; if (!p.last || s.tanggal_waktu > p.last) p.last = s.tanggal_waktu; }
    s.picks.sort((a, b) => String(a.tanggal_waktu).localeCompare(String(b.tanggal_waktu)));
  }
  for (const p of Object.values(P)) for (const k of KODE) { p.sisa[k] = p.q[k] - p.in[k]; p.kios[k] = p.in[k] - p.rc[k]; }
  S.pid = P; S.sale = SL;
  S.petani = Object.values(P);
  // terbaru di atas; bila jam & menitnya sama, urut no. pesanan (yang terakhir di atas)
  const menit = t => { const d = new Date(t); return isNaN(d) ? String(t || '') : d.toISOString().slice(0, 16); }, noUrut = t => String(t || '').split('\\').pop();
  S.penAll = Object.values(SL).sort((a, b) => menit(b.tanggal_waktu).localeCompare(menit(a.tanggal_waktu)) || (noUrut(b.no_pesanan) > noUrut(a.no_pesanan) ? 1 : noUrut(b.no_pesanan) < noUrut(a.no_pesanan) ? -1 : 0));
  S.pen = S.penAll.filter(s => s.mine);
  S.kgK = S.kg.filter(mine); S.bfK = S.bf.filter(mine); S.detK = S.det.filter(r => SL[r.no_pesanan]?.mine); S.ambK = S.amb.filter(r => SL[r.no_pesanan]?.mine);
  S.byNik = {};
  for (const p of S.petani) (S.byNik[p.nik || 'id' + p.id_data] ||= []).push(p);
}

// ===== periode tanam (juknis i-Pubers 2027) =====
// PT I Jan–Apr, PT II Mei–Agu, PT III Sep–Des (sesuai kesepakatan kios)
export const ptDari = (t = new Date()) => { const d = new Date(t); const m = isNaN(d) ? new Date().getMonth() : d.getMonth(); return m < 4 ? 1 : m < 8 ? 2 : 3; };
export const PT_BULAN = { 1: 'Jan–Apr', 2: 'Mei–Agu', 3: 'Sep–Des' };
// sisa alokasi petani per periode; `kecuali` = nota yang sedang diubah (jumlahnya dikembalikan)
// Kelebihan tebus di satu periode mengurangi alokasi periode sesudahnya (PT1 → PT2 → PT3).
export const SAK_KG = k => Number(S.byKode?.[k]?.berat_sak) || (k === 'organik' ? 40 : 50);
// Alokasi per periode. Aturan kios (juknis): bila alokasi suatu PT kurang dari 1 sak (50 kg urea/phonska/ZA, 40 kg organik),
// kekurangannya sampai genap 1 sak boleh ditebus sebagai transaksi PT berikutnya (meski belum waktunya) tanpa surat pernyataan.
// Sisa PT sebelumnya yang belum ditebus juga boleh ditebus di PT sesudahnya.
export const tambahSak = (p, k) => [0, 1, 2].map(i => { const a = p?.pt?.[k]?.[i] || 0; return a > 0 && a < SAK_KG(k) ? SAK_KG(k) - a : 0; });
function hitungPt(p, k, kecuali) {
  const rem = [0, 1, 2].map(i => p.pt[k]?.[i] || 0), tb = tambahSak(p, k);
  for (let i = 0; i < 3; i++) {
    let u = (p.inPt[k]?.[i] || 0) - (kecuali && +kecuali.periode === i + 1 ? kecuali.in[k] || 0 : 0);
    const ambil = (arr, j) => { const s = Math.min(u, Math.max(arr[j], 0)); arr[j] -= s; u -= s; };
    for (let j = i - 1; j >= 0 && u > 0; j--) ambil(tb, j);    // tambahan genap 1 sak dari PT sebelumnya (dipakai dulu)
    if (u > 0) ambil(rem, i);
    for (let j = i - 1; j >= 0 && u > 0; j--) ambil(rem, j);   // sisa PT sebelumnya
    for (let j = i + 1; j < 3 && u > 0; j++) ambil(rem, j);    // selebihnya mengurangi PT berikutnya
    rem[i] -= Math.max(u, 0);
  }
  return { rem, tb };
}
function sisaPtSemua(p, k, kecuali) { return hitungPt(p, k, kecuali).rem; }
export function sisaPt(p, pt, kecuali) {
  const o = z(); if (!p?.pt) return null;
  for (const k of KODE) o[k] = sisaPtSemua(p, k, kecuali)[pt - 1];
  return o;
}
// Rincian tebus di periode `pt` (now = periode berjalan menurut tanggal transaksi):
// - maks  : semua yang masih bisa ditebus (sisa PT itu + sisa PT sebelumnya + tambahan genap 1 sak dari PT sebelumnya);
// - bebas : yang boleh TANPA surat pernyataan = sisa PT berjalan + tambahan genap 1 sak dari PT tepat sebelumnya.
//   Menebus PT yang sudah lewat, atau alokasi PT yang belum waktunya, tetap bisa tetapi wajib surat pernyataan.
export function rincianBatasPt(p, pt, k, kecuali, now = ptDari()) {
  const { rem, tb } = hitungPt(p, k, kecuali), sebelum = a => a.slice(0, pt - 1).reduce((x, v) => x + Math.max(v, 0), 0);
  const sisaIni = Math.max(rem[pt - 1], 0), dulu = sebelum(rem), pinjam = sebelum(tb), pool = pt >= 2 ? Math.max(tb[pt - 2], 0) : 0;
  const bebas = pt < now ? 0 : (pt === now ? sisaIni : 0) + pool;
  return { sisaIni, dulu, pinjam, pool, bebas, maks: sisaIni + dulu + pinjam, batas: sisaIni + dulu + pinjam };
}
export function batasPt(p, pt, k, kecuali) { return p?.pt ? rincianBatasPt(p, pt, k, kecuali).maks : Infinity; }
export function bebasPt(p, pt, k, kecuali, now) { return p?.pt ? rincianBatasPt(p, pt, k, kecuali, now).bebas : Infinity; }
// periode bawaan: periode berjalan bila masih ada alokasinya, kalau tidak periode pertama yang masih ada sisa
export function ptBawaan(p, tgl, kecuali) {
  const now = ptDari(tgl); if (!p?.pt) return now;
  const bebas = pt => KODE.some(k => rincianBatasPt(p, pt, k, kecuali, now).bebas > 0), ada = pt => KODE.some(k => batasPt(p, pt, k, kecuali) > 0);
  if (bebas(now)) return now;
  const nx = [now + 1, now + 2].filter(x => x <= 3).find(bebas); if (nx) return nx;
  return ada(now) ? now : ([1, 2, 3].find(ada) || now);
}

// ===== ringkasan =====
export function ringkasHariIni() {
  const t = tglWIB(new Date());
  const list = S.pen.filter(p => tglWIB(p.tanggal_waktu) === t);
  return { n: list.length, omzet: list.reduce((a, b) => a + Number(b.total_harga), 0), in: list.reduce((a, b) => a + sum(b.in), 0), list };
}
export function totalBelum() {
  const ba = z(), bi = z(); let nBa = 0, nBi = 0;
  for (const s of S.pen) { const t = sum(s.ba); if (t > 0) nBa++; for (const k of KODE) ba[k] += s.ba[k]; }
  for (const p of S.petani) { if (sum(p.bi) > 0) nBi++; for (const k of KODE) bi[k] += p.bi[k]; }
  return { ba, bi, nBa, nBi };
}
// stok gudang: aturan sama dengan sheet Gudang
export function stokProduk() {
  return S.produk.map(pr => {
    const k = pr.kode, id = pr.id;
    const masuk = S.stok.filter(r => r.id_produk === id).reduce((a, r) => a + Number(r.jumlah_masuk) - Number(r.jumlah_kembali || 0), 0);
    const lkOut = S.dlk.filter(r => r.id_produk === id).reduce((a, r) => a + Number(r.jumlah), 0);
    const lkIn = S.dlm.filter(r => r.id_produk === id).reduce((a, r) => a + Number(r.jumlah), 0);
    const sm = (L, f) => L.reduce((a, r) => a + f(r), 0), isK = r => r.id_produk === id;
    const input = sm(S.detK.filter(isK), r => +r.jumlah), rencana = sm(S.ambK.filter(isK), r => +r.jumlah);
    const ambil = sm(S.kgK, r => +r[k] || 0), bi = sm(S.bfK, r => +r[k] || 0); let ba = 0;
    for (const s of S.pen) ba += s.ba[k];
    const awal = Number(pr.gudang_stok_awal), keluar = ambil + bi;
    const fisik = awal + masuk - keluar - lkOut + lkIn;           // stok nyata di gudang
    const sistem = Number(pr.stok_awal) + masuk - input;          // stok menurut input aplikasi resmi
    const belakang = (Number(pr.gudang_belakang) || 0) * (Number(pr.berat_sak) || 50);   // gudang_belakang disimpan dalam SAK
    const bbK = S.pen.reduce((a, s) => a + (s.bb?.[k] || 0), 0);   // dijual petani ke admin: bukan titipan lagi, jadi barang lebih milik admin
    const titip = rencana - ambil - bbK;   // sdh foto blm ambil (sama dengan AppSheet: total rencana − total diambil)
    const selisih = fisik - sistem, lebih = selisih - titip, thnLalu = Number(pr.stok_awal) - awal;
    return { pr, k, id, awal, awalIp: Number(pr.stok_awal), masuk, input, rencana, ambil, bi, ba, kios: input - rencana, lkOut, lkIn, keluar, fisik, sistem, selisih, belakang, depan: fisik - belakang, titip, lebih, thnLalu, sisaLebih: thnLalu + lkOut + lebih };
  });
}
export function perPoktan() {
  const m = {};
  for (const p of S.petani) {
    const o = m[p.poktan || '-'] ||= { nama: p.poktan || '-', niks: new Set(), q: z(), in: z(), rc: z(), ak: z() };
    o.niks.add(p.nik || p.id_data);
    for (const k of KODE) { o.q[k] += p.q[k]; o.in[k] += p.in[k]; o.rc[k] += p.rc[k]; o.ak[k] += p.ak[k]; }
  }
  return Object.values(m).sort((a, b) => a.nama.localeCompare(b.nama));
}
export function penjualan14Hari() {
  const out = []; const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 864e5), k = tglWIB(d);
    out.push({ k, label: k.slice(8), omzet: S.pen.filter(p => tglWIB(p.tanggal_waktu) === k).reduce((a, b) => a + Number(b.total_harga), 0) });
  }
  return out;
}

// berkas petani (ttd, KTP, KK, lain) — tidak per tahun, kunci = NIK
export async function loadBerkas() {
  try { S.berkas = await all('berkas', '*', 'created_at'); } catch { S.berkas = []; }
  S.bByNik = {}; for (const b of S.berkas) (S.bByNik[b.nik] ||= []).push(b);
}

// ===== hitungan uang kios koperasi (per nota) =====
// wajib setor = nilai input i-pubers + koli × sak input; petani bayar = nilai yang dibawa petani + koli × sak-nya;
// ditalangi admin = selisihnya + uang yang dibayar admin ke petani (jual jatah). Barang selisih (input − rencana) jadi milik admin.
export function uangNota(inn, rc, bayarPetani = 0, hargaOf = k => Number(S.byKode[k]?.harga_jual) || 0) {
  const koli = Number(S.set.koli_per_sak) || 0, b = k => Number(S.byKode[k]?.berat_sak) || 50;
  let nilaiIn = 0, nilaiRc = 0, sakIn = 0, sakRc = 0; const milik = {};
  for (const k of KODE) {
    const i = Number(inn[k]) || 0, r = Number(rc[k]) || 0, h = hargaOf(k);
    nilaiIn += i * h; nilaiRc += r * h; sakIn += i / b(k); sakRc += r / b(k); if (i - r) milik[k] = i - r;
  }
  const wajib = nilaiIn + koli * sakIn, petani = nilaiRc + koli * sakRc;
  return { koli, nilaiIn, nilaiRc, sakIn, sakRc, wajib, petani, talang: nilaiIn - nilaiRc + (Number(bayarPetani) || 0), milik };   // koli dibayar saat barang diambil, bukan bagian talangan
}
// harga per kg yang tercatat di nota (detail), bila tidak ada pakai harga sekarang
export const hargaNota = no => { const m = {}; for (const d of S.det) if (d.no_pesanan === no) { const k = S.byId[d.id_produk]?.kode; if (k) m[k] = Number(d.harga_satuan); } return k => m[k] ?? (Number(S.byKode[k]?.harga_jual) || 0); };
