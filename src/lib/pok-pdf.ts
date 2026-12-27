// SIPPT — penggambar PDF POK. Tata letak (posisi kolom, ukuran huruf, warna)
// mengikuti cetakan "Rincian Kertas Kerja Satker" dari SAKTI, kertas A4 tegak.
// Satuan: point (1/72 inci), titik nol di kiri atas.

import type { jsPDF } from "jspdf";
import {
  angkaPok,
  bagiHalaman,
  type PokBaris,
  type PokIdentitas,
  type PokTipe,
} from "./pok.ts";

type Warna = [number, number, number];
type Gaya = "normal" | "bold" | "italic";

const HITAM: Warna = [0, 0, 0];
const WARNA: Partial<Record<PokTipe, Warna>> = {
  PROGRAM: [12, 12, 94],
  KEGIATAN: [0, 0, 255],
  KRO: [177, 3, 1],
};
const GAYA: Partial<Record<PokTipe, Gaya>> = {
  RO: "bold",
  KOMPONEN: "bold",
  SUB_KOMPONEN: "italic",
};
const X_KODE: Partial<Record<PokTipe, number>> = {
  PROGRAM: 23, KEGIATAN: 25, KRO: 25, RO: 27, KOMPONEN: 27, SUB_KOMPONEN: 29, AKUN: 32,
};

const HURUF = 7;
const SPASI = 8.05; // jarak antar baris teks dalam satu sel
const ISI_ATAS = 143;
const ISI_BAWAH = 671;
const KIRI = 21;
const KANAN = 574;
const GARIS_KOLOM = [81.5, 281.5, 341.5, 416.5, 525.5, 551.5];

