import { susunSalinan, urutkanSumber, volumeKosong } from "./src/lib/salin-volume.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m)); };

// Pohon ringkas: KEGIATAN 3996 → KRO → RO → Komponen. `p` = awalan id.
const pohon = (p, komp, satuanInduk = null) => {
  const r = [{ id: p + "g", parent_id: null, level: "KEGIATAN", kode: "3996", uraian: "Keg", volume: null, satuan: null }];
  const induk = new Set();
  for (const [kro, ro, kode, uraian, volume, satuan] of komp) {
    if (!induk.has(kro)) { induk.add(kro); r.push({ id: p + kro, parent_id: p + "g", level: "KRO", kode: "3996." + kro, uraian: kro, volume: null, satuan: satuanInduk }); }
    if (!induk.has(kro + ro)) { induk.add(kro + ro); r.push({ id: p + kro + ro, parent_id: p + kro, level: "RO", kode: ro, uraian: ro, volume: null, satuan: satuanInduk }); }
    r.push({ id: p + kro + ro + kode, parent_id: p + kro + ro, level: "KOMPONEN", kode, uraian, volume, satuan });
  }
  return r;
};
const sumber = pohon("s", [
  ["AFA", "002", "051", "Workshop Silabus", 6, "NSPK"],
  ["AFA", "002", "052", "Review Modul", 3, "NSPK"],
  ["DCB", "011", "051", "Basic Safety Training (BST)", 980, "Orang"],
  ["DCB", "011", "052", "Diklat Lama", 40, "Orang"],
  ["DCB", "011", "053", "Diklat Paket", 5, "Paket"],
  ["DCB", "011", "601", "Dukungan", 0, null],
], "Orang");
const tujuan = pohon("t", [
  ["AFA", "002", "051", "Workshop  silabus", null, null],
  ["AFA", "002", "052", "Review Modul", 9, "NSPK"],
  ["DCB", "011", "051", "Basic Safety Training", 0, ""],
  ["DCB", "011", "052", "Diklat Baru", 0, null],
  ["DCB", "011", "053", "Diklat Paket", 0, "Orang"],
  ["DCB", "011", "601", "Dukungan", 0, null],
  ["DCB", "011", "999", "Belum pernah ada", 0, null],
]);
const semua = susunSalinan(tujuan, sumber, new Set(["tAFA", "tDCB"]));
const k = (id) => semua.komponen.find((x) => x.id === id);

console.log("susunan salinan:");
ok(semua.komponen.length === 4 && k("tAFA002051").volume === 6 && k("tAFA002051").satuan === "NSPK", "komponen kosong diisi volume & satuannya");
ok(!k("tAFA002052"), "volume yang sudah terisi tidak disentuh");
ok(k("tDCB011051").kode === "3996.DCB.011.051" && k("tDCB011051").catatan === null, "dicocokkan lewat kode lengkap, singkatan dalam kurung diabaikan");
ok(/berbeda: Diklat Lama/.test(k("tDCB011052").catatan), "nama berbeda diberi catatan");
ok(/dari Orang menjadi Paket/.test(k("tDCB011053").catatan), "satuan berbeda diberi catatan");
ok(semua.tanpaSumber.map((x) => x.id).join() === "tDCB011601,tDCB011999", "yang kosong di sumber dilaporkan");
ok(semua.satuanInduk.length === 4, "satuan KRO & RO yang kosong ikut diisi");
const satu = susunSalinan(tujuan, sumber, new Set(["tAFA"]));
ok(satu.komponen.length === 1 && satu.satuanInduk.length === 2 && satu.tanpaSumber.length === 0, "KRO yang tidak saya buka tidak ikut");
ok(volumeKosong({ level: "KOMPONEN", volume: null }) && !volumeKosong({ level: "KOMPONEN", volume: "2.00" }) && !volumeKosong({ level: "RO", volume: 0 }), "hanya komponen tanpa volume yang dihitung kosong");

console.log("urutan sumber:");
const u = (tahun, tahap, terisi) => ({ id: tahap + tahun, tahun, tahap, terisi });
const urut = (t, s) => urutkanSumber(t, s).map((x) => x.id).join();
ok(urut(u(2028, "KEBUTUHAN", 0), [u(2027, "ANGGARAN", 73), u(2027, "ALOKASI", 73)]) === "ALOKASI2027,ANGGARAN2027", "jumlah sama → tahap terdekat lebih dulu");
ok(urut(u(2027, "INDIKATIF", 0), [u(2027, "ALOKASI", 70), u(2027, "ANGGARAN", 73)]) === "ANGGARAN2027,ALOKASI2027", "yang mengisi paling banyak lebih dulu");

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
