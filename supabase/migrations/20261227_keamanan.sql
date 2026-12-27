-- ============================================================================
-- SIPPT — Pengetatan hak akses & impor Kertas Kerja yang utuh.
-- Aman dijalankan ulang. Tidak mengubah atau menghapus data.
-- ============================================================================

-- 1) Pengguna TIDAK boleh mengubah profilnya sendiri lewat API: kolom role_id &
--    satker_id ada di sana, sehingga siapa pun bisa menjadikan dirinya
--    Administrator. Profil diubah Administrator di menu Pengguna.
drop policy if exists p_profile_self_upd on public.user_profiles;

-- 2) Data referensi hanya untuk akun yang sudah diberi peran.
do $$
declare t text;
begin
  foreach t in array array[
    'master_ba','master_kementerian','master_unit_eselon1','master_satker','master_program',
    'master_kegiatan','master_kro','master_ro','master_komponen','master_sub_komponen',
    'master_akun','master_tor_kode','master_penandatangan','pengaturan_rab'] loop
    execute format('drop policy if exists p_read on public.%I', t);
    execute format('create policy p_read on public.%I for select to authenticated
                    using ((select public.current_role_name()) is not null)', t);
  end loop;
end $$;

drop policy if exists p_roles_read on public.roles;
create policy p_roles_read on public.roles for select to authenticated
  using ((select public.current_role_name()) is not null);
drop policy if exists p_perm_read on public.permissions;
create policy p_perm_read on public.permissions for select to authenticated
  using ((select public.current_role_name()) is not null);

-- 3) Pustaka narasi TOR: dibaca semua peran, ditulis Administrator & Operator,
--    dihapus Administrator saja.
drop policy if exists p_tor_tmpl_all on public.tor_isi_template;
drop policy if exists p_tor_tmpl_read on public.tor_isi_template;
drop policy if exists p_tor_tmpl_ins on public.tor_isi_template;
drop policy if exists p_tor_tmpl_upd on public.tor_isi_template;
drop policy if exists p_tor_tmpl_del on public.tor_isi_template;
create policy p_tor_tmpl_read on public.tor_isi_template for select to authenticated
  using ((select public.current_role_name()) is not null);
create policy p_tor_tmpl_ins on public.tor_isi_template for insert to authenticated
  with check ((select public.current_role_name()) in ('Administrator','Operator'));
create policy p_tor_tmpl_upd on public.tor_isi_template for update to authenticated
  using ((select public.current_role_name()) in ('Administrator','Operator'))
  with check ((select public.current_role_name()) in ('Administrator','Operator'));
create policy p_tor_tmpl_del on public.tor_isi_template for delete to authenticated
  using ((select public.is_admin()));

-- 4) Rincian usulan: yang boleh MELIHAT usulan boleh membaca; yang boleh MENULIS
--    hanya Administrator atau Operator satker itu, dan hanya selama Draft.
--    (Sebelumnya Pimpinan/Reviewer ikut bisa menulis, dan usulan Final hanya
--    dikunci di layar, tidak di database.)
drop policy if exists p_struktur_all on public.usulan_struktur;
drop policy if exists p_struktur_read on public.usulan_struktur;
drop policy if exists p_struktur_ins on public.usulan_struktur;
drop policy if exists p_struktur_upd on public.usulan_struktur;
drop policy if exists p_struktur_del on public.usulan_struktur;
create policy p_struktur_read on public.usulan_struktur for select to authenticated
  using (exists (select 1 from public.usulan_anggaran ua where ua.id = usulan_struktur.usulan_id));
create policy p_struktur_ins on public.usulan_struktur for insert to authenticated
  with check (usulan_id in (
    select ua.id from public.usulan_anggaran ua
     where ua.status = 'Draft'
       and ((select public.is_admin())
         or ((select public.current_role_name()) = 'Operator' and ua.satker_id = (select public.current_satker_id())))));
create policy p_struktur_upd on public.usulan_struktur for update to authenticated
  using (usulan_id in (
    select ua.id from public.usulan_anggaran ua
     where ua.status = 'Draft'
       and ((select public.is_admin())
         or ((select public.current_role_name()) = 'Operator' and ua.satker_id = (select public.current_satker_id())))))
  with check (usulan_id in (
    select ua.id from public.usulan_anggaran ua
     where ua.status = 'Draft'
       and ((select public.is_admin())
         or ((select public.current_role_name()) = 'Operator' and ua.satker_id = (select public.current_satker_id())))));
create policy p_struktur_del on public.usulan_struktur for delete to authenticated
  using (usulan_id in (
    select ua.id from public.usulan_anggaran ua
     where ua.status = 'Draft'
       and ((select public.is_admin())
         or ((select public.current_role_name()) = 'Operator' and ua.satker_id = (select public.current_satker_id())))));

