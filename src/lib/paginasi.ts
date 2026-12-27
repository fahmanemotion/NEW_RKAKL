// SIPPT — hitungan halaman tabel. Murni & dapat diuji.

export interface Halaman<T> {
  isi: T[];
  halaman: number; // halaman aktif, sudah dijaga dalam batas 1..jumlah
  jumlah: number; // banyaknya halaman (minimal 1)
  dari: number; // nomor baris pertama yang tampil (0 bila kosong)
  sampai: number; // nomor baris terakhir yang tampil
}

/** Potong daftar menjadi satu halaman. */
export function ambilHalaman<T>(data: T[], halaman: number, ukuran: number): Halaman<T> {
  const jumlah = Math.max(1, Math.ceil(data.length / ukuran));
  const kini = Math.min(Math.max(1, Math.trunc(halaman) || 1), jumlah);
  const awal = (kini - 1) * ukuran;
  const isi = data.slice(awal, awal + ukuran);
  return { isi, halaman: kini, jumlah, dari: isi.length ? awal + 1 : 0, sampai: awal + isi.length };
}

/**
 * Nomor yang ditampilkan di navigasi; null = "…". Paling banyak 7 tempat dan
 * selalu memuat halaman pertama & terakhir, sehingga letak tombol tidak bergeser.
 */
export function nomorHalaman(kini: number, jumlah: number): (number | null)[] {
  const urut = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (jumlah <= 7) return urut(1, jumlah);
  if (kini <= 4) return [...urut(1, 5), null, jumlah];
  if (kini >= jumlah - 3) return [1, null, ...urut(jumlah - 4, jumlah)];
  return [1, null, kini - 1, kini, kini + 1, null, jumlah];
}
