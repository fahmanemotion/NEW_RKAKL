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

/** Terapkan perubahan dari layar. hari: null = kembali ke "hari ini". */
export function ubahTgl(
  t: PengaturanTgl,
  p: Partial<PengaturanTgl>,
  kini: Date = new Date(),
): PengaturanTgl {
  if (p.hari === null) return { hari: null, bulan: null, tahun: null };
  const sekarang = uraiTglTtd(null, kini);
  const lama = uraiTglTtd(t, kini);
  const hari = p.hari ?? lama.hari ?? 0;
  const bulan = p.bulan ?? lama.bulan;
  const tahun = p.tahun ?? lama.tahun;
  // Tanggal kosong pada bulan ini: bulan & tahun ikut berjalan, tidak dikunci.
  if (hari === 0 && bulan === sekarang.bulan && tahun === sekarang.tahun) {
    return { hari: 0, bulan: null, tahun: null };
  }
  return { hari: Math.min(hari, jumlahHari(bulan, tahun)), bulan, tahun };
}

/** Ketikan bulan → 1–12: angka ("3") atau awal nama yang tidak ganda ("mar"). */
export function bacaBulan(teks: string): number | null {
  const s = teks.trim().toLowerCase();
  if (/^\d+$/.test(s)) return Number(s) >= 1 && Number(s) <= 12 ? Number(s) : null;
  const cocok = s ? BULAN.flatMap((b, i) => (b.toLowerCase().startsWith(s) ? [i + 1] : [])) : [];
  return cocok.length === 1 ? cocok[0] : null;
}
