/**
 * Filter "cari di beberapa kolom" untuk PostgREST .or(). Kata cari dikutip agar
 * koma, titik, dan tanda kurung dibaca sebagai teks, bukan sebagai sintaks filter.
 */
export function saringCari(kolom: string[], cari: string): string {
  const nilai = `"%${cari.trim().replace(/[\\"]/g, "\\$&")}%"`;
  return kolom.map((k) => `${k}.ilike.${nilai}`).join(",");
}
