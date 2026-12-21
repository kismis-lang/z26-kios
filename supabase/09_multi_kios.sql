-- 09_multi_kios.sql — satu aplikasi untuk banyak kios (Misfalah, KDMP)
-- Data lama tidak dihapus: semua ditandai milik 'misfalah'. Cadangan: skema cadangan_20261221.

-- ===== kios & penempatan kelompok tani =====
create table if not exists public.kios (id text primary key, nama text not null, urut int default 0);
insert into public.kios(id, nama, urut) values ('misfalah','Kios Misfalah',1), ('kdmp','KDMP (Koperasi Desa Merah Putih)',2) on conflict (id) do nothing;

create table if not exists public.poktan_kios (
  id bigserial primary key, poktan text not null, kios_id text not null references public.kios(id),
  mulai date not null default '2000-01-01', sampai date
);
insert into public.poktan_kios(poktan, kios_id, mulai, sampai)
select nama, 'misfalah', '2000-01-01', case when nama = 'Tani Makmur I' then date '2026-11-30' end from public.poktan
where not exists (select 1 from public.poktan_kios);
insert into public.poktan_kios(poktan, kios_id, mulai)
select 'Tani Makmur I', 'kdmp', '2026-12-01' where not exists (select 1 from public.poktan_kios where kios_id='kdmp');

-- ===== pengguna =====
alter table public.profiles add column if not exists kios_id text references public.kios(id);
alter table public.profiles add column if not exists super boolean not null default false;
alter table public.profiles add column if not exists lihat_lain boolean not null default false;
update public.profiles set kios_id = 'misfalah' where kios_id is null and status = 'approved';
update public.profiles set super = true where lower(email) = 'kiospupukmisfalah@gmail.com';

-- ===== fungsi hak akses =====
create or replace function public.me_super() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select status = 'approved' and super from profiles where id = auth.uid()), false) $$;
create or replace function public.me_kios() returns text language sql stable security definer set search_path = public as
$$ select kios_id from profiles where id = auth.uid() and status = 'approved' $$;
create or replace function public.bisa_lihat(k text) returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select status = 'approved' and (super or kios_id = k or lihat_lain) from profiles where id = auth.uid()), false) $$;
create or replace function public.bisa_ubah(k text) returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select status = 'approved' and role = 'admin' and (super or kios_id = k) from profiles where id = auth.uid()), false) $$;
-- kelompok tani yang pernah / sedang ditangani kios yang boleh dilihat
create or replace function public.poktan_lihat(pk text) returns boolean language sql stable security definer set search_path = public as
$$ select public.me_super() or exists (select 1 from poktan_kios x where x.poktan = pk and public.bisa_lihat(x.kios_id)) $$;
-- kelompok tani yang SAAT INI ditangani kios yang boleh diubah
create or replace function public.poktan_ubah(pk text) returns boolean language sql stable security definer set search_path = public as
$$ select public.me_super() or exists (select 1 from poktan_kios x where x.poktan = pk and (x.sampai is null or x.sampai >= current_date) and public.bisa_ubah(x.kios_id)) $$;
-- kios yang menangani kelompok tani pada tanggal tertentu
create or replace function public.kios_poktan(pk text, tgl date default current_date) returns text language sql stable security definer set search_path = public as
$$ select kios_id from poktan_kios where poktan = pk and mulai <= tgl and (sampai is null or sampai >= tgl) order by mulai desc limit 1 $$;

-- ===== kolom kios di transaksi =====
alter table public.penjualan     add column if not exists kios_id text references public.kios(id);
alter table public.detail        add column if not exists kios_id text references public.kios(id);
alter table public.diambil       add column if not exists kios_id text references public.kios(id);
alter table public.keluar_gudang add column if not exists kios_id text references public.kios(id);
alter table public.blum_foto     add column if not exists kios_id text references public.kios(id);
alter table public.stok          add column if not exists kios_id text references public.kios(id);
alter table public.luar_kelompok add column if not exists kios_id text references public.kios(id);
alter table public.detail_lk     add column if not exists kios_id text references public.kios(id);
alter table public.lk_masuk      add column if not exists kios_id text references public.kios(id);
alter table public.dlk_masuk     add column if not exists kios_id text references public.kios(id);
do $$ declare t text; begin
  foreach t in array array['penjualan','detail','diambil','keluar_gudang','blum_foto','stok','luar_kelompok','detail_lk','lk_masuk','dlk_masuk'] loop
    execute format('update public.%I set kios_id = ''misfalah'' where kios_id is null', t);
    execute format('create index if not exists %I on public.%I(kios_id, tahun)', t || '_kios_idx', t);
  end loop; end $$;

