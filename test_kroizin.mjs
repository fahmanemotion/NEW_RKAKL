import { kelompokPeminta, olahStatus } from "./src/lib/kro-izin.ts";

let pass = 0,
  fail = 0;
const ok = (c, m) => {
  c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m));
};
const K = (kro_id, user_id) => ({ kro_id, user_id, nama: user_id.toUpperCase() });
const S = (klaim, ditolak = []) => ({ klaim, masuk: [], ditolak });

console.log("olahStatus:");
let h = olahStatus(["k1", "k2"], [], S([K("k1", "saya"), K("k2", "budi")]), "saya");
ok(h.hilang.length === 1 && h.hilang[0].nama === "BUDI", "KRO yang dialihkan harus ditutup");
h = olahStatus(["k1"], [], S([]), "saya");
ok(h.hilang.length === 0, "KRO tanpa klaim (terhapus) bukan 'hilang'");
h = olahStatus([], ["k1", "k2"], S([K("k1", "saya"), K("k2", "budi")]), "saya");
ok(h.didapat.join() === "k1" && h.menunggu.join() === "k2", "yang bebas didapat, yang dipakai menunggu izin");
h = olahStatus([], ["k2"], S([K("k2", "budi")], [{ kro_id: "k2", oleh: "Budi" }]), "saya");
ok(h.menunggu.length === 0 && h.ditolak[0].oleh === "Budi", "ditolak \u2260 menunggu");
h = olahStatus([], ["k2"], S([K("k2", "saya")], [{ kro_id: "k2", oleh: "Budi" }]), "saya");
ok(h.didapat.length === 1 && h.ditolak.length === 0, "sudah di tangan saya mengalahkan penolakan lama");

console.log("kelompokPeminta:");
const g = kelompokPeminta([
  { kro_id: "k1", peminta_id: "b", peminta_nama: "Budi" },
  { kro_id: "k2", peminta_id: "c", peminta_nama: "Citra" },
  { kro_id: "k3", peminta_id: "b", peminta_nama: "Budi" },
]);
ok(g.length === 2 && g[0].kros.join() === "k1,k3", "satu kartu per peminta");

console.log("\nHasil: " + pass + " lulus, " + fail + " gagal");
if (fail > 0) process.exit(1);
