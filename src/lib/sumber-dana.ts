// SIPPT — sumber dana TOR: RM, BLU, SBSN, atau gabungannya ("RM_BLU").
// Murni & dapat diuji di Node.

const SUMBER = ["RM", "BLU", "SBSN"] as const;
type SumberTunggal = (typeof SUMBER)[number];
export type SumberDana = SumberTunggal | "RM_BLU" | "RM_SBSN" | "BLU_SBSN" | "RM_BLU_SBSN";
export type BiayaSumber = Record<SumberTunggal, number>;

const NAMA: Record<SumberTunggal, string> = {
  RM: "Rupiah Murni (RM)",
  BLU: "Badan Layanan Umum (BLU)",
  SBSN: "Surat Berharga Syariah Negara (SBSN)",
};

export const PILIHAN_SUMBER_DANA: { value: SumberDana; label: string }[] = [
  { value: "RM", label: "RM: Rupiah Murni" },
  { value: "BLU", label: "BLU: PNBP/BLU" },
  { value: "SBSN", label: "SBSN: Surat Berharga Syariah Negara" },
  { value: "RM_BLU", label: "RM & BLU" },
  { value: "RM_SBSN", label: "RM & SBSN" },
  { value: "BLU_SBSN", label: "BLU & SBSN" },
  { value: "RM_BLU_SBSN", label: "RM, BLU & SBSN" },
];

const gabung = (d: SumberTunggal[]) => d.join("_") as SumberDana;
export function pecahSumberDana(v: SumberDana): SumberTunggal[] {
  return SUMBER.filter((s) => v.split("_").includes(s));
}

/** Batasi ke nilai yang dikenal; selain itu jatuh ke 'RM'. */
export function normSumberDana(v: unknown): SumberDana {
  const ada = String(v ?? "").toUpperCase().split("_");
  return gabung(SUMBER.filter((s) => ada.includes(s))) || "RM";
}

/** Sumber tunggal dari isian kertas kerja; kosong dianggap RM, yang asing → null. */
export function sumberTunggal(v: string | null | undefined): SumberTunggal | null {
  const s = String(v ?? "").toUpperCase();
  if (s.includes("BLU")) return "BLU";
  if (s.includes("SBSN")) return "SBSN";
  return !s || s.includes("RM") || s.includes("RUPIAH") ? "RM" : null;
}

/** Sumber dana menurut biaya nyata; null bila belum ada biaya. */
export function sumberDariBiaya(biaya: BiayaSumber): SumberDana | null {
  return gabung(SUMBER.filter((s) => biaya[s] > 0)) || null;
}

/** ["a","b","c"] → "a, b & c". */
function rangkai(kata: string[], penutup: string): string {
  return kata.length < 2 ? kata.join("") : kata.slice(0, -1).join(", ") + penutup + kata[kata.length - 1];
}

/** Sebutan singkat: "RM & BLU". */
export function labelSumberDana(v: SumberDana): string {
  return rangkai(pecahSumberDana(v), " & ");
}

/** Sebutan lengkap di dalam kalimat narasi. */
export function namaSumberDana(v: SumberDana): string {
  return rangkai(pecahSumberDana(v).map((s) => NAMA[s]), " dan ");
}

/** Rincian nominal bila sumbernya lebih dari satu; "" bila sumber tunggal. */
export function rincianSumberDana(v: SumberDana, biaya: BiayaSumber, rupiah: (n: number) => string): string {
  const s = pecahSumberDana(v);
  if (s.length < 2 || !s.some((x) => biaya[x] > 0)) return "";
  return `, terdiri dari ${rangkai(s.map((x) => `DIPA ${x} sebesar Rp ${rupiah(biaya[x])}`), " & ")}`;
}