-- kios_id baris anak otomatis mengikuti induknya; baris tanpa induk memakai kios kelompok tani / kios pengguna
create or replace function public.isi_kios() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kios_id is null then
    if tg_table_name in ('detail','diambil','keluar_gudang') then select kios_id into new.kios_id from penjualan where no_pesanan = new.no_pesanan;
    elsif tg_table_name = 'detail_lk' then select kios_id into new.kios_id from luar_kelompok where id_lk = new.id_lk;
    elsif tg_table_name = 'dlk_masuk' then select kios_id into new.kios_id from lk_masuk where id_lkm = new.id_lkm;
    elsif tg_table_name = 'blum_foto' then new.kios_id := public.kios_poktan(new.nama_poktan, coalesce(new.tanggal_waktu, now())::date);
    end if;
    if new.kios_id is null then new.kios_id := public.me_kios(); end if;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['penjualan','detail','diambil','keluar_gudang','blum_foto','stok','luar_kelompok','detail_lk','lk_masuk','dlk_masuk'] loop
    execute format('drop trigger if exists isi_kios on public.%I', t);
    execute format('create trigger isi_kios before insert on public.%I for each row execute function public.isi_kios()', t);
  end loop; end $$;

-- ===== pengaturan & harga/stok per kios per tahun =====
alter table public.pengaturan add column if not exists kios_id text references public.kios(id);
update public.pengaturan set kios_id = 'misfalah' where kios_id is null;
alter table public.pengaturan alter column kios_id set not null;
alter table public.pengaturan drop constraint if exists pengaturan_pkey;
alter table public.pengaturan add primary key (kios_id, kunci);
insert into public.pengaturan(kios_id, kunci, nilai, keterangan)
select 'kdmp', kunci, case kunci when 'nama_kios' then 'KDMP Desa Merah Putih' when 'kode_kios' then '' when 'alamat_kios' then '' else nilai end, keterangan
from public.pengaturan where kios_id = 'misfalah' on conflict do nothing;

create table if not exists public.produk_kios (
  kios_id text not null references public.kios(id), tahun int not null, id_produk smallint not null references public.produk(id),
  harga_jual numeric, harga_luar numeric, stok_awal numeric not null default 0, gudang_stok_awal numeric not null default 0, gudang_belakang numeric not null default 0,
  primary key (kios_id, tahun, id_produk)
);
insert into public.produk_kios(kios_id, tahun, id_produk, harga_jual, harga_luar, stok_awal, gudang_stok_awal, gudang_belakang)
select 'misfalah', 2026, id, harga_jual, harga_luar, stok_awal, gudang_stok_awal, gudang_belakang from public.produk on conflict do nothing;
insert into public.produk_kios(kios_id, tahun, id_produk, harga_jual, harga_luar)
select 'kdmp', 2026, id, harga_jual, harga_luar from public.produk on conflict do nothing;

-- ===== RLS =====
alter table public.kios enable row level security;
alter table public.poktan_kios enable row level security;
alter table public.produk_kios enable row level security;
grant select, insert, update, delete on public.kios, public.poktan_kios, public.produk_kios to authenticated;
grant usage, select on sequence public.poktan_kios_id_seq to authenticated;

do $$ declare t text; begin
  -- tabel per kios (stok, penjualan luar, pengaturan, harga/stok per kios)
  foreach t in array array['stok','luar_kelompok','detail_lk','lk_masuk','dlk_masuk','pengaturan','produk_kios'] loop
    execute format('drop policy if exists %I on public.%I', t||'_sel', t); execute format('drop policy if exists %I on public.%I', t||'_ins', t);
    execute format('drop policy if exists %I on public.%I', t||'_upd', t); execute format('drop policy if exists %I on public.%I', t||'_del', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.bisa_lihat(kios_id))', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.bisa_ubah(kios_id))', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.bisa_ubah(kios_id)) with check (public.bisa_ubah(kios_id))', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.bisa_ubah(kios_id))', t||'_del', t);
  end loop;
  -- transaksi petani: lihat bila kiosnya boleh dilihat ATAU kelompok taninya ditangani kios kita (untuk menghitung sisa kuota)
  foreach t in array array['penjualan','detail','diambil','keluar_gudang','blum_foto'] loop
    execute format('drop policy if exists %I on public.%I', t||'_sel', t); execute format('drop policy if exists %I on public.%I', t||'_ins', t);
    execute format('drop policy if exists %I on public.%I', t||'_upd', t); execute format('drop policy if exists %I on public.%I', t||'_del', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.bisa_lihat(kios_id) or public.poktan_lihat(nama_poktan))', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.bisa_ubah(kios_id))', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.bisa_ubah(kios_id)) with check (public.bisa_ubah(kios_id))', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.bisa_ubah(kios_id))', t||'_del', t);
  end loop;
