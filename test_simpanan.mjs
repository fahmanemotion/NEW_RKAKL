import { buatSimpanan } from "./src/lib/struktur-simpanan.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  ✓ " + m)) : (fail++, console.log("  ✗ " + m)); };

// Database tiruan: satu versi per usulan, jawaban bisa ditahan untuk menguji balapan.
const db = { a: { v: "1", b: ["a1"] }, b: { v: "1", b: ["b1"] }, c: { v: "1", b: ["c1"] } };
let catatan = [], tahan = null, gagal = false;
const ambil = async (id, versi) => {
  const { v, b } = db[id]; // keadaan saat permintaan diterima
  catatan.push(`${id}:${versi}`);
  if (tahan) await tahan;
  if (gagal) throw new Error("putus");
  return { versi: v, baris: v === versi ? null : b };
};

console.log("simpanan struktur:");
let s = buatSimpanan(ambil, 2);
ok(s.tersimpan("a") === undefined, "belum ada sebelum dimuat");
const r1 = await s.muat("a");
ok(r1[0] === "a1" && s.tersimpan("a") === r1, "unduhan pertama tersimpan");
const r2 = await s.muat("a");
ok(r2 === r1 && catatan.at(-1) === "a:1", "versi sama → baris yang sama persis, tanpa unduh ulang");
db.a = { v: "2", b: ["a2"] };
ok((await s.muat("a"))[0] === "a2" && s.tersimpan("a")[0] === "a2", "data berubah → yang baru dipakai");

console.log("permintaan bersamaan:");
catatan = [];
const [x, y] = await Promise.all([s.muatBersama("b"), s.muatBersama("b")]);
ok(x === y && catatan.length === 1, "dua pembaca berbagi satu unduhan");
await s.muatBersama("b");
ok(catatan.length === 2, "setelah selesai, pembaca berikutnya bertanya lagi");

// Permintaan lama dijawab belakangan, setelah data diubah dan dibaca ulang.
let lepas; tahan = new Promise((r) => (lepas = r));
db.a = { v: "3", b: ["a3"] };
const lambat = s.muatBersama("a");
tahan = null;
db.a = { v: "4", b: ["a4"] };
const cepat = await s.muat("a");
lepas();
ok(cepat[0] === "a4" && (await lambat)[0] === "a4" && s.tersimpan("a")[0] === "a4", "jawaban lama yang datang terlambat tidak menimpa data baru");

console.log("batas & galat:");
await s.muat("c");
ok(s.tersimpan("b") === undefined && s.tersimpan("a") && s.tersimpan("c"), "yang paling lama tidak dipakai dibuang");
gagal = true;
let pesan = ""; await s.muatBersama("a").catch((e) => (pesan = e.message));
ok(pesan === "putus" && s.tersimpan("a")[0] === "a4", "galat diteruskan, simpanan tidak rusak");
gagal = false;
ok((await s.muatBersama("a"))[0] === "a4", "setelah galat bisa dicoba lagi");
// Tanpa fungsi versi (cara lama) versinya null: selalu unduh penuh.
s = buatSimpanan(async (id, v) => (catatan.push(String(v)), { versi: null, baris: [id] }));
catatan = []; await s.muat("a"); await s.muat("a");
ok(catatan.join() === "null,null", "database tanpa fungsi versi → selalu unduh penuh");

console.log(`\n${pass} lolos, ${fail} gagal`);
if (fail) process.exit(1);
