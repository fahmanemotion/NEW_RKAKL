import { jsPDF } from "jspdf";
import { buildKertasKerja } from "./src/lib/kertas-kerja.ts";
import {
  angkaPok, volumePok, namaLokasi, tandaKomponen, buildPokBaris, bagiHalaman,
} from "./src/lib/pok.ts";
import { gambarPok, teksAman } from "./src/lib/pok-pdf.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m)); };

console.log("format angka & teks:");
ok(angkaPok(131056987000) === "131,056,987,000", "uang memakai koma ribuan ala SAKTI");
ok(angkaPok(null) === "0", "uang kosong → 0");
ok(volumePok(7840) === "7840.0", "volume tanpa pemisah ribuan, satu desimal");
ok(volumePok(499.5) === "499.5" && volumePok(2.25) === "2.25", "volume desimal dipertahankan");
ok(namaLokasi("19.51-KOTA MAKASSAR") === "KOTA MAKASSAR", "kode lokasi dibuang");
ok(namaLokasi("KOTA MAKASSAR") === "KOTA MAKASSAR", "lokasi tanpa kode tetap");
ok(tandaKomponen("Utama") === "U" && tandaKomponen(null) === "U", "komponen utama / belum diisi → U");
ok(tandaKomponen("Pendukung") === "P" && tandaKomponen("Penunjang") === "P", "pendukung / penunjang → P");
ok(teksAman("A \u2192 B \u2265 2\u00a0m\u00b2 \u2013 x") === "A -> B >= 2 m\u00b2 \u2013 x", "karakter di luar font diganti");

const N = (id, parent_id, level, kode, uraian, x = {}) =>
  ({ id, parent_id, level, kode, uraian, urutan: 0, jumlah: 0, volume: null, satuan: null, harga: null, ...x });
const D = (id, p, uraian, volume, satuan, harga, x = {}) =>
  N(id, p, "DETAIL", null, uraian, { volume, satuan, harga, jumlah: volume * harga, sumber_dana: "RM", ...x });

const struktur = [
  N("p", null, "PROGRAM", "022.12.DL", "Program Vokasi"),
  N("k", "p", "KEGIATAN", "1975", "Pengembangan SDM"),
  N("kro", "k", "KRO", "1975.DCB", "Pelatihan Bidang Infrastruktur"),
  N("ro1", "kro", "RO", "1975.DCB.003", "Tenaga Pendidik", { satuan: "Orang" }),
  N("ro2", "kro", "RO", "1975.DCB.008", "Diklat Teknis"),
  N("c1", "ro1", "KOMPONEN", "051", "Pendidik Kompeten", { volume: 5, satuan: "Orang" }),
  N("c2", "ro2", "KOMPONEN", "501", "Diklat Kerjasama", { volume: 300, satuan: "Kegiatan" }),
  N("s1", "c1", "SUB_KOMPONEN", "A", "Bantuan Diklat"),
  N("s2", "c2", "SUB_KOMPONEN", "A", "Diploma IV"),
  N("a1", "s1", "AKUN", "525112", "Belanja Barang", { sumber_dana: "BLU" }),
  N("a2", "s2", "AKUN", "521211", "Belanja Bahan", { sumber_dana: "RM" }),
  D("d1", "a1", "TOT 6.09", 1, "ORG", 4500000, { sumber_dana: "BLU" }),
  D("d2", "a1", "Kemeja", 72, "Buah", 1000, { urutan: 1, volume_rincian: [{ qty: 24, sat: "Orang" }, { qty: 3, sat: "Buah" }] }),
  D("d3", "a1", "Narasumber 2 org x 4 jam", 8, "OJ", 900000, { urutan: 2, volume_rincian: [{ qty: 2, sat: "org" }, { qty: 4, sat: "jam" }] }),
  D("d4", "a2", "> Tenaga Alih Daya", 0, null, 0),
  N("h", "a2", "HEADER", null, "Perwira Jaga", { urutan: 1 }),
  D("d5", "h", "Jaga malam", 10, "OJ", 25000),
];
const kk = buildKertasKerja(struktur);
const opsi = { lokus: "19.51-KOTA MAKASSAR", kppn: "054-Makassar I", jenisKomponen: new Map([["c2", "Pendukung"]]) };
const baris = buildPokBaris(kk.rows, opsi);
const cari = (u) => baris.find((b) => b.uraian.startsWith(u));