-- 5) Isi TOR & dokumen: aturan tulis yang sama, tetapi tetap boleh saat Final
--    (TOR umumnya disusun setelah angka dikunci).
do $$
declare t text; v_tulis text := '(usulan_id in (
    select ua.id from public.usulan_anggaran ua
     where (select public.is_admin())
        or ((select public.current_role_name()) = ''Operator'' and ua.satker_id = (select public.current_satker_id()))))';
begin
  foreach t in array array['tor_narasi','tor_tahapan','tor_komponen_opsi','dokumen_kertas_kerja'] loop
    execute format('drop policy if exists p_tor_narasi_all on public.%I', t);
    execute format('drop policy if exists p_tor_tahapan_all on public.%I', t);
    execute format('drop policy if exists p_tor_opsi_all on public.%I', t);
    execute format('drop policy if exists p_dok_all on public.%I', t);
    execute format('drop policy if exists p_baca on public.%I', t);
    execute format('drop policy if exists p_tulis on public.%I', t);
    execute format('create policy p_baca on public.%I for select to authenticated
                    using (exists (select 1 from public.usulan_anggaran ua where ua.id = usulan_id))', t);
    execute format('create policy p_tulis on public.%I for all to authenticated using %s with check %s', t, v_tulis, v_tulis);
  end loop;
end $$;

-- 6) Satu usulan per satker, tahun, dan tahap (dua klik bersamaan tak bisa ganda).
create unique index if not exists uq_usulan_satker_tahun_tahap
  on public.usulan_anggaran (satker_id, tahun_anggaran, tahap_pagu);

-- 7) Salin anggaran: hanya Administrator/Operator; rincian volume ikut tersalin.
create or replace function public.copy_usulan_struktur(p_target uuid, p_source uuid, p_replace boolean default false)
returns integer
language plpgsql security definer set search_path = public, auth as $$
declare
  v_t_status text; v_t_satker uuid; v_s_satker uuid; v_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Tidak terautentikasi.'; end if;

  select status::text, satker_id into v_t_status, v_t_satker from usulan_anggaran where id = p_target;
  if v_t_status is null then raise exception 'Usulan tujuan tidak ditemukan.'; end if;
  if not (is_admin() or (coalesce(current_role_name() = 'Operator', false)
                         and v_t_satker is not distinct from current_satker_id())) then
    raise exception 'Anda tidak berhak menyalin ke usulan ini.' using errcode = '42501';
  end if;
  if v_t_status <> 'Draft' then
    raise exception 'Hanya usulan berstatus Draft yang dapat diisi dengan salinan.';
  end if;

  select satker_id into v_s_satker from usulan_anggaran where id = p_source;
  if v_s_satker is null then raise exception 'Usulan sumber tidak ditemukan.'; end if;
  if v_s_satker is distinct from v_t_satker then
    raise exception 'Hanya bisa menyalin dari usulan satker yang sama.';
  end if;
  if p_source = p_target then raise exception 'Usulan sumber dan tujuan tidak boleh sama.'; end if;

  if exists (select 1 from usulan_struktur where usulan_id = p_target) and not p_replace then
    raise exception 'TARGET_NOT_EMPTY' using errcode = 'raise_exception';
  end if;

  -- Mode massal: trigger per baris dilewati, total dihitung sekali di akhir.
  perform set_config('app.bulk_copy', 'on', true);
  delete from usulan_struktur where usulan_id = p_target;

  with src as (select * from usulan_struktur where usulan_id = p_source),
  map as (select id as old_id, gen_random_uuid() as new_id from src)
  insert into usulan_struktur (id, usulan_id, parent_id, level, referensi_id, kode, uraian, volume,
                               satuan, harga, jumlah, sumber_dana, jenis_belanja, volume_rincian, urutan)
  select m.new_id, p_target, pm.new_id, s.level, s.referensi_id, s.kode, s.uraian, s.volume,
         s.satuan, s.harga, s.jumlah, s.sumber_dana, s.jenis_belanja, s.volume_rincian, s.urutan
    from src s join map m on m.old_id = s.id left join map pm on pm.old_id = s.parent_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'Usulan sumber tidak memiliki rincian untuk disalin.'; end if;
  perform set_config('app.bulk_copy', 'off', true);

  update usulan_anggaran ua
     set total_anggaran = coalesce((select sum(s.jumlah) from usulan_struktur s
                                     where s.usulan_id = p_target and s.parent_id is null), 0),
         program_id  = coalesce(ua.program_id,  (select program_id  from usulan_anggaran where id = p_source)),
         kegiatan_id = coalesce(ua.kegiatan_id, (select kegiatan_id from usulan_anggaran where id = p_source))
   where ua.id = p_target;
  return v_count;
