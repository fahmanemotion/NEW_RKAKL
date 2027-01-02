-- Mempercepat pembukaan menu. Dua bagian yang tidak saling bergantung:
--   1. muat_struktur()    : struktur usulan sekali unduh; bila belum berubah, cukup jawaban kecil.
--   2. aktivitas_catatan  : ringkasan audit_logs untuk menu Aktivitas.
-- Aman dijalankan berulang. Tidak mengubah atau menghapus data yang sudah ada.

-- ── 1) Struktur usulan ──────────────────────────────────────────────────────
-- Sebelumnya: 1 permintaan + hitung baris, lalu 2–3 permintaan lagi, di SETIAP menu.
-- `versi` berubah bila ada baris ditambah, diubah (trg_updated_at), atau dihapus. Bila sama
-- dengan p_versi, `baris` bernilai null. STABLE → versi & baris dibaca dari keadaan yang sama.
-- Hak baca tetap mengikuti RLS usulan_struktur (security invoker).
create or replace function muat_struktur(p_usulan uuid, p_versi text default null)
returns json language plpgsql stable security invoker set search_path = public as $$
declare v_versi text; v_baris json;
begin
  select count(*) || '-' || coalesce(sum(hash_record_extended(row(s.id, s.updated_at), 0)), 0)
    into v_versi from usulan_struktur s where s.usulan_id = p_usulan;
  if v_versi is distinct from p_versi then
    select coalesce(json_agg(s order by s.urutan, s.id), '[]')
      into v_baris from usulan_struktur s where s.usulan_id = p_usulan;
  end if;
  return json_build_object('versi', v_versi, 'baris', v_baris);
end $$;
revoke all on function muat_struktur(uuid, text) from public, anon;
grant execute on function muat_struktur(uuid, text) to authenticated;

