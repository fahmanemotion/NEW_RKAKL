import {
  uraiTorBank, bagianKosong, gabungNarasi, uraiNamaBerkas, netralkanKampus, buangProfil, pilihNama, perluDiperiksa, BAGIAN_TOR,
} from "./src/lib/tor-bank.ts";
import { cocokkanBank, kunciBank, kodePenuh, normKomp, statusTor, urutkanMirip, samaRo } from "./src/lib/tor-cocok.ts";
import { isiPenanda, nilaiProfil, profilBawaan, lengkapiProfil, kembalikanPenanda } from "./src/lib/tor-profil.ts";
import PizZip from "pizzip";
import { TOR_TEMPLATE_B64 } from "./src/lib/tor-template.ts";
import { buangHalamanKosongAkhir } from "./src/lib/tor-docx.ts";
import { labelSumberDana, namaSumberDana, normSumberDana, PILIHAN_SUMBER_DANA, rincianSumberDana, sumberDariBiaya, sumberTunggal } from "./src/lib/sumber-dana.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m)); };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const p = (t, butir) => `<w:p w14:paraId="1"><w:pPr>${butir ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="4"/></w:numPr>' : ""}</w:pPr><w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`;
const b = (t) => p(t, true);
const sel = (t, fill, span) => `<w:tc><w:tcPr>${span ? `<w:gridSpan w:val="${span}"/>` : ""}${fill ? `<w:shd w:val="clear" w:fill="${fill}"/>` : ""}</w:tcPr>${p(t)}</w:tc>`;
const tr = (...c) => `<w:tr w:rsidR="0">${c.join("")}</w:tr>`;
const tabel = (...r) => `<w:tbl><w:tblPr/>${r.join("")}</w:tbl>`;
const doc = (...x) => `<w:document><w:body>${x.join("")}</w:body></w:document>`;