end $$;

drop policy if exists petani_sel on public.petani; drop policy if exists petani_ins on public.petani;
drop policy if exists petani_upd on public.petani; drop policy if exists petani_del on public.petani;
create policy petani_sel on public.petani for select to authenticated using (public.poktan_lihat(poktan));
create policy petani_ins on public.petani for insert to authenticated with check (public.is_admin() and public.poktan_ubah(poktan));
create policy petani_upd on public.petani for update to authenticated using (public.is_admin() and public.poktan_ubah(poktan)) with check (public.is_admin() and public.poktan_ubah(poktan));
create policy petani_del on public.petani for delete to authenticated using (public.is_admin() and public.poktan_ubah(poktan));

drop policy if exists poktan_sel on public.poktan; drop policy if exists poktan_ins on public.poktan;
drop policy if exists poktan_upd on public.poktan; drop policy if exists poktan_del on public.poktan;
create policy poktan_sel on public.poktan for select to authenticated using (public.poktan_lihat(nama));
create policy poktan_ins on public.poktan for insert to authenticated with check (public.me_super());
create policy poktan_upd on public.poktan for update to authenticated using (public.is_admin() and public.poktan_ubah(nama)) with check (public.is_admin() and public.poktan_ubah(nama));
create policy poktan_del on public.poktan for delete to authenticated using (public.me_super());

drop policy if exists kuota_ipuber_sel on public.kuota_ipuber; drop policy if exists kuota_ipuber_ins on public.kuota_ipuber;
drop policy if exists kuota_ipuber_upd on public.kuota_ipuber; drop policy if exists kuota_ipuber_del on public.kuota_ipuber;
create policy kuota_ipuber_sel on public.kuota_ipuber for select to authenticated using (public.poktan_lihat(poktan));
create policy kuota_ipuber_ins on public.kuota_ipuber for insert to authenticated with check (public.is_admin() and public.poktan_ubah(poktan));
create policy kuota_ipuber_upd on public.kuota_ipuber for update to authenticated using (public.is_admin() and public.poktan_ubah(poktan)) with check (public.is_admin() and public.poktan_ubah(poktan));
create policy kuota_ipuber_del on public.kuota_ipuber for delete to authenticated using (public.is_admin() and public.poktan_ubah(poktan));

-- berkas petani: ikut hak atas petaninya
drop policy if exists berkas_sel on public.berkas; drop policy if exists berkas_ins on public.berkas;
drop policy if exists berkas_upd on public.berkas; drop policy if exists berkas_del on public.berkas;
create or replace function public.nik_lihat(n text) returns boolean language sql stable security definer set search_path = public as
$$ select public.me_super() or exists (select 1 from petani p where p.nik = n and public.poktan_lihat(p.poktan)) $$;
create or replace function public.nik_ubah(n text) returns boolean language sql stable security definer set search_path = public as
$$ select public.is_admin() and (public.me_super() or exists (select 1 from petani p where p.nik = n and public.poktan_ubah(p.poktan))) $$;
create policy berkas_sel on public.berkas for select to authenticated using (public.nik_lihat(nik));
create policy berkas_ins on public.berkas for insert to authenticated with check (public.nik_ubah(nik));
create policy berkas_upd on public.berkas for update to authenticated using (public.nik_ubah(nik));
create policy berkas_del on public.berkas for delete to authenticated using (public.nik_ubah(nik));

