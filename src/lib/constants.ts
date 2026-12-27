// SIPPT — konstanta domain bersama (selaras dengan enum database).

export const LEVELS = ['PROGRAM', 'KEGIATAN', 'KRO', 'RO', 'KOMPONEN', 'SUB_KOMPONEN', 'AKUN', 'HEADER', 'DETAIL'] as const;
export type Level = (typeof LEVELS)[number];

// Urutan + label tampilan grid.
export const LEVEL_LABEL: Record<Level, string> = {
  PROGRAM: 'Program',
  KEGIATAN: 'Kegiatan',
  KRO: 'KRO',
  RO: 'RO',
  KOMPONEN: 'Komponen',
  SUB_KOMPONEN: 'Sub Komponen',
  AKUN: 'Akun',
  HEADER: 'Header',
  DETAIL: 'Detail Belanja',
};

// Anak dari tiap level (untuk tombol "Tambah …" dinamis ala SAKTI).
export const CHILD_OF: Partial<Record<Level, Level>> = {
  PROGRAM: 'KEGIATAN',
  KEGIATAN: 'KRO',
  KRO: 'RO',
  RO: 'KOMPONEN',
  KOMPONEN: 'SUB_KOMPONEN',
  SUB_KOMPONEN: 'AKUN',
  AKUN: 'DETAIL',
  HEADER: 'DETAIL',
};

export const STATUS = ['Draft', 'Diajukan', 'Direview', 'Disetujui', 'Final'] as const;
export type Status = (typeof STATUS)[number];

// Alur persetujuan: Draft → Diajukan → Direview → Disetujui → Final.
export const STATUS_NEXT: Record<Status, Status | null> = {
  Draft: 'Diajukan',
  Diajukan: 'Direview',
  Direview: 'Disetujui',
  Disetujui: 'Final',
  Final: null,
};

export const STATUS_COLOR: Record<Status, string> = {
  Draft: 'bg-peach-100 text-peach-800 dark:bg-peach-900/50 dark:text-peach-200',
  Diajukan: 'bg-brand-100 text-brand-800 dark:bg-brand-800/60 dark:text-brand-100',
  Direview: 'bg-navy-100 text-navy-700 dark:bg-navy-700/50 dark:text-navy-100',
  Disetujui: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  Final: 'bg-emerald-700 text-white',
};

/** Lencana untuk status yang tidak dikenal. */
export const STATUS_COLOR_LAIN = 'bg-muted text-muted-foreground';

export const KATEGORI_BELANJA = [
  'Belanja Pegawai', 'Belanja Barang', 'Belanja Modal',
] as const;
export type KategoriBelanja = (typeof KATEGORI_BELANJA)[number];

export const ROLES = ['Administrator', 'Operator', 'Reviewer', 'Pimpinan'] as const;
export type RoleName = (typeof ROLES)[number];

export const SUMBER_DANA = ['RM', 'BLU', 'SBSN'] as const;
export type SumberDana = (typeof SUMBER_DANA)[number];

// Jenis belanja detail: Operasional / Non Operasional (menggantikan pilihan
// Sumber Dana di form detail — sumber dana otomatis ikut akun).
export const JENIS_BELANJA = [
  { value: 'OPS', label: 'Operasional' },
  { value: 'NON_OPS', label: 'Non Operasional' },
] as const;
export type JenisBelanja = (typeof JENIS_BELANJA)[number]['value'];

/**
 * Belanja Operasional = output "Layanan Perkantoran" (kode RO berakhiran ".994",
 * mis. 4627.EBA.994) — mencakup komponen Gaji & Tunjangan (001) dan Operasional
 * & Pemeliharaan Kantor (002) beserta SELURUH detail turunannya. Output lain →
 * Non Operasional. Jenis belanja ditentukan OTOMATIS (bukan input manual).
 */
export const SUFIKS_OUTPUT_OPERASIONAL = '.994';

/** True bila kode termasuk output operasional (Layanan Perkantoran). */
export function isKodeOperasional(kode: string | null | undefined): boolean {
  return kode != null && kode.endsWith(SUFIKS_OUTPUT_OPERASIONAL);
}

// Format rupiah ribuan tanpa simbol (gaya kertas kerja SAKTI).
export const fmtN = (n: number | null | undefined) =>
  Math.round(Number(n) || 0).toLocaleString('id-ID');
export const fmtRp = (n: number | null | undefined) => 'Rp ' + fmtN(n);
/** Rupiah ringkas untuk label grafik: "Rp 61,2 M", "Rp 850 jt". */
export const fmtRpRingkas = (n: number | null | undefined) => {
  const v = Number(n) || 0;
  const [bagi, satuan] =
    Math.abs(v) >= 1e12 ? [1e12, ' T'] : Math.abs(v) >= 1e9 ? [1e9, ' M'] : Math.abs(v) >= 1e6 ? [1e6, ' jt'] : [1, ''];
  return 'Rp ' + (v / bagi).toLocaleString('id-ID', { maximumFractionDigits: bagi === 1 ? 0 : 1 }) + satuan;
};
/** Persen satu desimal gaya Indonesia: "72,8%". */
export const fmtPersen = (n: number) => n.toFixed(1).replace('.', ',') + '%';

/** Label KPPN & lokasi satker untuk grid Penganggaran dan cetakan POK. */
export const labelKppn = (kode: string | null | undefined) => `${kode || '054'}-Makassar I`;
export const LOKUS_BAWAAN = '19.51-KOTA MAKASSAR';
