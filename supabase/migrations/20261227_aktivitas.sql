-- Menu Aktivitas: siapa mengubah apa di menu input anggaran (Penganggaran).
-- Sumbernya audit_logs (diisi trigger sejak awal). Migrasi ini menambah:
--   1. indeks agar daftar terbaca cepat;
--   2. catatan ringkas untuk "salin usulan", yang selama ini tidak tercatat karena
--      trigger per baris dilewati (mode app.bulk_copy). Impor kertas kerja memakai mode
--      yang sama, tetapi milik menu Laporan sehingga sengaja tidak dicatat;
--   3. fungsi aktivitas_anggaran() khusus Administrator.
-- Aman dijalankan berulang. Tidak mengubah data yang sudah ada.

-- ── 1) Indeks ───────────────────────────────────────────────────────────────
-- Hanya perubahan nyata oleh pengguna. Hitungan otomatis (jumlah induk, total) dilewati.
-- Syaratnya harus sama persis dengan CTE `catatan` di bawah agar indeks terpakai.
create index if not exists idx_audit_aktivitas on audit_logs (created_at desc)
  where user_id is not null and nama_tabel in ('usulan_anggaran', 'usulan_struktur')
    and (aksi <> 'UPDATE'
         or (data_lama - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[])
            is distinct from
            (data_baru - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[]));
create index if not exists idx_audit_baris on audit_logs (row_id, id desc);

-- ── 2) Salin usulan: satu catatan ringkas per tindakan ──────────────────────
create or replace function trg_audit_salin()
returns trigger language plpgsql security definer set search_path = public, auth as $$
declare v_asal text;
begin
  get diagnostics v_asal = pg_context;
  if v_asal like '%copy_usulan_struktur%' then
    insert into audit_logs (user_id, nama_tabel, aksi, row_id, data_baru)
    select auth.uid(), 'usulan_anggaran', 'UPDATE', b.usulan_id::text,
           jsonb_build_object('salin', count(*),
             'jumlah', coalesce(sum(b.jumlah) filter (where b.level = 'DETAIL'), 0))
      from baru b group by b.usulan_id;
  end if;
  return null;
end $$;
revoke all on function trg_audit_salin() from public, anon, authenticated;

drop trigger if exists trg_audit_salin on usulan_struktur;
create trigger trg_audit_salin after insert on usulan_struktur
  referencing new table as baru
  for each statement when (fn_bulk_copy_active()) execute function trg_audit_salin();

-- ── 3) Letak sebuah baris: Program → … → baris itu sendiri ──────────────────
-- Baris yang sudah dihapus dicari di catatan terakhirnya.
create or replace function fn_jalur_anggaran(p_id text)
returns jsonb language plpgsql stable set search_path = public as $$
declare v_id text := p_id; v_isi jsonb; v_jalur jsonb := '[]';
begin
  for i in 1..10 loop
    exit when v_id is null;
    select to_jsonb(s) into v_isi from usulan_struktur s where s.id = v_id::uuid;
    if not found then
      select coalesce(a.data_baru, a.data_lama) into v_isi from audit_logs a
       where a.row_id = v_id and a.nama_tabel = 'usulan_struktur' order by a.id desc limit 1;
      exit when not found;
    end if;
    v_jalur := jsonb_build_array(jsonb_build_object(
                 'level', v_isi->>'level', 'kode', v_isi->>'kode', 'uraian', v_isi->>'uraian')) || v_jalur;
    v_id := v_isi->>'parent_id';
  end loop;
  return v_jalur;
end $$;
revoke all on function fn_jalur_anggaran(text) from public, anon, authenticated;

-- ── 4) Daftar aktivitas ─────────────────────────────────────────────────────
-- Satu tindakan bisa menghasilkan banyak catatan (tempel, hapus KRO beserta isinya),
-- jadi catatan sejenis dari orang & usulan yang sama dalam jeda ≤ 3 detik digabung.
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
  v_cocok text[];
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
    ) select coalesce(array_agg(id::text), '{}') into v_cocok from cocok;
  end if;

  with catatan as (
    select a.id, a.user_id, a.created_at,
           case when a.nama_tabel = 'usulan_anggaran' then a.row_id
                else coalesce(a.data_baru, a.data_lama)->>'usulan_id' end as usulan,
           case when a.data_baru ? 'salin' then 'Salin'
                when a.aksi = 'INSERT' then 'Tambah'
                when a.aksi = 'DELETE' then 'Hapus'
                when a.nama_tabel = 'usulan_anggaran' then 'Status'
                else 'Ubah' end as jenis,
           case when a.data_baru ? 'salin' or coalesce(a.data_baru, a.data_lama)->>'level' = 'DETAIL'
                then (coalesce(a.data_baru, a.data_lama)->>'jumlah')::numeric end as nilai,
           v_cari is null
             or position(v_cari in lower(concat_ws(' ', a.data_baru->>'kode', a.data_baru->>'uraian',
                                                   a.data_lama->>'kode', a.data_lama->>'uraian'))) > 0
             or a.row_id = any(v_cocok) as cocok
      from audit_logs a
     where a.user_id is not null and a.nama_tabel in ('usulan_anggaran', 'usulan_struktur')
       and (a.aksi <> 'UPDATE'
            or (a.data_lama - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[])
               is distinct from
               (a.data_baru - '{updated_at,jumlah,urutan,referensi_id,total_anggaran,total_header,program_id,kegiatan_id,reviewed_by,approved_by}'::text[]))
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
          (select to_jsonb(x) from usulan_anggaran x where x.id::text = h.usulan),
          (select coalesce(a.data_lama, a.data_baru) from audit_logs a
            where a.row_id = h.usulan and a.nama_tabel = 'usulan_anggaran' and not coalesce(a.data_baru ? 'salin', false)
            order by a.id desc limit 1)) as isi
      ) u on true
      left join lateral (  -- baris teratas lebih dulu, paling banyak 20 yang dikirim
        with d as (
          select a.id, a.row_id, a.nama_tabel, a.data_lama, a.data_baru, coalesce(a.data_baru, a.data_lama)->>'parent_id' as induk
            from audit_logs a where a.id = any(h.ids)
        ), t as (
          select d.*, d.nama_tabel = 'usulan_anggaran' as usulan,
                 d.induk is null or d.induk not in (select row_id from d) as puncak
            from d
        ), n as (select t.*, row_number() over (order by t.usulan desc, t.puncak desc, t.id) as no from t)
        select count(*) filter (where n.puncak) as akar,
               max(n.row_id) filter (where n.no = 1 and not n.usulan) as pertama,
               jsonb_agg(jsonb_build_object(
                 'level', coalesce(n.data_baru, n.data_lama)->>'level',
                 'lama', jsonb_strip_nulls(n.data_lama - v_buang.k), 'baru', jsonb_strip_nulls(n.data_baru - v_buang.k)) order by n.no)
                 filter (where n.no <= 20) as isi
          from n, (select '{id,usulan_id,parent_id,referensi_id,urutan,created_at,updated_at,satker_id,program_id,kegiatan_id,created_by,reviewed_by,approved_by}'::text[] as k) v_buang
      ) i on true)
  ) into v_hasil;
  return v_hasil;
end $$;
revoke all on function aktivitas_anggaran(uuid, text, text, text, integer, integer) from public, anon;
grant execute on function aktivitas_anggaran(uuid, text, text, text, integer, integer) to authenticated;
