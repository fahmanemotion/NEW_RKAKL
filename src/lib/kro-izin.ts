// SIPPT — aturan pindah tangan KRO (murni, bisa diuji di Node).

export interface StatusKro {
  /** Semua KRO yang sedang dibuka pada usulan ini. */
  klaim: { kro_id: string; user_id: string; nama: string }[];
  /** Permintaan pengguna lain atas KRO yang sedang SAYA buka. */
  masuk: { kro_id: string; peminta_id: string; peminta_nama: string }[];
  /** Permintaan SAYA yang ditolak pemiliknya. */
  ditolak: { kro_id: string; oleh: string }[];
}

export interface HasilStatus {
  /** Tadinya saya buka, kini dipegang orang lain → harus ditutup. */
  hilang: { kro_id: string; nama: string }[];
  /** Bagian dari pilihan yang sudah di tangan saya. */
  didapat: string[];
  /** Bagian dari pilihan yang masih menunggu izin pemiliknya. */
  menunggu: string[];
  /** Bagian dari pilihan yang ditolak pemiliknya. */
  ditolak: { kro_id: string; oleh: string }[];
}

/**
 * Bandingkan keadaan layar (KRO yang dibuka + pilihan yang sedang diproses)
 * dengan keadaan database. KRO yang sudah dihapus tidak masuk kelompok mana pun.
 */
export function olahStatus(
  dibuka: Iterable<string>,
  pilihan: Iterable<string>,
  s: StatusKro,
  saya: string,
): HasilStatus {
  const pemilik = new Map(s.klaim.map((k) => [k.kro_id, k]));
  const penolak = new Map(s.ditolak.map((d) => [d.kro_id, d]));
  const h: HasilStatus = { hilang: [], didapat: [], menunggu: [], ditolak: [] };
  for (const id of dibuka) {
    const k = pemilik.get(id);
    if (k && k.user_id !== saya) h.hilang.push({ kro_id: id, nama: k.nama });
  }
  for (const id of pilihan) {
    const k = pemilik.get(id);
    const d = penolak.get(id);
    if (k?.user_id === saya) h.didapat.push(id);
    else if (d) h.ditolak.push(d);
    else if (k) h.menunggu.push(id);
  }
  return h;
}

/** Kelompokkan permintaan masuk per peminta (satu kartu per orang). */
export function kelompokPeminta(
  masuk: StatusKro["masuk"],
): { id: string; nama: string; kros: string[] }[] {
  const m = new Map<string, { id: string; nama: string; kros: string[] }>();
  for (const r of masuk) {
    const g = m.get(r.peminta_id) ?? { id: r.peminta_id, nama: r.peminta_nama, kros: [] };
    g.kros.push(r.kro_id);
    m.set(r.peminta_id, g);
  }
  return [...m.values()];
}
