-- =====================================================================
-- Kunci KRO + izin pindah tangan (penganggaran kolaboratif)
--
-- Aturan: satu KRO pada satu usulan hanya boleh dibuka SATU pengguna.
-- Pengguna lain harus meminta izin; bila pemilik menyetujui, klaim langsung
-- berpindah (atomik) sehingga KRO itu tertutup di layar pemilik lama.
--
--   kro_klaim      : siapa yang sedang membuka KRO (1 baris per KRO)
--   kro_permintaan : permintaan izin yang menunggu / ditolak
--
-- Klaim diperbarui berkala oleh browser pemiliknya. Klaim yang tidak
-- diperbarui 3 menit (tab ditutup, laptop tidur, logout) dianggap bebas agar
-- KRO tidak terkunci selamanya. Permintaan kedaluwarsa setelah 90 detik.
--
-- Hanya MENAMBAH objek baru; tabel yang ada tidak diubah. Menggantikan
-- 20260630_kro_claim_columns.sql. Aman dijalankan berulang.
-- =====================================================================

create table if not exists public.kro_klaim (
  kro_id     uuid primary key references public.usulan_struktur(id) on delete cascade,
  usulan_id  uuid not null references public.usulan_anggaran(id) on delete cascade,
  user_id    uuid not null,
  nama       text not null,
  aktif_pada timestamptz not null default now()
);
create index if not exists idx_kro_klaim_usulan on public.kro_klaim (usulan_id);

create table if not exists public.kro_permintaan (
  kro_id       uuid not null references public.usulan_struktur(id) on delete cascade,
  usulan_id    uuid not null references public.usulan_anggaran(id) on delete cascade,
  peminta_id   uuid not null,
  peminta_nama text not null,
  ditolak_oleh text,                        -- null = masih menunggu jawaban
  aktif_pada   timestamptz not null default now(),
  primary key (kro_id, peminta_id)
);
create index if not exists idx_kro_permintaan_usulan on public.kro_permintaan (usulan_id);

-- Tabel hanya boleh disentuh lewat fungsi di bawah (RLS aktif tanpa policy).
alter table public.kro_klaim      enable row level security;
alter table public.kro_permintaan enable row level security;
revoke all on public.kro_klaim, public.kro_permintaan from anon, authenticated;

-- Hak akses usulan: SAMA dengan policy p_usulan_select pada usulan_anggaran.
create or replace function public.kro_boleh_akses(p_usulan uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from usulan_anggaran ua
     where ua.id = p_usulan
       and (is_admin()
         or current_role_name() = 'Pimpinan'
         or (current_role_name() = 'Operator' and ua.satker_id = current_satker_id())
         or (current_role_name() = 'Reviewer' and ua.status::text in ('Diajukan','Direview')))
  );
$$;

-- Ambil KRO yang bebas / sudah milik sendiri / klaimnya kedaluwarsa. Bila
-- p_minta, sisanya (dipakai orang lain) dibuatkan permintaan izin baru.
create or replace function public.kro_ambil(p_usulan uuid, p_kro uuid[], p_minta boolean)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_saya uuid := auth.uid();
  v_nama text;
begin
  if v_saya is null or not kro_boleh_akses(p_usulan) then
    raise exception 'Anda tidak berhak mengakses usulan ini.' using errcode = '42501';
  end if;
  select coalesce(nullif(trim(nama), ''), 'Pengguna') into v_nama
    from user_profiles where id = v_saya;
  v_nama := coalesce(v_nama, 'Pengguna');

  insert into kro_klaim as k (kro_id, usulan_id, user_id, nama, aktif_pada)
  select s.id, s.usulan_id, v_saya, v_nama, now()
    from usulan_struktur s
   where s.usulan_id = p_usulan and s.level::text = 'KRO' and s.id = any (p_kro)
   order by s.id                            -- urutan tetap → cegah deadlock
  on conflict (kro_id) do update
     set user_id = excluded.user_id, nama = excluded.nama, aktif_pada = excluded.aktif_pada
   where k.user_id = excluded.user_id
      or k.aktif_pada < now() - interval '3 minutes';

  -- KRO yang sudah di tangan tidak perlu permintaan lagi.
  delete from kro_permintaan r using kro_klaim k
   where r.usulan_id = p_usulan and r.peminta_id = v_saya
     and k.kro_id = r.kro_id and k.user_id = v_saya;

  if p_minta then
    insert into kro_permintaan (kro_id, usulan_id, peminta_id, peminta_nama)
    select k.kro_id, k.usulan_id, v_saya, v_nama
      from kro_klaim k
     where k.usulan_id = p_usulan and k.kro_id = any (p_kro) and k.user_id <> v_saya
    on conflict (kro_id, peminta_id) do update
       set peminta_nama = excluded.peminta_nama, ditolak_oleh = null, aktif_pada = now();
  end if;