/** Naskah tiruan bergaya bank BPSDM dari kampus lain. */
function naskah(ubah = {}) {
  const i = {
    nama: "BASIC SAFETY TRAINING (BST)", output: "Jumlah lulusan pelatihan BST sebanyak 72 Orang;", profil:
      "Politeknik Pelayaran Banten merupakan perguruan tinggi negeri yang diatur dalam Peraturan Menteri Perhubungan Nomor PM 114 Tahun 2021 tentang Organisasi dan Tata Kerja Politeknik Pelayaran Banten.",
    pelaksana: "Pelaksana kegiatan adalah bagian akademik dan unit pelatihan Politeknik Pelayaran Banten.", ...ubah,
  };
  const bulan = Array.from({ length: 12 }, (_, k) => k + 1);
  return doc(
    p("KERANGKA ACUAN KERJA"), p("[nomenklatur Komponen]"), p(i.nama), p("[kode Kegiatan-KRO-RO-Komponen]"), p("(3996.DCB.011.051)"),
    p("TAHUN ANGGARAN 2026"), p("[nama UPT]"), p("POLITEKNIK PELAYARAN BANTEN"),
    tabel(
      tr(sel("Sasaran Program"), sel(":"), sel(i.sasaran ?? "[diisikan dengan nomenklatur] Meningkatnya Kualitas SDM (SP.1)")),
      tr(sel("Volume RO"), sel(":"), sel("18.398 (Delapan belas ribu)")), tr(sel("Volume Komponen"), sel(":"), sel("72 (Tujuh Puluh Dua) Orang")),
    ),
    p("Latar Belakang"), b("Dasar Hukum"), p("Dasar hukum yang melandasi kegiatan ini:"),
    p("[diisikan dengan peraturan perundangan yang melandasi, mulai dari keputusan Presiden]"),
    b("Undang-Undang Nomor 12 Tahun 2012 tentang Pendidikan Tinggi;"),
    b("Peraturan Menteri Perhubungan Nomor PM 114 Tahun 2021 tentang Organisasi dan Tata Kerja Politkenik Pelayaran Banten;"),
    b("Keputusan Direktur Politeknik Pelayaran Banten Nomor 81 Tahun 2024 tentang Kurikulum;"),
    b("Peraturan Menteri Keuangan Nomor 32 Tahun 2025 tentang Standar Biaya Masukan Tahun Anggaran 2026;"),
    b("Gambaran Umum"), p("[Dipastikan ada benang merah yang menyambungkan pembahasan]"), p(i.profil),
    p("Pelatihan BST membekali peserta dengan keterampilan keselamatan dasar di atas kapal sesuai konvensi STCW."),
    b("Maksud dan Tujuan"), b("Maksud Kegiatan"), p("Kegiatan dimaksudkan untuk membekali peserta keterampilan keselamatan."), b("Tujuan Kegiatan"), p("Meningkatkan kompetensi pelaut Indonesia."),
    b("Output dan Outcome"), b("Output"), b("Terselenggaranya pelatihan BST;"), b(i.output), b("Outcome"), p("[menggambarkan dampak langsung dari hasil kegiatan]"), b("Meningkatnya keselamatan pelayaran."),
    b("Lingkup Kegiatan, Jenis Kegiatan dan Lokasi"), b("Lingkup Kegiatan"), p("Persiapan, pelaksanaan, dan evaluasi pelatihan."), b("Jenis Kegiatan"), p("Pelatihan teknis di kelas dan lapangan."), b("Lokasi"), p("Politeknik Pelayaran (POLTEKPEL) Banten, Jalan Raya Karang Serang Nomor 1."),
    p("Penerima Manfaat"), p("Penerima manfaat adalah peserta didik dan Civitas Akademika Poltekpel Banten."),
    p("Strategi Pencapaian Keluaran"), b("Metode Pelaksanaan"), p(i.metode ?? "Metode pelaksanaan kegiatan ini adalah swakelola dengan DIPA BLU."),
    b("Tahapan dan Waktu Pelaksanaan"), p("Kegiatan pada Tahun Anggaran 2026 diatur sebagai berikut:"), b("Persiapan"), b("Verifikasi dokumen;"), b("Pelaksanaan"), b("Pembelajaran teori;"),
    b("Pelaksana dan Penanggung Jawab"), b("Pelaksana kegiatan"), p(i.pelaksana), b("Penanggung jawab"), p("Penanggung jawab kegiatan adalah Direktur Politeknik Pelayaran"), p("(POLTEKPEL) Banten."),
    p("Kurun Waktu Pencapaian Keluaran"),
    tabel(tr(sel("Tahap Kegiatan"), sel("Bulan ke", "efefef", 12)), tr(sel(""), ...bulan.map((x) => sel(String(x), "efefef"))),
      tr(sel(i.tahap ?? "Persiapan"), ...bulan.map((x) => sel("", x <= 2 ? "cccccc" : ""))), tr(sel("Pelaksanaan"), ...bulan.map((x) => sel("", x >= 3 && x <= 11 ? "cccccc" : "auto")))),
    p("Biaya yang Diperlukan"), p("Dibutuhkan biaya dari DIPA BLU sejumlah Rp 770.350.000,-"),
  );
}
const BERKAS = "3996_DCB_011_051_Basic_Safety_Training_(BST).docx";

console.log("nama berkas:");
const n1 = uraiNamaBerkas("Folder/3996_BMA_002_051_Penyusunan_Laporan_Tracer_Study_Rev.docx.docx");
ok(n1.kode === "3996.BMA.002.051" && n1.nama === "Penyusunan Laporan Tracer Study" && n1.revisi, "kode, nama, dan tanda Rev");
ok(uraiNamaBerkas("catatan rapat.docx") === null, "nama tanpa kode → null");
ok(pilihNama("Jurnal Nasional", "JURNAL INTERNASIONAL") === "Jurnal Internasional", "berkas salah nama → pakai sampul");
ok(pilihNama("Diklat Pelaut III", "PERALATAN PRAKTEK DIKLAT") === "Diklat Pelaut III", "sampul yang jelas keliru diabaikan");
ok(pilihNama("Basic Safety Training (BST)", "BASIC SAFETY TRAINING (BST)") === "Basic Safety Training (BST)", "nama sama tetap dari berkas");

