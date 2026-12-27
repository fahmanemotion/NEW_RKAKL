// Tanggal tanda tangan pada RAB, TOR, dan POK (menu Referensi → Tempat & Tgl).
// Satu sumber aturan agar ketiga dokumen selalu mencetak tanggal yang sama.

export const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export interface PengaturanTgl {
  /** null = hari ini (otomatis), 0 = dikosongkan untuk ditulis tangan, 1–31 = tetap. */
  hari: number | null;
  /** 1–12; null = bulan berjalan saat dokumen dibuat. */
  bulan: number | null;
  /** null = tahun berjalan saat dokumen dibuat. */
  tahun: number | null;
}

/** Ruang kosong untuk menulis tanggal. Spasi tak-putus: spasi biasa bisa
 *  diringkas menjadi satu oleh Word dan HTML. */
export const RUANG_TANGGAL = "\u00a0".repeat(10);

export const jumlahHari = (bulan: number, tahun: number): number =>
  new Date(tahun, bulan, 0).getDate();

/** Pengaturan → tanggal yang dicetak. hari null = dikosongkan. */
export function uraiTglTtd(
  p: Partial<PengaturanTgl> | null | undefined,
  kini: Date = new Date(),
): { hari: number | null; bulan: number; tahun: number } {
  const sekarang = { hari: kini.getDate(), bulan: kini.getMonth() + 1, tahun: kini.getFullYear() };
  if (p?.hari == null) return sekarang; // "hari ini" = tanggal utuh hari ini
  const bulan = p.bulan ?? sekarang.bulan;
  const tahun = p.tahun ?? sekarang.tahun;
  return { hari: p.hari === 0 ? null : Math.min(p.hari, jumlahHari(bulan, tahun)), bulan, tahun };
}

/** "27 Desember 2026", atau "          Desember 2026" bila tanggalnya dikosongkan. */
export function teksTglTtd(p: Partial<PengaturanTgl> | null | undefined, kini?: Date): string {
  const t = uraiTglTtd(p, kini);
  return `${t.hari ?? RUANG_TANGGAL} ${BULAN[t.bulan - 1]} ${t.tahun}`;
}