-- produk (nama, berat sak) & daftar kios: semua pengguna lihat, hanya admin utama mengubah
drop policy if exists produk_ins on public.produk; drop policy if exists produk_upd on public.produk; drop policy if exists produk_del on public.produk;
create policy produk_ins on public.produk for insert to authenticated with check (public.me_super());
create policy produk_upd on public.produk for update to authenticated using (public.me_super()) with check (public.me_super());
create policy produk_del on public.produk for delete to authenticated using (public.me_super());
drop policy if exists kios_sel on public.kios; drop policy if exists kios_all on public.kios;
create policy kios_sel on public.kios for select to authenticated using (public.is_approved());
create policy kios_all on public.kios for all to authenticated using (public.me_super()) with check (public.me_super());
drop policy if exists poktan_kios_sel on public.poktan_kios; drop policy if exists poktan_kios_all on public.poktan_kios;
create policy poktan_kios_sel on public.poktan_kios for select to authenticated using (public.is_approved());
create policy poktan_kios_all on public.poktan_kios for all to authenticated using (public.me_super()) with check (public.me_super());

-- profil pengguna: hanya admin utama yang melihat & menyetujui semua pengguna
drop policy if exists profiles_admin_select on public.profiles; drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_select on public.profiles for select to authenticated using (public.me_super());
create policy profiles_admin_update on public.profiles for update to authenticated using (public.me_super()) with check (public.me_super());

-- ===== simpan penjualan: tercatat di kios yang menjual, harga dari kios itu =====
create or replace function public.simpan_penjualan2(p jsonb) returns text language plpgsql security definer set search_path = public as $function$
declare
  v_no text := trim(p->>'no'); v_edit boolean := coalesce((p->>'edit')::boolean,false);
  v_tg timestamptz := coalesce((p->>'tanggal')::timestamptz, now());
  v_id bigint; pt public.petani%rowtype; it jsonb; pk jsonb; pr public.produk%rowtype; v_h numeric; v_kios text;
  v_tot numeric := 0; i int := 0; v_sub numeric; k text; v_rc numeric; v_pk numeric;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang boleh menyimpan / mengubah penjualan'; end if;
  if v_no = '' then raise exception 'No. pesanan wajib diisi'; end if;
  if v_edit then
    select id_data, kios_id into v_id, v_kios from penjualan where no_pesanan = v_no;
    if not found then raise exception 'Penjualan tidak ditemukan'; end if;
  else
    v_id := (p->>'id_data')::bigint; v_kios := coalesce(nullif(p->>'kios',''), public.me_kios());
    if exists (select 1 from penjualan where no_pesanan = v_no) then raise exception 'No. pesanan % sudah ada', v_no; end if;
  end if;
  if not public.bisa_ubah(v_kios) then raise exception 'Anda tidak berhak mengubah data kios ini'; end if;
  select * into pt from petani where id_data = v_id; if not found then raise exception 'Petani tidak ditemukan'; end if;
  if v_edit then
    delete from detail where no_pesanan = v_no; delete from diambil where no_pesanan = v_no; delete from keluar_gudang where no_pesanan = v_no;
    update penjualan set tanggal_waktu = v_tg, keterangan = p->>'ket', ttd_path = coalesce(p->>'ttd', ttd_path) where no_pesanan = v_no;
  else
    insert into penjualan(no_pesanan,tanggal_waktu,id_data,nama_petani,nik,nama_poktan,komoditas,total_harga,ttd_path,keterangan,tahun,kios_id)
      values (v_no,v_tg,v_id,pt.nama,pt.nik,pt.poktan,pt.komoditas,0,p->>'ttd',p->>'ket',pt.tahun,v_kios);
  end if;
  for it in select * from jsonb_array_elements(coalesce(p->'items','[]'::jsonb)) loop
    select * into pr from produk where id = (it->>'id_produk')::smallint; if not found then continue; end if;
    select coalesce(x.harga_jual, pr.harga_jual) into v_h from (select 1) d left join produk_kios x on x.kios_id = v_kios and x.tahun = pt.tahun and x.id_produk = pr.id;
    i := i + 1;
    if coalesce((it->>'inp')::numeric,0) > 0 then
      v_sub := (it->>'inp')::numeric * v_h; v_tot := v_tot + v_sub;
      insert into detail(id_detail,no_pesanan,id_produk,id_data,nomor_urut,tanggal_waktu,nama_petani,nik,nama_poktan,komoditas,nama_produk,jumlah,harga_satuan,subtotal,tahun,kios_id)
        values (v_no||'-d'||i,v_no,pr.id,v_id,i::text,v_tg,pt.nama,pt.nik,pt.poktan,pt.komoditas,pr.nama,(it->>'inp')::numeric,v_h,v_sub,pt.tahun,v_kios);
    end if;
    if coalesce((it->>'rc')::numeric,0) > 0 then
      insert into diambil(id_diambil,no_pesanan,id_produk,id_data,nomor_urut,tanggal_waktu,nama_petani,nik,nama_poktan,komoditas,nama_produk,jumlah,harga_satuan,subtotal,tahun,kios_id)
        values (v_no||'-r'||i,v_no,pr.id,v_id,i::text,v_tg,pt.nama,pt.nik,pt.poktan,pt.komoditas,pr.nama,(it->>'rc')::numeric,v_h,(it->>'rc')::numeric*v_h,pt.tahun,v_kios);
    end if;
  end loop;
  update penjualan set total_harga = v_tot where no_pesanan = v_no;
  foreach k in array array['urea','phonska','organik','za'] loop
    select coalesce(sum(d.jumlah),0) into v_rc from diambil d join produk q on q.id = d.id_produk where d.no_pesanan = v_no and q.kode = k;
    select coalesce(sum(coalesce((x->>k)::numeric,0)),0) into v_pk from jsonb_array_elements(coalesce(p->'picks','[]'::jsonb)) x;
    if v_pk > v_rc then raise exception 'Pengambilan % (% kg) melebihi rencana (% kg)', k, v_pk, v_rc; end if;
  end loop;
  i := 0;
  for pk in select * from jsonb_array_elements(coalesce(p->'picks','[]'::jsonb)) loop
    if coalesce((pk->>'urea')::numeric,0)+coalesce((pk->>'phonska')::numeric,0)+coalesce((pk->>'organik')::numeric,0)+coalesce((pk->>'za')::numeric,0) > 0 then
      i := i + 1;
      insert into keluar_gudang(id_kg,no_pesanan,tanggal_waktu,id_data,nama_petani,nik,nama_poktan,komoditas,urea,phonska,organik,za,tahun,kios_id)
        values (v_no||'-k'||i||'-'||floor(extract(epoch from clock_timestamp())*1000)::bigint,v_no,coalesce((pk->>'tgl')::timestamptz,v_tg),v_id,pt.nama,pt.nik,pt.poktan,pt.komoditas,
          coalesce((pk->>'urea')::numeric,0),coalesce((pk->>'phonska')::numeric,0),coalesce((pk->>'organik')::numeric,0),coalesce((pk->>'za')::numeric,0),pt.tahun,v_kios);
    end if;
  end loop;
  if coalesce((p->>'hapus_bi')::boolean,false) then delete from blum_foto where id_data = v_id and kios_id = v_kios; end if;
  return v_no;