console.log("penguraian & pembersihan:");
const h = uraiTorBank(BERKAS, naskah());
ok(BAGIAN_TOR.every((x) => h.narasi[x]), "kesembilan bagian terbaca");
ok(!/\[|\]/.test(JSON.stringify(Object.values(h.narasi)).slice(1, -1)), "teks petunjuk [ … ] hilang");
ok(!/Banten|POLTEKPEL/i.test(JSON.stringify(h.narasi)), "nama kampus asal tidak tersisa");
ok(!/PM 114|Nomor 81/.test(h.narasi.DASAR_HUKUM), "peraturan milik kampus asal dikeluarkan, bukan ditukar namanya");
ok((h.narasi.DASAR_HUKUM.match(/\{DASAR_HUKUM_KAMPUS\}/g) ?? []).length === 1, "diganti satu penanda dasar hukum kampus");
ok(h.catatan.some((c) => c.tingkat === "info" && /Kurikulum/.test(c.kutipan ?? "")), "peraturan khusus yang dibuang dicatat");
ok(h.narasi.DASAR_HUKUM.includes("- {PERATURAN_SBM}") && !/2026/.test(h.narasi.DASAR_HUKUM), "peraturan SBM jadi penanda");
ok(h.narasi.DASAR_HUKUM.includes("- Undang-Undang Nomor 12 Tahun 2012"), "peraturan umum tetap utuh");
ok(h.narasi.GAMBARAN_UMUM.startsWith("{PROFIL_KAMPUS}\nPelatihan BST"), "profil kampus asal diganti penanda");
ok(h.narasi.OUTPUT_OUTCOME.includes("sebanyak {VOLUME};"), "volume → penanda");
ok(h.narasi.TAHAPAN.includes("Tahun Anggaran {TAHUN}"), "tahun anggaran → penanda");
ok(h.narasi.LINGKUP.endsWith("## Lokasi\n- {LOKASI_KAMPUS}"), "lokasi → penanda");
ok(h.narasi.PELAKSANA.includes("{UNIT_DIKLAT}, {KAMPUS}.") && h.narasi.PELAKSANA.includes("adalah {PIMPINAN} {KAMPUS}."), "pelaksana & penanggung jawab, termasuk kalimat yang terpotong");
ok(h.narasi.MAKSUD_TUJUAN.startsWith("## Maksud Kegiatan"), "sub-judul ditandai ##");
ok(JSON.stringify(h.tahapan) === JSON.stringify([{ nama: "Persiapan", bulan_mulai: 1, bulan_selesai: 2 }, { nama: "Pelaksanaan", bulan_mulai: 3, bulan_selesai: 11 }]), "matriks waktu dari arsiran tabel");
ok(h.sumberDana === "BLU" && h.identitas.sasaran_program === "Meningkatnya Kualitas SDM (SP.1)", "sumber dana & tabel identitas");
ok(!perluDiperiksa(h.catatan), "naskah bersih → siap");

console.log("yang tidak bisa diputuskan mesin ditandai:");
const h2 = uraiTorBank(BERKAS, naskah({ output: "TOT dengan peserta berjumlah 90 orang; IMDG berjumlah 240 orang;" }));
ok(perluDiperiksa(h2.catatan) && h2.narasi.OUTPUT_OUTCOME.includes("90 orang"), "beberapa jumlah berbeda → dibiarkan & ditandai periksa");
const h3 = uraiTorBank(BERKAS, naskah({ output: "Tercapainya lulusan sejumlah xxx Orang." }));
ok(h3.narasi.OUTPUT_OUTCOME.includes("sejumlah {VOLUME}") && !perluDiperiksa(h3.catatan), "isian xxx → volume kertas kerja");
const h4 = uraiTorBank("4627_EBD_955_051_Layanan_Keuangan.docx", naskah({ pelaksana: "Pelaksana kegiatan adalah Sub Bagian Keuangan, BP3IP." }));
ok(perluDiperiksa(h4.catatan), "nama unit khas kampus asal → periksa");
const h5 = uraiTorBank(BERKAS, naskah({ tahap: "Seminar dosen Potekpel Banten Tahun 2026" }));
ok(h5.tahapan[0].nama === "Seminar dosen {KAMPUS_SINGKAT} Tahun {TAHUN}" && !perluDiperiksa(h5.catatan), "nama tahapan di matriks waktu ikut dinetralkan");
ok(perluDiperiksa(uraiTorBank(BERKAS, naskah({ tahap: "Menerbitkan jurnal Meteor STIP Marunda" })).catatan), "sisa nama tempat di matriks waktu → periksa");
ok(uraiTorBank("x.docx", doc(p("Surat biasa"))).narasi.METODE === undefined, "dokumen bukan TOR tidak membuat galat");

