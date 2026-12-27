import { ambilHalaman, nomorHalaman } from "./src/lib/paginasi.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m)); };
const data = Array.from({ length: 312 }, (_, i) => i + 1);

console.log("ambilHalaman:");
let h = ambilHalaman(data, 1, 25);
ok(h.isi.length === 25 && h.dari === 1 && h.sampai === 25 && h.jumlah === 13, "312 data → 13 halaman, halaman 1 = 1–25");
h = ambilHalaman(data, 13, 25);
ok(h.isi.length === 12 && h.dari === 301 && h.sampai === 312, "halaman terakhir = 301–312");
const semua = [];
for (let i = 1; i <= 13; i++) semua.push(...ambilHalaman(data, i, 25).isi);
ok(semua.join() === data.join(), "semua data tampil tepat sekali, tanpa terlewat");
ok(ambilHalaman(data.slice(0, 50), 1, 25).jumlah === 2, "tepat 50 data → 2 halaman, bukan 3");
ok(ambilHalaman(data, 99, 25).halaman === 13 && ambilHalaman(data, 0, 25).halaman === 1, "nomor di luar batas dijepit");
h = ambilHalaman([], 1, 25);
ok(h.jumlah === 1 && h.dari === 0 && h.sampai === 0, "data kosong aman");

console.log("nomorHalaman:");
const s = (a, b) => nomorHalaman(a, b).map((x) => x ?? "\u2026").join(" ");
ok(s(1, 3) === "1 2 3", "sedikit halaman → semua nomor");
ok(s(1, 13) === "1 2 3 4 5 \u2026 13", "di awal: " + s(1, 13));
ok(s(7, 13) === "1 \u2026 6 7 8 \u2026 13", "di tengah: " + s(7, 13));
ok(s(13, 13) === "1 \u2026 9 10 11 12 13", "di akhir: " + s(13, 13));
let aman = true;
for (let n = 1; n <= 40; n++) for (let k = 1; k <= n; k++) {
  const x = nomorHalaman(k, n), angka = x.filter((v) => v !== null);
  if (!angka.includes(k) || !angka.includes(1) || !angka.includes(n) || x.length > 7 || new Set(angka).size !== angka.length) aman = false;
}
ok(aman, "halaman aktif, pertama, dan terakhir selalu ada (1–40 halaman)");

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
