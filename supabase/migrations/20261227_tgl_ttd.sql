-- Tanggal tanda tangan (RAB, TOR, POK): hari, bulan, dan tahun diatur terpisah
-- supaya tanggalnya bisa dikosongkan untuk ditulis tangan.
-- Aman diulang; hanya MENAMBAH kolom, versi aplikasi lama tetap berjalan.

alter table public.pengaturan_rab
  add column if not exists hari  smallint check (hari between 0 and 31),
  add column if not exists bulan smallint check (bulan between 1 and 12),
  add column if not exists tahun smallint check (tahun between 2000 and 2100);

comment on column public.pengaturan_rab.hari  is 'NULL = hari ini (otomatis), 0 = dikosongkan (ditulis tangan), 1-31 = tetap.';
comment on column public.pengaturan_rab.bulan is 'NULL = bulan berjalan saat dokumen dibuat.';
comment on column public.pengaturan_rab.tahun is 'NULL = tahun berjalan saat dokumen dibuat.';
comment on column public.pengaturan_rab.tanggal is 'Tidak dipakai lagi; digantikan kolom hari, bulan, tahun.';

-- Tanggal yang sudah pernah diatur dibawa ke kolom baru.
update public.pengaturan_rab
   set hari = extract(day from tanggal), bulan = extract(month from tanggal), tahun = extract(year from tanggal)
 where tanggal is not null and hari is null and bulan is null and tahun is null;
