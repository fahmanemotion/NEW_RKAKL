// SIPPT — penyusun baris POK ("Rincian Kertas Kerja Satker" ala SAKTI).
// Murni & bebas framework: mengubah hasil buildKertasKerja menjadi baris siap
// cetak dan membaginya ke halaman. Penggambaran PDF ada di pok-pdf.ts.

import type { KKRow } from "./kertas-kerja";

export type PokTipe =
  | "PROGRAM"
  | "KEGIATAN"
  | "KRO"
  | "LOKASI"
  | "RO"
  | "KOMPONEN"
  | "SUB_KOMPONEN"
  | "AKUN"
  | "KPPN"
  | "HEADER"
  | "DETAIL";

/** Satu baris tabel POK; semua nilai sudah berupa teks siap cetak. */
export interface PokBaris {
  tipe: PokTipe;
  kode: string;
  uraian: string;
  volume: string;
  harga: string;
  jumlah: string;
  tanda: string; // kolom kecil di kanan jumlah: U / P
  sumber: string; // kolom SD/CP: RM / BLU / SBSN
}

export interface PokPejabat {
  nama: string;
  pangkat: string;
  nip: string;
}

export interface PokIdentitas {
  tahun: number;
  kementerianKode: string;
  kementerianNama: string;
  unitKode: string;
  unitNama: string;
  satkerKode: string;
  satkerNama: string;
  kota: string;
  tanggal: Date;
  pejabat: PokPejabat | null;
}

export interface PokOpsi {
  lokus: string; // mis. "19.51-KOTA MAKASSAR"
  kppn: string; // mis. "054-Makassar I"
  /** jenis komponen dari master ("Utama"/"Pendukung"), per id baris. */
  jenisKomponen?: Map<string, string | null>;
}

/** Angka uang gaya SAKTI: 131,056,987,000. */
export const angkaPok = (n: number | null | undefined): string =>
  Math.round(Number(n) || 0).toLocaleString("en-US");

/** Volume gaya SAKTI: minimal satu desimal, tanpa pemisah ribuan (7840.0). */
export function volumePok(n: number | null | undefined): string {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(v * 10) ? v.toFixed(1) : v.toFixed(2);
}

/** "19.51-KOTA MAKASSAR" → "KOTA MAKASSAR". */
export const namaLokasi = (lokus: string): string =>
  lokus.replace(/^[\d.\s]+-\s*/, "").trim();

/**
 * Tanda komponen: P = penunjang, selain itu U = utama. Komponen yang jenisnya
 * belum diisi di Referensi dianggap utama — sama dengan grid Penganggaran yang
 * menampilkan "Jumlah Komponen Utama [100.00%]".
 */
export const tandaKomponen = (jenis: string | null | undefined): "U" | "P" =>
  /pendukung|penunjang/i.test(jenis ?? "") ? "P" : "U";

/** Rincian volume bertingkat: "(24 Orang x 3 Buah)"; kosong bila tak perlu. */
function teksRincian(r: KKRow): string {
  const seg = r.segments ?? [];
  if (seg.length < 2) return "";
  // Uraian yang sudah memuat perkalian (mis. "2 org x 4 jam") tidak diulang.
  if (/\d+\s*[^\s\d]\S*\s*[x×]\s*\d+/i.test(r.uraian)) return "";
  return ` (${seg.map((s) => `${s.qty} ${s.sat}`.trim()).join(" x ")})`;
}

const TIPE = new Set<string>([
  "PROGRAM", "KEGIATAN", "KRO", "RO", "KOMPONEN",
  "SUB_KOMPONEN", "AKUN", "HEADER", "DETAIL",
]);

