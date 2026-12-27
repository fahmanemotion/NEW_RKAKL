// SIRANGGA — menu Aktivitas: menerjemahkan catatan perubahan input anggaran menjadi
// kalimat & daftar "sebelum → sesudah". Murni & dapat diuji. Datanya dari fungsi database
// aktivitas_anggaran() (lihat supabase/migrations/20261227_aktivitas.sql).
import { fmtN, fmtRp, LEVEL_LABEL, type Level } from "./constants.ts";

export const JENIS_AKTIVITAS = ["Tambah", "Ubah", "Hapus", "Salin", "Status"] as const;
export type JenisAktivitas = (typeof JENIS_AKTIVITAS)[number];

type Isi = Record<string, unknown>;
export interface BarisIsi { level: Level | null; lama: Isi | null; baru: Isi | null } // level null = usulan
export interface Aktivitas {
  id: number;
  waktu: string;
  jenis: JenisAktivitas;
  banyak: number; // seluruh baris yang tersentuh, termasuk turunan
  akar: number; // baris teratas saja
  nilai: number | null;
  nama: string;
  peran: string | null;
  tahun: number | null;
  tahap: string | null;
  isi: BarisIsi[]; // paling banyak 20, yang teratas lebih dulu
  jalur: { level: Level; kode: string | null; uraian: string | null }[];
}
export interface DaftarAktivitas {
  total: number;
  ringkas: { hari_ini: number; pelaku: number; ubah: number; hapus: number; semua: number; sejak: string | null };
  pengguna: { id: string; nama: string }[];
  baris: Aktivitas[];
}
export interface Perubahan { bagian: string; kolom: string; dari: string; ke: string }

const teks = (v: unknown) => (v == null ? "" : String(v));
const angka = (v: unknown) =>
  v == null || v === "" ? "" : Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const rupiah = (v: unknown) => (v == null || v === "" ? "" : fmtRp(Number(v)));

/** Kolom yang ditampilkan, berurutan, beserta cara menuliskannya. */
const KOLOM: [string, string, (v: unknown) => string][] = [
  ["status", "Status", teks],
  ["kode", "Kode", teks],
  ["uraian", "Uraian", teks],
  ["volume_rincian", "Rincian volume", (v) =>
    Array.isArray(v) ? v.map((s: { qty?: unknown; sat?: unknown }) => `${angka(s.qty)} ${teks(s.sat)}`.trim()).join(" x ") : ""],
  ["volume", "Volume", angka],
  ["satuan", "Satuan", teks],
  ["harga", "Harga satuan", rupiah],
  ["jumlah", "Jumlah", rupiah],
  ["sumber_dana", "Sumber dana", teks],
  ["jenis_belanja", "Kategori", (v) => (v === "OPS" ? "Operasional" : v === "NON_OPS" ? "Non Operasional" : teks(v))],
];

const namaLevel = (b: BarisIsi) => (b.level ? LEVEL_LABEL[b.level] : "Usulan");

/** "Akun 521211", "Detail Belanja · Topi Peserta" */
export function namaBagian(b: BarisIsi): string {
  const isi = b.baru ?? b.lama ?? {};
  const uraian = teks(isi.uraian);
  if (!b.level) return "Usulan";
  if (isi.kode) return `${namaLevel(b)} ${teks(isi.kode)}`;
  return uraian ? `${namaLevel(b)} · ${uraian}` : namaLevel(b);
}

/** Selisih tiap kolom, hanya yang benar-benar berbeda setelah dituliskan. */
export function daftarPerubahan(a: Aktivitas): Perubahan[] {
  if (a.jenis !== "Ubah" && a.jenis !== "Status") return [];
  return a.isi.flatMap((b) =>
    KOLOM.flatMap(([kunci, kolom, tulis]) => {
      const dari = tulis(b.lama?.[kunci]);
      const ke = tulis(b.baru?.[kunci]);
      return dari === ke ? [] : [{ bagian: namaBagian(b), kolom, dari, ke }];
    }),
  );
}

