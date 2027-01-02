// SIRANGGA — simpanan struktur usulan di memori peramban. Murni & dapat diuji.
//
// Struktur satu usulan (ribuan baris) dipakai Dashboard, Review, Laporan, TOR, dan input
// anggaran. Tanpa simpanan, tiap menu mengunduhnya dari nol. Di sini ia diunduh sekali;
// pemakaian berikutnya hanya menanyakan "apakah masih versi ini?" ke database.
//
// Simpanan hidup selama tab tidak dimuat ulang, dan login selalu memuat ulang halaman,
// jadi data satu akun tidak terbawa ke akun lain.

/** `baris` null = versi yang dikirim masih yang terbaru. */
export interface JawabanVersi<T> { versi: string | null; baris: T[] | null }
export type Ambil<T> = (id: string, versi: string | null) => Promise<JawabanVersi<T>>;

export function buatSimpanan<T>(ambil: Ambil<T>, batas = 6) {
  const isi = new Map<string, { versi: string | null; baris: T[]; urut: number }>();
  const berjalan = new Map<string, Promise<T[]>>();
  let nomor = 0;

  /** Keadaan database SAAT INI (selalu bertanya). Wajib dipakai setelah menulis data. */
  async function muat(id: string): Promise<T[]> {
    const urut = ++nomor;
    const lama = isi.get(id);
    const j = await ambil(id, lama?.versi ?? null);
    const kini = isi.get(id);
    // Jawaban yang diminta belakangan sudah masuk lebih dulu → jangan ditimpa yang lama.
    if (kini && kini.urut > urut) return kini.baris;
    const baris = j.baris ?? lama?.baris;
    if (!baris) throw new Error("Data rincian tidak lengkap. Coba muat ulang halaman.");
    isi.delete(id); // disisipkan ulang agar menjadi yang terakhir dipakai
    isi.set(id, { versi: j.versi, baris, urut });
    for (const k of isi.keys()) {
      if (isi.size <= batas) break;
      isi.delete(k);
    }
    return baris;
  }

  /** Seperti `muat`, tetapi beberapa pembaca yang meminta bersamaan berbagi satu unduhan. */
  function muatBersama(id: string): Promise<T[]> {
    const ada = berjalan.get(id);
    if (ada) return ada;
    const p = muat(id).finally(() => berjalan.delete(id));
    berjalan.set(id, p);
    return p;
  }

  return { muat, muatBersama, tersimpan: (id: string): T[] | undefined => isi.get(id)?.baris };
}