for (const t of ["[diisikan dengan nomenklatur dan kode “sasaran” pada Renstra Meningkatnya Mutu (SP.1)", "diisikan dengan nomenklatur pada RSPP] Meningkatnya Mutu (SP.1)"])
  ok(uraiTorBank(BERKAS, naskah({ sasaran: t })).identitas.sasaran_program === "Meningkatnya Mutu (SP.1)", "petunjuk dengan kurung hilang sebelah dibuang dari tabel identitas");
const metode = (t) => uraiTorBank(BERKAS, naskah({ metode: t })).narasi.METODE;
ok(metode("Pelaksanaan dengan pagu anggaran Rupiah Murni berdasarkan DIPA Politeknik Pelayaran Banten.") === "Pelaksanaan dengan pagu anggaran {SUMBER_DANA} berdasarkan DIPA {KAMPUS}.", "pagu anggaran Rupiah Murni → sumber dana kertas kerja");
ok(metode("Swakelola menggunakan sumber dana Badan Layanan Umum (BLU) kampus.") === "Swakelola menggunakan sumber dana {SUMBER_DANA} kampus.", "sumber dana BLU → sumber dana kertas kerja");
ok(metode("Kegiatan pengelolaan PNBP/BLU dilakukan setiap bulan oleh bendahara.").includes("PNBP/BLU"), "BLU di luar sumber dana dibiarkan");

console.log("nama kampus:");
ok(netralkanKampus("Direktur Politeknik Ilmu Pelayaran (PIP) Semarang") === "{PIMPINAN} {KAMPUS}", "PIP Semarang");
ok(netralkanKampus("Kepala Balai Pendidikan dan Pelatihan Transportasi Laut (BP2TL) Jakarta") === "{PIMPINAN} {KAMPUS}", "BP2TL + jabatan Kepala");
ok(netralkanKampus("dosen Potekpel Malahayati") === "dosen {KAMPUS_SINGKAT}", "salah ketik Potekpel");
ok(netralkanKampus("Kepala Badan Pengembangan SDM Perhubungan") === "Kepala Badan Pengembangan SDM Perhubungan", "BPSDM tidak ikut terganti");
ok(netralkanKampus("Pusat Pengembangan SDM Perhubungan Laut") === "Pusat Pengembangan SDM Perhubungan Laut" && netralkanKampus("Pusat Pengembangan SDM Perhubungan Laut", true) === "{KAMPUS}", "Pusbang hanya diganti pada naskah milik Pusbang");
const campur = "{KAMPUS} adalah unit pelaksana teknis di bawah Kementerian Perhubungan. Muatan berbahaya adalah semua jenis muatan yang memerlukan penanganan khusus karena sifat dan cirinya membahayakan keselamatan manusia serta lingkungan laut.";
ok(buangProfil(campur).startsWith("Muatan berbahaya"), "uraian kegiatan di paragraf profil tidak ikut terbuang");

