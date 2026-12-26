import { pilihTahun, punyaTahapSetelahnya } from "./src/lib/tahap-pagu.ts";

let pass = 0,
  fail = 0;
const ok = (c, m) => {
  c ? (pass++, console.log("  \u2713 " + m)) : (fail++, console.log("  \u2717 " + m));
};
const U = (tahun_anggaran, tahap_pagu, satker_id = "s1") => ({ satker_id, tahun_anggaran, tahap_pagu });

console.log("pilihTahun:");
ok(pilihTahun([2028, 2027], "2027") === 2027, "tahun dari URL dipakai");
ok(pilihTahun([2028, 2027], null) === 2028, "tanpa parameter → tahun terbaru");
ok(pilihTahun([2028, 2027], "2020") === 2028, "tahun tanpa usulan → tahun terbaru");
ok(pilihTahun([2028, 2027], "abc") === 2028, "parameter ngawur → tahun terbaru");
ok(pilihTahun([], "2027") === null, "belum ada usulan → null");

console.log("punyaTahapSetelahnya:");
const semua = [
  U(2028, "KEBUTUHAN"),
  U(2027, "ALOKASI"),
  U(2027, "KEBUTUHAN"),
  U(2028, "INDIKATIF", "s2"),
];
ok(!punyaTahapSetelahnya(semua[0], semua), "TA 2028 Kebutuhan tidak terkunci oleh tahun/satker lain");
ok(punyaTahapSetelahnya(semua[2], semua), "TA 2027 Kebutuhan terkunci oleh Alokasi 2027");
ok(!punyaTahapSetelahnya(semua[1], semua), "tahap Alokasi selalu terakhir");

console.log("\nHasil: " + pass + " lulus, " + fail + " gagal");
if (fail > 0) process.exit(1);
