import { teksTglTtd, uraiTglTtd, jumlahHari, RUANG_TANGGAL } from "./src/lib/tgl-ttd.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m)); };
const kini = new Date(2026, 11, 27);
const teks = (hari, bulan = null, tahun = null, d = kini) => teksTglTtd({ hari, bulan, tahun }, d);

console.log("tanggal tanda tangan:");
ok(teksTglTtd(null, kini) === "27 Desember 2026", "belum diatur \u2192 hari ini");
ok(teks(null) === "27 Desember 2026", "Hari ini \u2192 tanggal utuh hari ini");
ok(teks(null, 3, 2025) === "27 Desember 2026", "Hari ini mengabaikan sisa bulan/tahun lama");
ok(teks(0) === `${RUANG_TANGGAL} Desember 2026`, "Dikosongkan \u2192 bulan & tahun berjalan tetap tercetak");
ok(!/^\s*\d/.test(teks(0)), "Dikosongkan \u2192 tidak ada angka tanggal");
ok(teks(0, null, null, new Date(2027, 0, 5)) === `${RUANG_TANGGAL} Januari 2027`, "Dikosongkan \u2192 ikut berganti bulan & tahun");
ok(teks(0, 3, 2027) === `${RUANG_TANGGAL} Maret 2027`, "Dikosongkan dengan bulan & tahun pilihan");
ok(teks(5, 1, 2027) === "5 Januari 2027", "tanggal pilihan dicetak apa adanya");
ok(teks(31, 2, 2027) === "28 Februari 2027" && teks(31, 2, 2028) === "29 Februari 2028", "tanggal tak pernah melebihi jumlah hari");
ok(jumlahHari(2, 2028) === 29 && jumlahHari(4, 2027) === 30 && jumlahHari(12, 2026) === 31, "jumlah hari per bulan");
ok(uraiTglTtd({ hari: 0, bulan: null, tahun: 2027 }, kini).tahun === 2027, "tahun sampul TOR mengikuti pilihan");
ok(!/ {2}/.test(RUANG_TANGGAL) && RUANG_TANGGAL.length === 10, "ruang kosong memakai spasi tak-putus");

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