/** Ubah baris kertas kerja menjadi baris POK, termasuk baris Lokasi & KPPN. */
export function buildPokBaris(rows: KKRow[], opsi: PokOpsi): PokBaris[] {
  const anak = new Map<string, KKRow[]>();
  for (const r of rows) {
    if (!r.parentId) continue;
    const a = anak.get(r.parentId);
    if (a) a.push(r);
    else anak.set(r.parentId, [r]);
  }

  // Satuan KRO/RO: milik sendiri, atau gabungan satuan di bawahnya
  // (mis. "Orang, Kegiatan") bila belum diisi.
  const satuanOf = (r: KKRow): string => {
    if (r.satuan?.trim()) return r.satuan.trim();
    if (r.level !== "KRO" && r.level !== "RO") return "";
    const unik = new Map<string, string>();
    for (const c of anak.get(r.id) ?? []) {
      const s = satuanOf(c);
      if (s && !unik.has(s.toLowerCase())) unik.set(s.toLowerCase(), s);
    }
    return [...unik.values()].join(", ");
  };
  const volumeOf = (r: KKRow) => `${volumePok(r.vol)} ${satuanOf(r)}`.trim();

  const out: PokBaris[] = [];
  const push = (tipe: PokTipe, uraian: string, isi: Partial<PokBaris> = {}) =>
    out.push({
      tipe, uraian, kode: "", volume: "", harga: "", jumlah: "", tanda: "", sumber: "",
      ...isi,
    });

  for (const r of rows) {
    if (!TIPE.has(r.level)) continue;
    const kode = r.kode;
    const jumlah = angkaPok(r.jumlah);
    switch (r.level) {
      case "KRO":
        push("KRO", `${r.uraian}[Base Line]`, { kode, jumlah, volume: r.vol ? volumeOf(r) : "" });
        push("LOKASI", `Lokasi : ${namaLokasi(opsi.lokus)}`);
        break;
      case "RO":
        push("RO", r.uraian, { kode, jumlah, volume: r.vol ? volumeOf(r) : "" });
        break;
      case "KOMPONEN":
        push("KOMPONEN", r.uraian, {
          kode, jumlah, tanda: tandaKomponen(opsi.jenisKomponen?.get(r.id)),
        });
        break;
      case "AKUN":
        push("AKUN", r.uraian, { kode, jumlah, sumber: r.sumber === "-" ? "" : r.sumber });
        push("KPPN", `(KPPN.${opsi.kppn})`);
        break;
      case "HEADER":
        push("HEADER", r.uraian.replace(/^[>\s]+/, ""), { jumlah });
        break;
      case "DETAIL":
        // Judul kelompok hasil impor tersimpan sebagai detail bernilai nol
        // ("> Tenaga Alih Daya"): dicetak sebagai judul, bukan rincian Rp 0.
        if (!r.jumlah && /^\s*>/.test(r.uraian)) {
          push("HEADER", r.uraian.replace(/^[>\s]+/, ""));
          break;
        }
        push("DETAIL", r.uraian.replace(/^\s*-\s*/, "") + teksRincian(r), {
          jumlah, volume: volumeOf(r), harga: angkaPok(r.harga),
        });
        break;
      default:
        push(r.level as PokTipe, r.uraian, { kode, jumlah });
    }
  }
  return out;
}

const TINGKAT: Record<PokTipe, number> = {
  PROGRAM: 0, KEGIATAN: 1, KRO: 2, LOKASI: 3, RO: 4, KOMPONEN: 5,
  SUB_KOMPONEN: 6, AKUN: 7, KPPN: 8, HEADER: 9, DETAIL: 10,
};

/**
 * Bagi baris ke halaman. Judul (akun, sub komponen, dst.) tidak dibiarkan
 * sendirian di kaki halaman: ia ikut pindah bersama isi pertamanya.
 */
export function bagiHalaman(
  baris: PokBaris[],
  tinggi: number[],
  tinggiHalaman: number,
): number[][] {
  const halaman: number[][] = [];
  let kini: number[] = [];
  let pakai = 0;
  const tutup = () => {
    if (kini.length) halaman.push(kini);
    kini = [];
    pakai = 0;
  };

  for (let i = 0; i < baris.length; ) {
    // Kelompok = judul beruntun yang makin dalam + baris isi pertamanya.
    let akhir = i;
    let h = tinggi[i];
    while (
      akhir + 1 < baris.length &&
      TINGKAT[baris[akhir + 1].tipe] > TINGKAT[baris[akhir].tipe] &&
      h + tinggi[akhir + 1] <= tinggiHalaman
    ) {
      akhir++;
      h += tinggi[akhir];
    }
    if (pakai + h > tinggiHalaman) tutup();
    for (; i <= akhir; i++) {
      kini.push(i);
      pakai += tinggi[i];
    }
  }
  tutup();
  return halaman;
}

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
export const tanggalPok = (d: Date): string =>
  `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