end $$;

-- Lepas klaim & batalkan permintaan milik sendiri.
create or replace function public.kro_lepas(p_usulan uuid, p_kro uuid[])
returns void language sql security definer set search_path = public, auth as $$
  delete from kro_klaim
   where usulan_id = p_usulan and user_id = auth.uid() and kro_id = any (p_kro);
  delete from kro_permintaan
   where usulan_id = p_usulan and peminta_id = auth.uid() and kro_id = any (p_kro);
$$;

-- Jawaban pemilik. Setuju → klaim berpindah ke peminta dalam satu perintah.
-- Hanya berlaku untuk KRO yang benar-benar sedang dipegang pemanggil.
create or replace function public.kro_jawab(
  p_usulan uuid, p_peminta uuid, p_kro uuid[], p_setuju boolean)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if p_setuju then
    update kro_klaim k
       set user_id = r.peminta_id, nama = r.peminta_nama, aktif_pada = now()
      from kro_permintaan r
     where r.kro_id = k.kro_id and r.peminta_id = p_peminta
       and r.ditolak_oleh is null
       and r.aktif_pada >= now() - interval '90 seconds'
       and k.usulan_id = p_usulan and k.user_id = auth.uid() and k.kro_id = any (p_kro);
    delete from kro_permintaan r using kro_klaim k
     where k.kro_id = r.kro_id and k.user_id = r.peminta_id
       and r.usulan_id = p_usulan and r.peminta_id = p_peminta and r.kro_id = any (p_kro);
  else
    update kro_permintaan r set ditolak_oleh = k.nama
      from kro_klaim k
     where k.kro_id = r.kro_id and k.user_id = auth.uid()
       and r.usulan_id = p_usulan and r.peminta_id = p_peminta and r.kro_id = any (p_kro);
  end if;
end $$;

-- Dipanggil berkala: perbarui klaim & permintaan sendiri, lalu kembalikan
-- keadaan terkini. KRO dalam p_minta yang sudah bebas otomatis terambil.
create or replace function public.kro_sinkron(p_usulan uuid, p_buka uuid[], p_minta uuid[])
returns json language plpgsql security definer set search_path = public, auth as $$
begin
  perform kro_ambil(p_usulan, p_buka || p_minta, false);
  update kro_permintaan set aktif_pada = now()
   where usulan_id = p_usulan and peminta_id = auth.uid() and kro_id = any (p_minta);

  return json_build_object(
    'klaim', (select coalesce(json_agg(json_build_object(
                'kro_id', k.kro_id, 'user_id', k.user_id, 'nama', k.nama) order by k.kro_id), '[]')
                from kro_klaim k
               where k.usulan_id = p_usulan
                 and k.aktif_pada >= now() - interval '3 minutes'),
    'masuk', (select coalesce(json_agg(json_build_object(
                'kro_id', r.kro_id, 'peminta_id', r.peminta_id, 'peminta_nama', r.peminta_nama)
                order by r.peminta_id, r.kro_id), '[]')
                from kro_permintaan r join kro_klaim k on k.kro_id = r.kro_id
               where r.usulan_id = p_usulan and k.user_id = auth.uid()
                 and r.ditolak_oleh is null
                 and r.aktif_pada >= now() - interval '90 seconds'),
    'ditolak', (select coalesce(json_agg(json_build_object(
                'kro_id', r.kro_id, 'oleh', r.ditolak_oleh) order by r.kro_id), '[]')
                from kro_permintaan r
               where r.usulan_id = p_usulan and r.peminta_id = auth.uid()
                 and r.ditolak_oleh is not null)
  );
end $$;

revoke all on function public.kro_boleh_akses(uuid)                      from public, anon, authenticated;
revoke all on function public.kro_ambil(uuid, uuid[], boolean)           from public, anon;
revoke all on function public.kro_lepas(uuid, uuid[])                    from public, anon;
revoke all on function public.kro_jawab(uuid, uuid, uuid[], boolean)     from public, anon;
revoke all on function public.kro_sinkron(uuid, uuid[], uuid[])          from public, anon;
grant execute on function public.kro_ambil(uuid, uuid[], boolean)        to authenticated;
grant execute on function public.kro_lepas(uuid, uuid[])                 to authenticated;
grant execute on function public.kro_jawab(uuid, uuid, uuid[], boolean)  to authenticated;
grant execute on function public.kro_sinkron(uuid, uuid[], uuid[])       to authenticated;

notify pgrst, 'reload schema';