/** Font standar PDF hanya mengenal Latin-1/cp1252; karakter lain diganti. */
export function teksAman(s: string): string {
  return s
    .replace(/[\u2192\u21d2]/g, "->")
    .replace(/\u2265/g, ">=")
    .replace(/\u2264/g, "<=")
    .replace(/[\u2010\u2011\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7e\xa1-\xff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/g, (c) => {
      const dasar = c.normalize("NFKD").replace(/[^\x20-\x7e]/g, "");
      return dasar || "?";
    })
    .trim();
}

interface BarisSiap extends PokBaris {
  uraianBaris: string[];
  volumeBaris: string[];
}

export function gambarPok(doc: jsPDF, baris: PokBaris[], total: number, id: PokIdentitas): void {
  const huruf = (gaya: Gaya, ukuran: number, warna: Warna = HITAM) => {
    doc.setFont("helvetica", gaya);
    doc.setFontSize(ukuran);
    doc.setTextColor(...warna);
  };
  const pecah = (s: string, lebar: number): string[] =>
    s ? (doc.splitTextToSize(teksAman(s), lebar) as string[]) : [];
  const garis = (x1: number, y1: number, x2: number, y2: number, tebal = 1) => {
    doc.setLineWidth(tebal);
    doc.line(x1, y1, x2, y2);
  };

  // ── Ukur tiap baris, lalu bagi ke halaman ────────────────────────────────
  const siap: BarisSiap[] = baris.map((b) => {
    huruf(GAYA[b.tipe] ?? "normal", HURUF);
    const lebar = b.tipe === "DETAIL" || b.tipe === "HEADER" ? 178 : 194;
    return { ...b, uraianBaris: pecah(b.uraian, lebar), volumeBaris: pecah(b.volume, 57) };
  });
  const tinggi = siap.map((b) => {
    const n = Math.max(b.uraianBaris.length, b.volumeBaris.length, 1);
    return n === 1 ? 13 : n * SPASI + 3;
  });
  const halaman = bagiHalaman(siap, tinggi, ISI_BAWAH - ISI_ATAS);
  if (halaman.length === 0) halaman.push([]);

  // ── Kop + kepala tabel (diulang tiap halaman) ────────────────────────────
  const kop = (nomor: number) => {
    huruf("bold", 10);
    doc.text(`RINCIAN KERTAS KERJA SATKER T.A. ${id.tahun}`, 297.5, 32.1, { align: "center" });
    const isian: [string, string, string][] = [
      ["KEMEN/LEMB", id.kementerianKode, id.kementerianNama.toUpperCase()],
      ["UNIT ORG", id.unitKode, id.unitNama],
      ["UNIT KERJA", id.satkerKode, id.satkerNama.toUpperCase()],
    ];
    isian.forEach(([label, kode, nama], i) => {
      const y = 46.4 + i * 13;
      huruf("bold", 8);
      doc.text(label, 20, y);
      huruf(i === 0 ? "bold" : "normal", 8);
      if (kode) doc.text(`(${kode})`, 120, y);
      huruf("normal", 8);
      doc.text(teksAman(nama), 200, y);
    });
    huruf("bold", 8);
    doc.text("ALOKASI", 20, 85.4);
    huruf("normal", 8);
    doc.text("Rp.", 120, 85.4);
    doc.text(angkaPok(total), 142, 85.4);

    huruf("normal", HURUF);
    doc.text("Halaman :", 496, 98);
    garis(496, 98.6, 527.9, 98.6, 0.39);
    doc.text(String(nomor), 550, 98);
    garis(550, 98.6, 550 + doc.getTextWidth(String(nomor)), 98.6, 0.39);

    doc.setLineWidth(1);
    doc.rect(20, 104, 554, 39);
    garis(20, 129.5, 574, 129.5);
    garis(280.5, 116.5, 550.5, 116.5);
    for (const x of [80.5, 280.5, 550.5]) garis(x, 104, x, 143);
    for (const x of [340.5, 415.5]) garis(x, 116.5, x, 143);
    huruf("bold", 8);
    const tengah = (s: string, x: number, y: number) => doc.text(s, x, y, { align: "center" });
    tengah("KODE", 50, 119.9);
    tengah("PROGRAM/ KEGIATAN/ KRO/ RO/ KOMPONEN/", 180, 115.3);
    tengah("SUBKOMP/ DETIL", 180, 124.5);
    tengah(`PERHITUNGAN TAHUN ${id.tahun}`, 415, 113.4);
    tengah("VOLUME", 310, 126.4);
    tengah("HARGA SATUAN", 377.5, 126.4);
    tengah("JUMLAH BIAYA", 482.5, 126.4);
    tengah("SD/", 562.5, 115.3);
    tengah("CP", 562.5, 124.5);
    huruf("normal", HURUF);
    [50, 180, 310, 377.5, 482.5, 562.5].forEach((x, i) => tengah(`(${i + 1})`, x, 139));

    // Bingkai isi tabel: tinggi tetap, seperti cetakan SAKTI.
    doc.rect(KIRI, ISI_ATAS, KANAN - KIRI, ISI_BAWAH - ISI_ATAS);
    for (const x of GARIS_KOLOM) garis(x, ISI_ATAS, x, ISI_BAWAH);
  };

  // ── Satu baris isi ───────────────────────────────────────────────────────
  const isi = (b: BarisSiap, atas: number, h: number) => {
    const pusat = atas + h / 2 + 2.6; // garis dasar teks satu baris
    const mulai = (n: number) => pusat - ((n - 1) * SPASI) / 2;
    const rinci = b.tipe === "DETAIL" || b.tipe === "HEADER";
    huruf(GAYA[b.tipe] ?? "normal", HURUF, WARNA[b.tipe]);

    if (b.kode) doc.text(teksAman(b.kode), X_KODE[b.tipe] ?? 23, pusat);
    if (b.tipe === "DETAIL") doc.text("-", 90, pusat);
    if (b.tipe === "HEADER") doc.text(">", 86, pusat);
    const xUraian = rinci ? 101 : 83;
    b.uraianBaris.forEach((s, i) => {
      const y = mulai(b.uraianBaris.length) + i * SPASI;
      doc.text(s, xUraian, y);
      if (b.tipe === "AKUN") garis(xUraian, y + 0.6, xUraian + doc.getTextWidth(s), y + 0.6, 0.39);
    });
    b.volumeBaris.forEach((s, i) =>
      doc.text(s, 311, mulai(b.volumeBaris.length) + i * SPASI, { align: "center" }),
    );
    if (b.harga) doc.text(b.harga, 415, pusat, { align: "right" });
    if (b.jumlah) {
      doc.text(b.jumlah, rinci || b.tipe === "AKUN" ? 523 : 520, pusat, { align: "right" });
    }
    if (b.tanda) doc.text(b.tanda, 535, pusat, { align: "center" });
    if (b.sumber) doc.text(b.sumber, 562, pusat, { align: "center" });

    if (b.tipe === "KRO") {
      doc.setLineDashPattern([5, 3], 0);
      garis(22, atas + h, 283, atas + h);
      doc.setLineDashPattern([], 0);
    }
  };

  halaman.forEach((nomorBaris, p) => {
    if (p > 0) doc.addPage();
    kop(p + 1);
    let y = ISI_ATAS + 1;
    for (const i of nomorBaris) {
      isi(siap[i], y, tinggi[i]);
      y += tinggi[i];
    }
  });

  // ── Catatan & tanda tangan (halaman terakhir, di bawah tabel) ────────────
  huruf("normal", HURUF);
  doc.text("Catatan :", 21, 692);
  ["1. U = Komponen Utama", "2. P = Komponen Penunjang", "3. * = Blokir"].forEach((s, i) =>
    doc.text(s, 54, 692 + i * 13),
  );
  const tengahTtd = 485;
  huruf("normal", 8);
  // teksAman() meringkas spasi, jadi ruang kosong tanggal ditambahkan sesudahnya.
  doc.text(`${teksAman(id.kota.toUpperCase())}, ${id.tanggal.replace(/\u00a0/g, " ")}`, tengahTtd, 686, { align: "center" });
  if (id.pejabat) {
    const nama = teksAman(id.pejabat.nama);
    huruf("bold", 8);
    doc.text(nama, tengahTtd, 798, { align: "center" });
    const w = doc.getTextWidth(nama);
    garis(tengahTtd - w / 2, 798.8, tengahTtd + w / 2, 798.8, 0.5);
    huruf("normal", 8);
    doc.text(
      teksAman(`${id.pejabat.pangkat} ${id.pejabat.nip.replace(/\s+/g, "")}`),
      tengahTtd, 811, { align: "center" },
    );
  }
}

/** Buat berkas PDF POK. Pustaka PDF baru diunduh saat tombol ditekan. */
export async function buatPdfPok(
  baris: PokBaris[],
  total: number,
  id: PokIdentitas,
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  doc.setProperties({ title: `Rincian Kertas Kerja Satker T.A. ${id.tahun}`, subject: "POK" });
  gambarPok(doc, baris, total, id);
  return doc.output("blob");
}