console.log("pencocokan komponen:");
const bank = [
  ["1975.DAB.002.601", "Dukungan Penyelenggaraan Diklat"], ["3996.DCB.011.601", "Dukungan Penyelengaraan Diklat"], ["3996.SAB.005.601", "Dukungan Penyelenggaraan Diklat"],
  ["3996.DCB.018.053", "Jurnal Nasional"], ["3996.DCB.018.055", "Penelitian Ilmiah"], ["3996.CAA.002.051", "Pengadaan Bus Sedang"], ["3996.CAA.002.051", "Pengadaan Komputer Kelas"],
  ["3996.SAB.004.065", "Diklat Pelaut - III (DP-III) Pembentukan Teknika"], ["3996.DCB.005.053", "Diklat Pelaut Pemutakhiran Ahli Nautika Tingkat III"], ["3996.SAB.005.065", "Diklat Pelaut III (DP-III) Pembentukan Teknika"], [null, "Basic Safety Training (BST)"],
].map(([kode, komponen_nama]) => ({ kode, komponen_nama, komponen_key: kunciBank(kode, komponen_nama) }));
const c = (kode, nama) => cocokkanBank(bank, { kode, nama });
ok(c("3996.SAB.005.601", "Dukungan Penyelenggaraan Diklat").baris.kode === "3996.SAB.005.601", "nama kembar dibedakan kodenya");
ok(c("3996.DDA.002.051", "Penelitian Ilmiah")?.cara === "nama", "kode pindah KRO → cocok lewat nama");
ok(c("3996.DDA.002.052", "Publikasi Jurnal Nasional")?.cara === "mirip", "judul saling memuat → mirip");
ok(c("3996.DDA.002.053", "Publikasi Jurnal Internasional") === null, "nasional ≠ internasional");
ok(c("3996.SAB.005.066", "Diklat Pelaut - III (DP-III) Pembentukan ETO") === null, "ETO ≠ Teknika");
ok(c("", "Diklat Pelaut Pemutakhiran Ahli Nautika Tingkat - III Manajemen") === null, "tingkat III ≠ III Manajemen");
ok(c("3996.CAA.002.051", "Pengadaan Komputer Kelas dan PC").baris.komponen_nama === "Pengadaan Komputer Kelas", "satu kode beberapa naskah → nama terdekat");
ok(c("3996.DCB.018.053", "Pemeliharaan Gedung") === null, "kode dipakai ulang kegiatan lain → tidak dicocokkan");
ok(c("3996.DCB.011.051", "Basic Safety Training (BST)")?.cara === "nama", "naskah lama tanpa kode tetap terpakai");
ok(kodePenuh("3996", "3996.DCB", "3996.DCB.011", "051") === "3996.DCB.011.051" && kodePenuh("3996", "DCB", "051", "051") === "3996.DCB.051.051", "kode lengkap dari kode penuh maupun singkat");
ok(normKomp("Diklat Pelaut - I (DP-I) Nautika") === "diklat pelaut i nautika", "normalisasi nama");

const b0 = { kode: "3996.SAB.005.065", komponen_nama: "x", komponen_key: "x", status: "siap" };
ok(statusTor("penuh", null) === "sendiri" && statusTor("belum", null) === "kosong" && statusTor("belum", { baris: b0, cara: "kode" }) === "siap", "status: diisi sendiri, kosong, siap");
ok(statusTor("belum", { baris: b0, cara: "mirip" }) === "periksa" && statusTor("belum", { baris: { ...b0, status: "periksa" }, cara: "kode" }) === "periksa", "status: hanya mirip atau bertanda → perlu diperiksa");
ok(statusTor("sebagian", { baris: b0, cara: "kode" }) === "siap" && statusTor("sebagian", null) === "periksa", "terisi sebagian: siap bila pustaka melengkapi, selain itu perlu diperiksa");
const sebagian = { DASAR_HUKUM: "milik sendiri", GAMBARAN_UMUM: "  " }, gab = gabungNarasi(sebagian, h.narasi);
ok(gab.DASAR_HUKUM === "milik sendiri" && gab.GAMBARAN_UMUM === h.narasi.GAMBARAN_UMUM && bagianKosong(gab).length === 0, "tulisan sendiri dipertahankan, bagian kosong dilengkapi dari pustaka");
ok(bagianKosong(sebagian).length === 8 && bagianKosong(null).length === 9 && bagianKosong(gabungNarasi(sebagian, null)).length === 8, "bagian yang tetap kosong terhitung");
ok(urutkanMirip(bank, { kode: "3996.SAB.005.066", nama: "Diklat Pelaut - III (DP-III) Pembentukan ETO" })[0].kode === "3996.SAB.005.065", "saran salinan: komponen termirip di RO yang sama lebih dulu");
ok(samaRo("3996.SAB.005.065", "3996.SAB.005.066") && !samaRo("3996.DCB.018.053", "3996.DDA.002.052") && !samaRo(null, ""), "indikator hanya dipakai dalam RO yang sama");