console.log("buildPokBaris:");
ok(baris.filter((b) => b.tipe === "LOKASI").length === 1 && cari("Lokasi : KOTA MAKASSAR"), "baris Lokasi di bawah KRO");
ok(baris.filter((b) => b.tipe === "KPPN").length === 2 && cari("(KPPN.054-Makassar I)"), "baris KPPN di bawah tiap akun");
ok(cari("Pelatihan").uraian.endsWith("[Base Line]"), "KRO bertanda [Base Line]");
ok(cari("Pelatihan").volume === "305.0 Orang, Kegiatan", "volume KRO menggabungkan satuan RO: " + cari("Pelatihan").volume);
ok(cari("Diklat Teknis").volume === "300.0 Kegiatan", "satuan RO kosong → satuan komponennya");
ok(cari("Pendidik").tanda === "U" && cari("Diklat Kerjasama").tanda === "P", "tanda U / P");
ok(cari("Pendidik").volume === "", "komponen tanpa kolom volume, seperti contoh");
ok(cari("Belanja Barang").sumber === "BLU" && cari("Belanja Bahan").sumber === "RM", "sumber dana di baris akun");
ok(cari("Kemeja").uraian === "Kemeja (24 Orang x 3 Buah)", "rincian volume ditulis di uraian");
ok(cari("Narasumber").uraian === "Narasumber 2 org x 4 jam", "rincian yang sudah ditulis tidak diulang");
ok(cari("Tenaga Alih").tipe === "HEADER" && cari("Tenaga Alih").jumlah === "", "judul kelompok impor bukan rincian Rp 0");
ok(cari("Perwira").tipe === "HEADER" && cari("Perwira").jumlah === "250,000", "header memuat jumlah isinya");

console.log("bagiHalaman:");
const b = (tipe) => ({ tipe });
const pola = [];
for (let i = 0; i < 40; i++) pola.push(b("AKUN"), b("KPPN"), b("DETAIL"), b("DETAIL"), b("DETAIL"));
const hal = bagiHalaman(pola, pola.map(() => 13), 528);
ok(hal.flat().join() === pola.map((_, i) => i).join(), "semua baris tercetak tepat sekali & berurutan");
ok(hal.every((h) => h.length * 13 <= 528), "tidak ada halaman yang meluap");
ok(hal.every((h) => pola[h.at(-1)].tipe === "DETAIL"), "judul tidak tertinggal di kaki halaman");
ok(bagiHalaman([b("PROGRAM"), b("KEGIATAN"), b("KRO")], [300, 300, 300], 528).flat().length === 3, "kelompok lebih tinggi dari halaman tetap tercetak");

console.log("gambarPok:");
const id = {
  tahun: 2027, kementerianKode: "022", kementerianNama: "Kementerian Perhubungan", unitKode: "12", unitNama: "BPSDMP",
  satkerKode: "287494", satkerNama: "Politeknik", kota: "Makassar", tanggal: "13 Januari 2027",
  pejabat: { nama: "Pejabat Uji, M.Pd", pangkat: "Pembina (IV/a)", nip: "19700101 200001 1 001" },
};
const cetak = (brs, total, ident = id) => {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: false });
  gambarPok(doc, brs, total, ident);
  return { n: doc.getNumberOfPages(), teks: Buffer.from(doc.output("arraybuffer")).toString("latin1") };
};
let h1 = cetak(baris, kk.totalJumlah);
ok(h1.n === 1, "usulan kecil → satu halaman");
ok(h1.teks.includes("RINCIAN KERTAS KERJA SATKER T.A. 2027") && h1.teks.includes("(\\(287494\\))"), "judul & kode satker tercetak");
ok(h1.teks.includes(`(${angkaPok(kk.totalJumlah)})`), "alokasi = total usulan: " + angkaPok(kk.totalJumlah));
ok(h1.teks.includes("(MAKASSAR, 13 Januari 2027)") && h1.teks.includes("197001012000011001"), "tempat, tanggal, dan NIP tercetak");
const kosong = cetak(baris, 1, { ...id, tanggal: "\u00a0".repeat(10) + " Januari 2027" }).teks;
ok(kosong.includes(`(MAKASSAR, ${" ".repeat(11)}Januari 2027)`), "tanggal dikosongkan \u2192 ruang tulis tidak diringkas");
ok(cetak(baris, 1, { ...id, pejabat: null }).n === 1, "tanpa KPA di Referensi tetap bisa dicetak");
ok(cetak([], 0).n === 1, "tanpa rincian tetap menghasilkan satu halaman");

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