-- ── 2) Ringkasan Aktivitas ──────────────────────────────────────────────────
-- aktivitas_anggaran() dulu membaca isi lengkap ±12.000 catatan (±43 MB) setiap kali dibuka:
-- 18 ms bila masih di memori, tetapi 3–5 detik bila belum. Ringkasan ini hanya beberapa MB.
create table if not exists aktivitas_catatan (
  id         bigint primary key references audit_logs(id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null,
  usulan     uuid,
  baris      uuid,            -- audit_logs.row_id
  induk      uuid,            -- parent_id baris itu
  milik_usulan boolean not null,  -- perubahan pada usulannya sendiri, bukan rinciannya
  jenis      text not null,
  nilai      numeric,
  teks       text not null    -- kode & uraian (lama + baru), huruf kecil, untuk pencarian
);
comment on table aktivitas_catatan is
  'Ringkasan audit_logs, diisi pemicu. Hanya dibaca lewat aktivitas_anggaran(); sengaja tanpa kebijakan RLS.';
alter table aktivitas_catatan enable row level security;
revoke all on aktivitas_catatan from anon, authenticated;

create or replace function fn_ringkas_aktivitas(a audit_logs)
returns aktivitas_catatan language sql immutable set search_path = public as $$
  select a.id, a.user_id, a.created_at,
         (case when a.nama_tabel = 'usulan_anggaran' then a.row_id
               else coalesce(a.data_baru, a.data_lama)->>'usulan_id' end)::uuid,
         a.row_id::uuid,
         (coalesce(a.data_baru, a.data_lama)->>'parent_id')::uuid,
         a.nama_tabel = 'usulan_anggaran',
         case when a.data_baru ? 'salin' then 'Salin'
              when a.aksi = 'INSERT' then 'Tambah'
              when a.aksi = 'DELETE' then 'Hapus'
              when a.nama_tabel = 'usulan_anggaran' then 'Status'
              else 'Ubah' end,
         case when a.data_baru ? 'salin' or coalesce(a.data_baru, a.data_lama)->>'level' = 'DETAIL'
              then (coalesce(a.data_baru, a.data_lama)->>'jumlah')::numeric end,
         lower(concat_ws(' ', a.data_baru->>'kode', a.data_baru->>'uraian', a.data_lama->>'kode', a.data_lama->>'uraian'))
$$;
revoke all on function fn_ringkas_aktivitas(audit_logs) from public, anon, authenticated;

create or replace function trg_ringkas_aktivitas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into aktivitas_catatan select r.* from fn_ringkas_aktivitas(new) r on conflict (id) do nothing;
  return null;
end $$;
revoke all on function trg_ringkas_aktivitas() from public, anon, authenticated;

-- Hanya perubahan nyata oleh pengguna; hitungan otomatis (jumlah induk, total) dilewati.
-- Syarat ini sama dengan indeks idx_audit_aktivitas, sehingga pengisian awal memakainya.
drop trigger if exists trg_ringkas_aktivitas on audit_logs;
create trigger trg_ringkas_aktivitas after insert on audit_logs
  for each row when (
    new.user_id is not null and new.nama_tabel in ('usulan_anggaran', 'usulan_struktur')
    and (new.aksi <> 'UPDATE'
         or (new.data_lama - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[])
            is distinct from
            (new.data_baru - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[])))
  execute function trg_ringkas_aktivitas();

insert into aktivitas_catatan
select r.* from audit_logs a cross join lateral fn_ringkas_aktivitas(a) r
 where a.user_id is not null and a.nama_tabel in ('usulan_anggaran', 'usulan_struktur')
   and (a.aksi <> 'UPDATE'
        or (a.data_lama - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[])
           is distinct from
           (a.data_baru - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[]))
on conflict (id) do nothing;
analyze aktivitas_catatan;

-- Hasil & aturannya sama dengan versi 20261227_aktivitas.sql; yang berubah hanya sumbernya.
-- Isi lengkap audit_logs kini dibaca untuk baris yang benar-benar ditampilkan saja.
create or replace function aktivitas_anggaran(
  p_user    uuid    default null,
  p_jenis   text    default null,   -- Tambah | Ubah | Hapus | Status | Salin
  p_periode text    default null,   -- hari | 7hari | bulan
  p_cari    text    default null,
  p_batas   integer default 30,
  p_lewati  integer default 0
) returns jsonb language plpgsql stable security definer
  set search_path = public, auth set plan_cache_mode = force_custom_plan as $$
declare
  v_cocok uuid[];
  v_hari  date := (now() at time zone 'Asia/Makassar')::date;
  v_cari  text := nullif(lower(btrim(p_cari)), '');
  v_hasil jsonb;
begin
  if not is_admin() then
    raise exception 'Hanya Administrator yang dapat melihat aktivitas.' using errcode = '42501';
  end if;

  -- Mencari kode KRO juga menemukan isi di bawahnya. Dikumpulkan lebih dulu: bila digabung
  -- ke kueri utama, database salah menaksir jumlahnya dan pencarian butuh puluhan detik.
  if v_cari is not null then
    with recursive cocok as (
      select s.id from usulan_struktur s
       where s.level not in ('HEADER', 'DETAIL')
         and position(v_cari in lower(concat_ws(' ', s.kode, s.uraian))) > 0
      union
      select s.id from usulan_struktur s join cocok c on s.parent_id = c.id
    ) select coalesce(array_agg(id), '{}') into v_cocok from cocok;
  end if;

  with catatan as (
    select a.id, a.user_id, a.created_at, a.usulan, a.jenis, a.nilai,
           v_cari is null or position(v_cari in a.teks) > 0 or a.baris = any(v_cocok) as cocok
      from aktivitas_catatan a
  ),
  jeda as (
    select c.*, case when c.created_at - lag(c.created_at) over w <= interval '3 seconds' then 0 else 1 end as awal
      from catatan c window w as (partition by c.user_id, c.usulan, c.jenis order by c.created_at, c.id)
  ),
  urut as (
    select j.*, sum(j.awal) over (partition by j.user_id, j.usulan, j.jenis order by j.created_at, j.id) as ke from jeda j
  ),
  grup as (
    select user_id, usulan, jenis, max(created_at) as waktu, max(id) as id, array_agg(id) as ids,
           count(*) as banyak, sum(nilai) as nilai, bool_or(cocok) as cocok,
           (max(created_at) at time zone 'Asia/Makassar')::date as tgl
      from urut group by user_id, usulan, jenis, ke
  ),
  saring as (
    select * from grup g
     where g.cocok and (p_user is null or g.user_id = p_user) and (p_jenis is null or g.jenis = p_jenis)
       and case p_periode when 'hari' then g.tgl = v_hari
                          when '7hari' then g.tgl > v_hari - 7
                          when 'bulan' then g.tgl >= date_trunc('month', v_hari)::date
                          else true end
  ),
  hal as (
    select * from saring order by waktu desc, id desc
     limit least(greatest(p_batas, 1), 100) offset greatest(p_lewati, 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from saring),
    'ringkas', (select jsonb_build_object(
        'hari_ini', count(*) filter (where tgl = v_hari),
        'pelaku',   count(distinct user_id) filter (where tgl = v_hari),
        'ubah',     count(*) filter (where jenis = 'Ubah' and tgl > v_hari - 7),
        'hapus',    count(*) filter (where jenis = 'Hapus' and tgl > v_hari - 7),
        'semua',    count(*), 'sejak', min(waktu)) from grup),
    'pengguna', (select coalesce(jsonb_agg(jsonb_build_object('id', x.user_id, 'nama', coalesce(p.nama, 'Pengguna dihapus')) order by p.nama), '[]')
                   from (select distinct user_id from grup) x left join user_profiles p on p.id = x.user_id),
    'baris', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', h.id, 'waktu', h.waktu, 'jenis', h.jenis, 'banyak', h.banyak, 'nilai', h.nilai,
        'nama', coalesce(p.nama, 'Pengguna dihapus'), 'peran', r.nama,
        'tahun', u.isi->'tahun_anggaran', 'tahap', u.isi->>'tahap_pagu',
        'akar', i.akar, 'isi', i.isi, 'jalur', fn_jalur_anggaran(i.pertama)) order by h.waktu desc, h.id desc), '[]')
      from hal h
      left join user_profiles p on p.id = h.user_id
      left join roles r on r.id = p.role_id
      left join lateral (
        select coalesce(
          (select to_jsonb(x) from usulan_anggaran x where x.id = h.usulan),
          (select coalesce(a.data_lama, a.data_baru) from audit_logs a
            where a.row_id = h.usulan::text and a.nama_tabel = 'usulan_anggaran' and not coalesce(a.data_baru ? 'salin', false)
            order by a.id desc limit 1)) as isi
      ) u on true
      left join lateral (  -- baris teratas lebih dulu, paling banyak 20 yang dikirim
        with d as (
          select c.id, c.baris, c.induk, c.milik_usulan from aktivitas_catatan c where c.id = any(h.ids)
        ), t as (
          select d.*, d.induk is null or d.induk not in (select baris from d) as puncak from d
        ), n as (select t.*, row_number() over (order by t.milik_usulan desc, t.puncak desc, t.id) as no from t)
        select count(*) filter (where n.puncak) as akar,
               max(n.baris::text) filter (where n.no = 1 and not n.milik_usulan) as pertama,
               jsonb_agg(jsonb_build_object(
                 'level', coalesce(a.data_baru, a.data_lama)->>'level',
                 'lama', jsonb_strip_nulls(a.data_lama - v_buang.k), 'baru', jsonb_strip_nulls(a.data_baru - v_buang.k)) order by n.no)
                 filter (where n.no <= 20) as isi
          from n left join audit_logs a on a.id = n.id and n.no <= 20,
               (select '{id,usulan_id,parent_id,referensi_id,urutan,created_at,updated_at,satker_id,program_id,kegiatan_id,created_by,reviewed_by,approved_by}'::text[] as k) v_buang
      ) i on true)
  ) into v_hasil;
  return v_hasil;
end $$;
revoke all on function aktivitas_anggaran(uuid, text, text, text, integer, integer) from public, anon;
grant execute on function aktivitas_anggaran(uuid, text, text, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';
