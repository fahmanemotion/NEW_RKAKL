-- ============================================================================
-- SIPPT — BANK TOR: naskah TOR seragam BPSDM untuk semua kampus.
--
-- 1) tor_isi_template mendapat KODE komponen, sehingga pencocokan tidak lagi
--    bergantung pada nama saja (nama yang sama ada di beberapa RO), serta status
--    & catatan hasil pembersihan naskah.
-- 2) master_satker.profil_tor menyimpan isian milik kampus (profil, lokasi, dasar
--    hukum lembaga) yang menggantikan penanda pada naskah bank.
--
-- Hanya MENAMBAH kolom; data lama tidak diubah dan aplikasi versi lama tetap jalan.
-- ============================================================================

alter table public.tor_isi_template
  add column if not exists kode    text,
  add column if not exists sumber  text,
  add column if not exists status  text  not null default 'siap',
  add column if not exists catatan jsonb not null default '[]'::jsonb;

alter table public.tor_isi_template drop constraint if exists tor_isi_template_status_cek;
alter table public.tor_isi_template
  add constraint tor_isi_template_status_cek check (status in ('siap', 'periksa'));

create index if not exists idx_tor_tmpl_kode on public.tor_isi_template (kode);

alter table public.master_satker
  add column if not exists profil_tor jsonb;

notify pgrst, 'reload schema';