console.log("profil kampus:");
const pip = profilBawaan("Politeknik Ilmu Pelayaran Makassar"), nilai = nilaiProfil(pip);
ok(isiPenanda("- {DASAR_HUKUM_KAMPUS}", nilai).split("\n").length === 4 && isiPenanda("- {DASAR_HUKUM_KAMPUS}", nilai).split("\n").every((s) => s.startsWith("- ")), "satu penanda → beberapa butir");
ok(isiPenanda("adalah {PIMPINAN} {KAMPUS}.", nilai) === "adalah Direktur Politeknik Ilmu Pelayaran Makassar.", "penanda di tengah kalimat");
ok(isiPenanda("TA {TAHUN}", nilai) === "TA {TAHUN}", "penanda yang belum diberi nilai dibiarkan");
ok(isiPenanda("sebanyak {VOLUME};", { VOLUME: "" }) === "sebanyak ……;", "volume kosong terlihat jelas");
const sby = profilBawaan("Politeknik Pelayaran Surabaya");
ok(sby.singkat === "Poltekpel Surabaya" && isiPenanda("A\n{PROFIL_KAMPUS}\nB", nilaiProfil(sby)) === "A\nB", "kampus lain: nama terisi, profil kosong tidak meninggalkan baris");
ok(!/Makassar/.test(JSON.stringify(sby)), "kampus lain tidak mewarisi data Makassar");
ok(lengkapiProfil({ kota: "Gowa", aneh: 1 }, "Politeknik Ilmu Pelayaran Makassar").kota === "Gowa", "profil tersimpan menimpa bawaan");
const bolak = Object.entries(h.narasi).every(([, t]) => kembalikanPenanda(isiPenanda(t, nilai), pip) === t);
ok(bolak, "isi lalu kembalikan → naskah netral semula");

console.log("sumber dana TOR:");
const biaya = (RM, BLU, SBSN) => ({ RM, BLU, SBSN }), rp = (n) => `${n},-`;
ok(sumberDariBiaya(biaya(0, 0, 9)) === "SBSN" && sumberDariBiaya(biaya(1, 2, 0)) === "RM_BLU" && sumberDariBiaya(biaya(0, 0, 0)) === null, "ditentukan dari biaya nyata, termasuk SBSN");
ok(labelSumberDana("SBSN") === "SBSN" && namaSumberDana("SBSN") === "Surat Berharga Syariah Negara (SBSN)", "SBSN disebut SBSN, bukan RM");
ok(labelSumberDana("RM_BLU") === "RM & BLU" && namaSumberDana("RM_BLU") === "Rupiah Murni (RM) dan Badan Layanan Umum (BLU)" && rincianSumberDana("RM_BLU", biaya(5, 7, 0), rp) === ", terdiri dari DIPA RM sebesar Rp 5,- & DIPA BLU sebesar Rp 7,-", "kalimat RM & BLU tidak berubah");
ok(rincianSumberDana("RM_BLU_SBSN", biaya(1, 2, 3), rp) === ", terdiri dari DIPA RM sebesar Rp 1,-, DIPA BLU sebesar Rp 2,- & DIPA SBSN sebesar Rp 3,-" && rincianSumberDana("SBSN", biaya(0, 0, 3), rp) === "", "rincian hanya bila sumbernya lebih dari satu");
ok(PILIHAN_SUMBER_DANA.every((p) => normSumberDana(p.value) === p.value) && normSumberDana("blu_rm") === "RM_BLU" && normSumberDana("??") === "RM" && normSumberDana(null) === "RM", "nilai tersimpan dibaca kembali utuh, yang asing menjadi RM");
ok(sumberTunggal("SBSN") === "SBSN" && sumberTunggal("PNBP/BLU") === "BLU" && sumberTunggal("Rupiah Murni") === "RM" && sumberTunggal(null) === "RM" && sumberTunggal("HIBAH") === null, "isian kertas kerja dikenali");

console.log("dokumen jadi:");
const templat = new PizZip(Buffer.from(TOR_TEMPLATE_B64, "base64")).file("word/document.xml").asText(), rapi = buangHalamanKosongAkhir(templat);
ok(/<\/w:sectPr><\/w:pPr><\/w:p>\s*<\/w:body>/.test(templat) && /<\/w:p><w:sectPr\b[\s\S]*<\/w:sectPr><\/w:body>/.test(rapi), "tidak ada halaman kosong di akhir dokumen");
ok((rapi.match(/<w:sectPr/g) ?? []).length === 1 && rapi.match(/<w:pgSz[^>]*>/)[0] === templat.match(/<w:pgSz[^>]*>/)[0] && buangHalamanKosongAkhir(rapi) === rapi, "ukuran kertas & margin tetap");

console.log(`\n${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