end $$;

-- 8) Ganti seluruh rincian usulan (impor Kertas Kerja) dalam SATU transaksi:
--    gagal di tengah = rincian lama tetap utuh. Isi TOR yang sudah ditulis
--    dipasang kembali pada komponen berkode sama.
create or replace function public.ganti_struktur_usulan(p_usulan uuid, p_baris jsonb, p_total_header numeric default null)
returns json
language plpgsql security definer set search_path = public, auth as $$
declare
  v_status text; v_satker uuid; v_lain text; v_n integer; v_total numeric;
  v_tor jsonb; v_tor_lama integer; v_tor_baru integer;
begin
  if auth.uid() is null then raise exception 'Tidak terautentikasi.'; end if;
  select status::text, satker_id into v_status, v_satker from usulan_anggaran where id = p_usulan for update;
  if v_status is null then raise exception 'Usulan tujuan tidak ditemukan.'; end if;
  if not (is_admin() or (coalesce(current_role_name() = 'Operator', false)
                         and v_satker is not distinct from current_satker_id())) then
    raise exception 'Anda tidak berhak mengubah usulan ini.' using errcode = '42501';
  end if;
  if v_status <> 'Draft' then
    raise exception 'Usulan berstatus % terkunci. Klik Buka Final di menu Penganggaran lebih dulu.', v_status;
  end if;
  if coalesce(jsonb_typeof(p_baris), '') <> 'array' or jsonb_array_length(p_baris) = 0 then
    raise exception 'Tidak ada data untuk diimpor.';
  end if;
  select string_agg(distinct nama, ', ') into v_lain from kro_klaim
   where usulan_id = p_usulan and user_id <> auth.uid() and aktif_pada >= now() - interval '3 minutes';
  if v_lain is not null then
    raise exception 'Usulan ini sedang dikerjakan oleh %. Minta mereka menutup KRO-nya dulu, lalu impor lagi.', v_lain;
  end if;

  -- Isi TOR lama, dikenali lewat jalur kode kegiatan/KRO/RO/komponen.
  with recursive naik as (
    select s.id as komponen, s.parent_id, regexp_replace(coalesce(s.kode,''), '^.*\.', '') as jalur
      from usulan_struktur s where s.usulan_id = p_usulan and s.level = 'KOMPONEN'
    union all
    select n.komponen, p.parent_id, regexp_replace(coalesce(p.kode,''), '^.*\.', '') || '|' || n.jalur
      from naik n join usulan_struktur p on p.id = n.parent_id where p.level <> 'PROGRAM')
  select coalesce(jsonb_agg(jsonb_build_object('jalur', j.jalur,
           'narasi',  (select jsonb_agg(jsonb_build_object('s', t.section_id, 't', t.teks)) from tor_narasi t where t.komponen_id = j.komponen),
           'tahapan', (select jsonb_agg(to_jsonb(t)) from tor_tahapan t where t.komponen_id = j.komponen),
           'dana',    (select t.sumber_dana from tor_komponen_opsi t where t.komponen_id = j.komponen))), '[]')
    into v_tor
    from (select distinct on (komponen) komponen, jalur from naik order by komponen, length(jalur) desc) j
   where exists (select 1 from tor_narasi t where t.komponen_id = j.komponen)
      or exists (select 1 from tor_tahapan t where t.komponen_id = j.komponen)
      or exists (select 1 from tor_komponen_opsi t where t.komponen_id = j.komponen);
  v_tor_lama := jsonb_array_length(v_tor);

  perform set_config('app.bulk_copy', 'on', true);
  delete from usulan_struktur where usulan_id = p_usulan;

  insert into usulan_struktur (id, usulan_id, parent_id, level, referensi_id, kode, uraian, volume,
                               satuan, harga, jumlah, sumber_dana, jenis_belanja, volume_rincian, urutan)
  select r.id, p_usulan, r.parent_id, r.level::level_struktur, r.referensi_id, r.kode, r.uraian, r.volume,
         r.satuan, r.harga, 0, r.sumber_dana, r.jenis_belanja, r.volume_rincian, coalesce(r.urutan, 0)
    from jsonb_to_recordset(p_baris) as r(id uuid, parent_id uuid, level text, referensi_id uuid, kode text,
         uraian text, volume numeric, satuan text, harga numeric, sumber_dana text, jenis_belanja text,
         volume_rincian jsonb, urutan integer);
  get diagnostics v_n = row_count;
  if exists (select 1 from usulan_struktur a join usulan_struktur i on i.id = a.parent_id
              where a.usulan_id = p_usulan and i.usulan_id <> p_usulan) then
    raise exception 'Susunan baris tidak sah.';
  end if;

  -- Jumlah induk = total seluruh detail di bawahnya.
  with recursive naik as (
    select parent_id as id, jumlah from usulan_struktur where usulan_id = p_usulan and level = 'DETAIL' and jumlah <> 0
    union all
    select p.parent_id, n.jumlah from naik n join usulan_struktur p on p.id = n.id where p.parent_id is not null)
  update usulan_struktur s set jumlah = n.total
    from (select id, sum(jumlah) as total from naik group by id) n where s.id = n.id;

  -- Pasang kembali isi TOR.
  with recursive naik as (
    select s.id as komponen, s.parent_id, regexp_replace(coalesce(s.kode,''), '^.*\.', '') as jalur
      from usulan_struktur s where s.usulan_id = p_usulan and s.level = 'KOMPONEN'
    union all
    select n.komponen, p.parent_id, regexp_replace(coalesce(p.kode,''), '^.*\.', '') || '|' || n.jalur
      from naik n join usulan_struktur p on p.id = n.parent_id where p.level <> 'PROGRAM'),
  penuh as (select distinct on (komponen) komponen, jalur from naik order by komponen, length(jalur) desc),
  cocok as (select distinct on (p.jalur) p.komponen, t.isi
              from penuh p join (select value as isi from jsonb_array_elements(v_tor)) t on t.isi->>'jalur' = p.jalur
             order by p.jalur, p.komponen),
  a as (insert into tor_narasi (usulan_id, komponen_id, section_id, teks)
        select p_usulan, c.komponen, n->>'s', n->>'t' from cocok c, jsonb_array_elements(nullif(c.isi->'narasi', 'null')) n),
  b as (insert into tor_tahapan (usulan_id, komponen_id, nama, urutan, bulan_mulai, bulan_selesai)
        select p_usulan, c.komponen, n->>'nama', (n->>'urutan')::int, (n->>'bulan_mulai')::int, (n->>'bulan_selesai')::int
          from cocok c, jsonb_array_elements(nullif(c.isi->'tahapan', 'null')) n),
  d as (insert into tor_komponen_opsi (usulan_id, komponen_id, sumber_dana)
        select p_usulan, c.komponen, c.isi->>'dana' from cocok c where c.isi->>'dana' is not null)
  select count(*) into v_tor_baru from cocok;

  perform set_config('app.bulk_copy', 'off', true);
  select coalesce(sum(jumlah), 0) into v_total from usulan_struktur where usulan_id = p_usulan and parent_id is null;
  update usulan_anggaran set total_anggaran = v_total, total_header = nullif(p_total_header, 0) where id = p_usulan;
  return json_build_object('baris', v_n, 'total', v_total, 'tor', v_tor_baru, 'tor_lepas', v_tor_lama - v_tor_baru);
