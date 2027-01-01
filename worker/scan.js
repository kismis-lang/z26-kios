// z26-scan: membaca screenshot transaksi aplikasi pupuk resmi dengan AI (Cloudflare Workers AI).
// Hanya untuk pengguna aplikasi z26 yang sudah login & disetujui. Gambar tidak disimpan.
const SUPA = 'https://fprfhoxdixvdsiyypuen.supabase.co';
const KEY = 'sb_publishable_KyKxEo9n-SDcFXfxKuqeKg_bYEaMf30';
const ASAL = ['https://kismis-lang.github.io', 'https://z26-kios.pages.dev', 'http://localhost:8000', 'http://127.0.0.1:8000'];
const MODEL = ['@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/qwen/qwen3.8-27b'];

const PERINTAH = `Ini screenshot "Detail Transaksi" dari aplikasi penyaluran pupuk bersubsidi Indonesia (i-Pubers).
Baca dengan teliti dan jawab HANYA dengan satu objek JSON (tanpa teks lain, tanpa markdown) berbentuk:
{"no_pesanan":"","tanggal":"YYYY-MM-DD","jam":"HH:MM","jenis":"","metode":"","nama":"","nik":"","poktan":"","komoditas":"","periode":0,"kecamatan":"","produk":[{"nama":"","kg":0,"harga":0,"subtotal":0}],"total":0}
Aturan:
- no_pesanan: teks setelah tanda "#" di bawah "Transaksi Berhasil", salin persis termasuk garis miring terbalik "\\" (contoh S0CFJ1\\E004KS). Huruf O dan angka 0 dibedakan dari konteks: 6 karakter pertama biasanya kode kios.
- tanggal & jam dari "Tanggal Nota" (contoh "18.54 • 23 Desember 2026" -> tanggal "2026-12-23", jam "18:54").
- nik tepat 16 digit tanpa spasi.
- periode: angka periode/musim tanam (1, 2 atau 3) bila tertulis di dekat komoditas (mis. "Padi · MT 2", "Periode tanam 2"); 0 bila tidak ada.
- produk: setiap baris produk dengan beratnya dalam kg (angka saja, tanpa titik ribuan), harga = HET per kg, subtotal dalam rupiah (angka saja).
- total dalam rupiah (angka saja). Kosongkan ("" atau 0) bila tidak terlihat. Jangan menebak.`;

const PERINTAH_REKAP = `Ini screenshot daftar "Rekap Penyaluran - Rincian Penyaluran" dari aplikasi pupuk bersubsidi Indonesia (i-Pubers). Setiap kartu berisi: NIK (16 digit), nama petani, jam & tanggal (contoh "16.51 • 24 Des 2026"), daftar pupuk (contoh "NPKP 90 KG, ORGR 12 KG, UN46 75 KG"), no. pesanan (contoh S0CFJ1\\H004LC) dan nama kelompok tani.
Baca SEMUA kartu yang terlihat dari atas ke bawah. Jawab HANYA dengan satu objek JSON (tanpa teks lain, tanpa markdown):
{"transaksi":[{"nik":"","nama":"","tanggal":"YYYY-MM-DD","jam":"HH:MM","no_pesanan":"","poktan":"","komoditas":"","periode":0,"pupuk":[{"kode":"","kg":0}]}]}
Aturan: salin no_pesanan persis termasuk garis miring terbalik "\\" (huruf O dan angka 0 dibedakan: 6 karakter pertama kode kios, mis. S0CFJ1). kode pupuk salin apa adanya (NPKP, ORGR, UN46, ZA, dll), kg angka saja. komoditas & periode (1/2/3, dari tulisan "MT 1"/"PT 2"/"Periode tanam 3") isi bila tertulis di kartu, bila tidak kosongkan / 0. Lewati kartu yang terpotong sehingga no_pesanan atau NIK tidak terbaca lengkap. Jangan menebak.`;

const cors = o => ({ 'Access-Control-Allow-Origin': ASAL.includes(o) ? o : ASAL[0], 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' });
const json = (o, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors(o) } });

function ambilJSON(t) {
  if (t && typeof t === 'object') return t;
  t = String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Jawaban AI bukan JSON');
  return JSON.parse(t.slice(a, b + 1));
}
const teks = r => r?.response ?? r?.result?.response ?? r?.choices?.[0]?.message?.content ?? r;

export default {
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(o) });
    if (req.method !== 'POST') return json(o, { ok: true, layanan: 'z26-scan' });
    // pastikan pengguna z26 yang sudah disetujui
    const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!tok) return json(o, { error: 'Belum login' }, 401);
    const u = await fetch(SUPA + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + tok } });
    if (!u.ok) return json(o, { error: 'Sesi login tidak berlaku' }, 401);
    const uid = (await u.json()).id;
    const p = await fetch(`${SUPA}/rest/v1/profiles?select=status&id=eq.${uid}`, { headers: { apikey: KEY, Authorization: 'Bearer ' + tok } });
    const pr = p.ok ? await p.json() : [];
    if (pr[0]?.status !== 'approved') return json(o, { error: 'Akun belum disetujui' }, 403);

    const { gambar, jenis } = await req.json().catch(() => ({}));
    if (!gambar || !/^data:image\/(jpeg|png|webp);base64,/.test(gambar) || gambar.length > 4e6) return json(o, { error: 'Gambar tidak valid' }, 400);
    let galat = '';
    for (const m of MODEL) {
      try {
        const r = await env.AI.run(m, {
          messages: [{ role: 'user', content: [{ type: 'text', text: jenis === 'rekap' ? PERINTAH_REKAP : PERINTAH }, { type: 'image_url', image_url: { url: gambar } }] }],
          max_tokens: jenis === 'rekap' ? 4000 : 900, temperature: 0, ...(m.includes('qwen') ? { reasoning_effort: 'low' } : {}),
        });
        return json(o, { model: m, data: ambilJSON(teks(r)) });
      } catch (e) { galat = String(e.message || e); }
    }
    return json(o, { error: 'AI gagal membaca: ' + galat }, 502);
  },
};