/** Kalimat ringkas: "menghapus KRO beserta 45 baris di bawahnya". */
export function kalimat(a: Aktivitas): string {
  if (a.jenis === "Status") return "mengubah status usulan";
  if (a.jenis === "Salin") return "menyalin isi dari usulan lain";
  const kerja = { Tambah: "menambah", Ubah: "mengubah", Hapus: "menghapus" }[a.jenis];
  const pertama = a.isi[0];
  if (!pertama) return `${kerja} rincian`;
  if (!pertama.level) {
    const sisa = a.banyak - 1;
    return `${a.jenis === "Tambah" ? "membuat" : kerja} usulan${sisa > 0 ? ` beserta ${fmtN(sisa)} baris isinya` : ""}`;
  }
  const teratas = a.isi.slice(0, a.akar);
  const seragam = teratas.every((b) => b.level === pertama.level);
  const apa = a.akar === 1 ? namaLevel(pertama) : `${fmtN(a.akar)} ${seragam ? namaLevel(pertama) : "bagian"}`;
  const turunan = a.banyak - a.akar;
  return `${kerja} ${apa}${turunan > 0 ? ` beserta ${fmtN(turunan)} baris di bawahnya` : ""}`;
}

/** Letak bagian yang disentuh; bila beberapa sekaligus, letak induknya. */
const letak = (a: Aktivitas) => (a.akar > 1 ? a.jalur.slice(0, -1) : a.jalur);

/** Kode lengkap letaknya: "3996.DDA.002.053.A.521211". */
export function kodeLetak(a: Aktivitas): string {
  let kode = "";
  for (const j of letak(a)) {
    if (!j.kode) continue;
    // Kode KRO & RO sudah memuat kode induknya; komponen ke bawah belum.
    const lengkap = ["PROGRAM", "KEGIATAN", "KRO", "RO"].includes(j.level);
    kode = lengkap || !kode ? j.kode : `${kode}.${j.kode}`;
  }
  return kode;
}

export const uraianLetak = (a: Aktivitas) => teks(letak(a).at(-1)?.uraian);

/** Ringkasan kolom Rincian untuk tindakan selain Ubah/Status. */
export function ringkasan(a: Aktivitas): string {
  const pertama = a.isi[0];
  if (a.jenis === "Salin") return `${fmtN(Number(pertama?.baru?.salin))} baris · ${rupiah(a.nilai ?? 0)}`;
  if (a.banyak === 1 && pertama?.level) return hitungan(pertama);
  return a.nilai ? `Nilai ${rupiah(a.nilai)}` : "";
}

/** Isi satu baris detail: "12 OB × Rp 41.250.000 = Rp 495.000.000". */
export function hitungan(b: BarisIsi): string {
  const x = b.baru ?? b.lama ?? {};
  const volume = `${angka(x.volume ?? 0)} ${teks(x.satuan)}`.trim();
  if (b.level === "DETAIL") return `${volume} × ${rupiah(x.harga ?? 0)} = ${rupiah(x.jumlah ?? 0)}`;
  return x.volume ? `Volume ${volume}` : "";
}

/* ── Waktu selalu WITA, tidak bergantung pengaturan komputer ─────────────── */
const ZONA = "Asia/Makassar";
export const tglWita = (w: string | Date) => new Date(w).toLocaleDateString("sv-SE", { timeZone: ZONA }); // yyyy-mm-dd
export const jamWita = (w: string) =>
  new Date(w).toLocaleTimeString("id-ID", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" }).replace(".", ":");
/** "Hari ini · Minggu, 27 Desember 2026" */
export function judulTanggal(tgl: string, kini: Date = new Date()): string {
  const panjang = new Date(tgl + "T12:00:00Z").toLocaleDateString("id-ID", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  const selisih = Math.round((Date.parse(tglWita(kini)) - Date.parse(tgl)) / 864e5);
  return selisih === 0 ? `Hari ini · ${panjang}` : selisih === 1 ? `Kemarin · ${panjang}` : panjang;
}