end $$;

-- 9) Tanpa login = tanpa akses sama sekali (sebelumnya hanya ditahan RLS).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
-- Hanya fungsi milik aplikasi (fungsi bawaan ekstensi dibiarkan).
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon', f);
  end loop;
end $$;
grant execute on function public.is_admin(), public.current_role_name(), public.current_satker_id(),
  public.fn_bulk_copy_active(), public.fn_rollup_from(uuid),
  public.copy_usulan_struktur(uuid, uuid, boolean), public.ganti_struktur_usulan(uuid, jsonb, numeric)
  to authenticated, service_role;
-- Fungsi trigger dipanggil database sendiri, bukan pengguna.
revoke execute on function public.fn_audit_log(), public.fn_handle_new_user() from authenticated;

-- 10) Kunci search_path fungsi trigger.
alter function public.set_updated_at() set search_path = public;
alter function public.fn_calc_detail() set search_path = public;
alter function public.fn_rollup_pagu() set search_path = public;
alter function public.fn_rollup_from(uuid) set search_path = public;
alter function public.trg_struktur_no_dup() set search_path = public;
alter function public.fn_bulk_copy_active() set search_path = public;

-- Samakan dengan database yang berjalan: volume/harga ikut memicu hitung ulang.
drop trigger if exists trg_rollup_pagu on public.usulan_struktur;
create trigger trg_rollup_pagu
  after insert or delete or update of jumlah, volume, harga, parent_id on public.usulan_struktur
  for each row execute function public.fn_rollup_pagu();

-- 11) Kanal "siapa yang sedang online" hanya untuk akun yang punya peran.
drop policy if exists sirangga_kehadiran_baca on realtime.messages;
drop policy if exists sirangga_kehadiran_kirim on realtime.messages;
create policy sirangga_kehadiran_baca on realtime.messages for select to authenticated
  using (realtime.topic() = 'app-presence' and extension = 'broadcast' and (select public.current_role_name()) is not null);
create policy sirangga_kehadiran_kirim on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'app-presence' and extension = 'broadcast' and (select public.current_role_name()) is not null);
