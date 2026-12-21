-- 10_buka_tahun.sql — tutup tahun lama & buka tahun baru untuk satu kios
-- p_jalan = false: hanya ringkasan (pratinjau). p_jalan = true: dijalankan.
--  1. titipan (sudah input, belum diambil) di kios ini menjadi milik kios: dicatat sebagai pengurang rencana (baris diambil bertanda 'tutup')
--  2. petani kelompok tani yang dilayani kios ini per 1 Januari tahun baru disalin (kuota sama, DPT dikosongkan); sisa kuota lama hangus
--  3. stok awal tahun baru: gudang = stok fisik akhir tahun, i-pubers = stok i-pubers akhir tahun; harga & gudang belakang ikut dibawa
create or replace function public.buka_tahun(p_kios text, p_dari int, p_ke int, p_jalan boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tgl date := make_date(p_ke, 1, 1); v_tutup timestamptz := make_timestamptz(p_dari, 12, 31, 23, 59, 0, 'Asia/Jakarta');
  v_titip jsonb; v_pet int; v_stok jsonb; v_max bigint; v_n int := 0;
begin
  if not public.bisa_ubah(p_kios) then raise exception 'Hanya admin kios ini yang boleh menutup tahun'; end if;
  drop table if exists _titip, _pet, _stok;
  if p_ke <> p_dari + 1 then raise exception 'Tahun baru harus % (setelah %)', p_dari + 1, p_dari; end if;

  -- titipan per nota & produk
  create temp table _titip on commit drop as
  with rc as (select d.no_pesanan, d.id_produk, max(d.id_data) id_data, sum(d.jumlah) rc from diambil d where d.kios_id = p_kios and d.tahun = p_dari group by 1,2),
       ak as (select k.no_pesanan, x.id, sum(case x.kode when 'urea' then k.urea when 'phonska' then k.phonska when 'organik' then k.organik else k.za end) ak
              from keluar_gudang k cross join produk x where k.kios_id = p_kios and k.tahun = p_dari group by 1,2)
  select rc.no_pesanan, rc.id_produk, rc.id_data, rc.rc - coalesce(ak.ak,0) sisa from rc left join ak on ak.no_pesanan = rc.no_pesanan and ak.id = rc.id_produk
  where rc.rc - coalesce(ak.ak,0) > 0;
  select coalesce(jsonb_object_agg(kode, kg), '{}') into v_titip from (select x.kode, sum(t.sisa) kg from _titip t join produk x on x.id = t.id_produk group by 1) q;

  -- petani yang disalin
  create temp table _pet on commit drop as
  select p.* from petani p where p.tahun = p_dari and public.kios_poktan(p.poktan, v_tgl) = p_kios
    and not exists (select 1 from petani b where b.tahun = p_ke and b.nik is not distinct from p.nik and b.komoditas is not distinct from p.komoditas and b.poktan is not distinct from p.poktan);
  select count(*) into v_pet from _pet;

  -- stok akhir tahun per produk
  create temp table _stok on commit drop as
  select x.id, x.kode, coalesce(pk.harga_jual, x.harga_jual) harga_jual, coalesce(pk.harga_luar, x.harga_luar) harga_luar, coalesce(pk.gudang_belakang,0) belakang,
    coalesce(pk.gudang_stok_awal,0)
      + coalesce((select sum(s.jumlah_masuk - coalesce(s.jumlah_kembali,0)) from stok s where s.kios_id = p_kios and s.tahun = p_dari and s.id_produk = x.id),0)
      - coalesce((select sum(case x.kode when 'urea' then k.urea when 'phonska' then k.phonska when 'organik' then k.organik else k.za end) from keluar_gudang k where k.kios_id = p_kios and k.tahun = p_dari),0)
      - coalesce((select sum(case x.kode when 'urea' then b.urea when 'phonska' then b.phonska when 'organik' then b.organik else b.za end) from blum_foto b where b.kios_id = p_kios and b.tahun = p_dari),0)
      - coalesce((select sum(d.jumlah) from detail_lk d where d.kios_id = p_kios and d.tahun = p_dari and d.id_produk = x.id),0)
      + coalesce((select sum(d.jumlah) from dlk_masuk d where d.kios_id = p_kios and d.tahun = p_dari and d.id_produk = x.id),0) fisik,
    coalesce(pk.stok_awal,0)
      + coalesce((select sum(s.jumlah_masuk - coalesce(s.jumlah_kembali,0)) from stok s where s.kios_id = p_kios and s.tahun = p_dari and s.id_produk = x.id),0)
      - coalesce((select sum(d.jumlah) from detail d where d.kios_id = p_kios and d.tahun = p_dari and d.id_produk = x.id),0) sistem
  from produk x left join produk_kios pk on pk.kios_id = p_kios and pk.tahun = p_dari and pk.id_produk = x.id;
  select jsonb_object_agg(kode, jsonb_build_object('fisik', fisik, 'sistem', sistem)) into v_stok from _stok;

  if p_jalan then
    insert into diambil(id_diambil,no_pesanan,id_produk,id_data,nomor_urut,tanggal_waktu,nama_petani,nik,nama_poktan,komoditas,nama_produk,jumlah,harga_satuan,subtotal,tahun,kios_id)
    select 'tutup-'||t.no_pesanan||'-'||t.id_produk, t.no_pesanan, t.id_produk, t.id_data, 'tutup', v_tutup, s.nama_petani, s.nik, s.nama_poktan, s.komoditas, x.nama, -t.sisa, 0, 0, p_dari, p_kios
    from _titip t join penjualan s on s.no_pesanan = t.no_pesanan join produk x on x.id = t.id_produk
    on conflict (id_diambil) do nothing;
    select coalesce(max(id_data),0) into v_max from petani;
    insert into petani(id_data,tahun,nama,poktan,nik,alamat,tempat_lahir,tanggal_lahir,komoditas,luas_lahan,kuota_urea,kuota_phonska,kuota_organik,kuota_za,ttd_path)
    select v_max + row_number() over (order by id_data), p_ke, nama, poktan, nik, alamat, tempat_lahir, tanggal_lahir, komoditas, luas_lahan, kuota_urea, kuota_phonska, kuota_organik, kuota_za, ttd_path from _pet;
    get diagnostics v_n = row_count;
    insert into produk_kios(kios_id,tahun,id_produk,harga_jual,harga_luar,stok_awal,gudang_stok_awal,gudang_belakang)
    select p_kios, p_ke, id, harga_jual, harga_luar, sistem, fisik, belakang from _stok
    on conflict (kios_id,tahun,id_produk) do update set stok_awal = excluded.stok_awal, gudang_stok_awal = excluded.gudang_stok_awal, gudang_belakang = excluded.gudang_belakang,
      harga_jual = coalesce(produk_kios.harga_jual, excluded.harga_jual), harga_luar = coalesce(produk_kios.harga_luar, excluded.harga_luar);
    insert into pengaturan(kios_id, kunci, nilai, keterangan) values (p_kios, 'tutup_tahun_'||p_dari, now()::text, 'Waktu tutup tahun') on conflict (kios_id, kunci) do update set nilai = excluded.nilai;
  end if;
  return jsonb_build_object('titipan_kg', v_titip, 'nota_titipan', (select count(distinct no_pesanan) from _titip), 'petani', v_pet, 'petani_disalin', v_n, 'stok', v_stok,
    'sudah_ditutup', (select nilai from pengaturan where kios_id = p_kios and kunci = 'tutup_tahun_'||p_dari));
end $$;
revoke all on function public.buka_tahun(text,int,int,boolean) from public, anon;
grant execute on function public.buka_tahun(text,int,int,boolean) to authenticated;

-- kelompok tani baru (belum punya kios) otomatis milik kios pengguna yang pertama memasukkannya
create or replace function public.poktan_baru() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.poktan is not null and not exists (select 1 from poktan_kios where poktan = new.poktan) and public.me_kios() is not null then
    insert into poktan_kios(poktan, kios_id) values (new.poktan, public.me_kios());
  end if;
  return new;
end $$;
drop trigger if exists poktan_baru on public.petani;
create trigger poktan_baru before insert or update of poktan on public.petani for each row execute function public.poktan_baru();
