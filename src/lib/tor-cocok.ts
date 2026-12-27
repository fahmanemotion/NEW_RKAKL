// SIPPT — pencocokan komponen kertas kerja dengan pustaka narasi TOR.
// Urutan: KODE lengkap → nama persis → nama yang saling memuat. Kode didahulukan
// karena nama tidak unik ("Dukungan Penyelenggaraan Diklat" ada di beberapa RO).
// Murni & dapat diuji di Node.

/** Normalisasi nama komponen agar pencocokan longgar: huruf kecil, buang "(...)"
 *  (mis. "(BST)"), buang tanda baca, rapikan spasi. */
export function normKomp(s: string): string {
  return String(s || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Kode lengkap "3996.DCB.011.051"; tahan bila RO/komponen tersimpan singkat. */
export function kodePenuh(kegiatan: string, kro: string, ro: string, komponen: string): string {
  const gabung = (induk: string, anak: string) => {
    const a = (anak || "").trim();
    if (!a) return induk;
    return !induk || a === induk || a.startsWith(induk + ".") ? a : `${induk}.${a}`;
  };
  return gabung(gabung(gabung((kegiatan || "").trim(), kro), ro), komponen);
}

export interface IndeksBank {
  komponen_key: string;
  komponen_nama: string;
  kode: string | null;
}
export type CaraCocok = "kode" | "nama" | "mirip";
export interface HasilCocok<T extends IndeksBank> {
  baris: T;
  cara: CaraCocok;
}

/** Kunci simpan pustaka: kode + nama, sebab satu kode bisa punya beberapa naskah. */
export function kunciBank(kode: string | null | undefined, nama: string): string {
  const n = normKomp(nama);
  return kode ? `${kode}|${n}` : n;
}

const UMUM = new Set("diklat layanan dan yang di for the of and to training pelatihan pendidikan".split(" "));
/** Kata pembeda: bila hanya ada di salah satu nama, keduanya komponen yang berbeda. */
export const PEMBEDA = new Set(
  ("i ii iii iv v vi nautika teknika eto dek mesin manajemen nasional internasional pembentukan peningkatan " +
    "pemutakhiran revalidasi basic advanced advance dasar pendidik kependidikan").split(" "),
);
const kata = (s: string) => normKomp(s).split(" ").filter(Boolean);

function miripNama(a: string, b: string): number {
  const x = new Set(kata(a)), y = new Set(kata(b));
  const sama = [...x].filter((w) => y.has(w)).length;
  return sama / Math.max(1, x.size + y.size - sama);
}
function adaKataSama(a: string, b: string): boolean {
  const y = new Set(kata(b));
  return kata(a).some((w) => !UMUM.has(w) && y.has(w));
}
function salingMemuat(a: string, b: string): boolean {
  const [pendek, panjang] = [normKomp(a), normKomp(b)].sort((p, q) => p.length - q.length);
  if (pendek.length < 10 || !pendek.includes(" ") || !` ${panjang} `.includes(` ${pendek} `)) return false;
  const p = new Set(pendek.split(" "));
  return !panjang.split(" ").some((w) => PEMBEDA.has(w) && !p.has(w));
}
/** Kedekatan kode: 2 = KRO sama, 1 = kegiatan sama. */
function dekat(a: string, b: string | null): number {
  const [x, y] = [a.split("."), (b ?? "").split(".")];
  return x[0] && x[0] === y[0] ? (x[1] === y[1] ? 2 : 1) : 0;
}

export function cocokkanBank<T extends IndeksBank>(
  bank: readonly T[],
  k: { kode: string; nama: string },
): HasilCocok<T> | null {
  const terbaik = (calon: T[]) =>
    calon
      .map((baris) => ({ baris, n: miripNama(baris.komponen_nama, k.nama) + dekat(k.kode, baris.kode) }))
      .sort((a, b) => b.n - a.n || (a.baris.kode ?? "").localeCompare(b.baris.kode ?? ""))[0]?.baris;

  // Kode sama tetapi namanya sama sekali lain = kode sudah dipakai kegiatan baru.
  const byKode = k.kode ? terbaik(bank.filter((b) => b.kode === k.kode && adaKataSama(b.komponen_nama, k.nama))) : undefined;
  if (byKode) return { baris: byKode, cara: "kode" };

  const n = normKomp(k.nama);
  if (!n) return null;
  const byNama = terbaik(bank.filter((b) => normKomp(b.komponen_nama) === n));
  if (byNama) return { baris: byNama, cara: "nama" };
  const byMirip = terbaik(bank.filter((b) => salingMemuat(b.komponen_nama, k.nama)));
  return byMirip ? { baris: byMirip, cara: "mirip" } : null;
}

/** Keadaan TOR sebuah komponen: diisi sendiri, siap dari pustaka, perlu diperiksa, atau kosong. */
export type StatusTor = "sendiri" | "siap" | "periksa" | "kosong";
/** Seberapa banyak bagian narasi yang tersimpan pada usulan itu sendiri. */
export type IsiSendiri = "penuh" | "sebagian" | "belum";
export function statusTor(sendiri: IsiSendiri, cocok: HasilCocok<IndeksBank & { status: string }> | null): StatusTor {
  if (sendiri === "penuh") return "sendiri";
  // Terisi sebagian tanpa naskah pustaka: sisanya akan kosong di dokumen.
  if (!cocok) return sendiri === "sebagian" ? "periksa" : "kosong";
  return cocok.baris.status === "periksa" || cocok.cara === "mirip" ? "periksa" : "siap";
}

/** Naskah yang layak disalin untuk kegiatan baru: judul paling mirip & kode terdekat dulu. */
export function urutkanMirip<T extends IndeksBank>(bank: readonly T[], k: { kode: string; nama: string }): T[] {
  return bank
    .map((b) => ({ b, n: miripNama(b.komponen_nama, k.nama) + dekat(k.kode, b.kode) * 0.1 + (samaRo(k.kode, b.kode) ? 0.1 : 0) }))
    .sort((x, y) => y.n - x.n || x.b.komponen_nama.localeCompare(y.b.komponen_nama))
    .map((x) => x.b);
}

/** RO yang sama? ("3996.SAB.005.066" & "3996.SAB.005.065") — indikator di hal. 2 berlaku per RO. */
export function samaRo(a: string | null, b: string | null): boolean {
  const ro = (s: string | null) => (s ?? "").split(".").slice(0, 3).join(".");
  return ro(a).split(".").length === 3 && ro(a) === ro(b);
}