end $function$;

create or replace function public.ganti_no_pesanan(lama text, baru text) returns text language plpgsql security definer set search_path = public as $function$
declare v_k text;
begin
  select kios_id into v_k from penjualan where no_pesanan = lama;
  if not found then raise exception 'No. pesanan % tidak ditemukan', lama; end if;
  if not public.bisa_ubah(v_k) then raise exception 'Hanya admin kios ini yang boleh mengubah no. pesanan'; end if;
  baru := btrim(coalesce(baru, ''));
  if baru = '' then raise exception 'No. pesanan baru kosong'; end if;
  if baru = lama then return baru; end if;
  if exists (select 1 from penjualan where no_pesanan = baru) then raise exception 'No. pesanan % sudah dipakai transaksi lain', baru; end if;
  update penjualan set no_pesanan = baru where no_pesanan = lama;
  update detail set no_pesanan = baru where no_pesanan = lama;
  update diambil set no_pesanan = baru where no_pesanan = lama;
  update keluar_gudang set no_pesanan = baru where no_pesanan = lama;
  return baru;
end $function$;

-- pengguna baru: menunggu persetujuan, kios dipilih admin utama saat menyetujui
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $function$
declare adm boolean := lower(new.email) = 'kiospupukmisfalah@gmail.com';
begin
  insert into public.profiles (id, email, nama, role, status, approved_at, kios_id, super)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nama', split_part(new.email, '@', 1)),
          case when adm then 'admin' else 'karyawan' end, case when adm then 'approved' else 'pending' end,
          case when adm then now() end, case when adm then 'misfalah' end, adm);
  return new;
end $function$;
