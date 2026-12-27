import { daftarPerubahan, hitungan, jamWita, judulTanggal, kalimat, kodeLetak, namaBagian, ringkasan, tglWita, uraianLetak } from "./src/lib/aktivitas.ts";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log("  ✓ " + m)) : (fail++, console.log("  ✗ " + m)); };
const jalur = [
  { level: "PROGRAM", kode: "022.12.DL", uraian: "Program" }, { level: "KEGIATAN", kode: "3996", uraian: "Kegiatan" },
  { level: "KRO", kode: "3996.DDA", uraian: "Vokasi" }, { level: "RO", kode: "3996.DDA.002", uraian: "Lulusan" },
  { level: "KOMPONEN", kode: "053", uraian: "Pelaksanaan" }, { level: "SUB_KOMPONEN", kode: "A", uraian: "Tanpa Sub" },
  { level: "AKUN", kode: "521211", uraian: "Belanja Bahan" }, { level: "DETAIL", kode: null, uraian: "Topi" },
];
const det = (baru, lama = null) => ({ level: "DETAIL", lama, baru });
const buat = (x) => ({ id: 1, waktu: "2026-12-27T01:05:00Z", jenis: "Ubah", banyak: 1, akar: 1, nilai: null, nama: "Budi", peran: "Operator", tahun: 2028, tahap: "KEBUTUHAN", isi: [], jalur, ...x });
const lama = { uraian: "Topi", volume: 10, satuan: "Orang", harga: 5000, jumlah: 50000, sumber_dana: "RM", volume_rincian: [{ qty: 10, sat: "Orang" }] };

console.log("perubahan:");
let a = buat({ isi: [det({ ...lama, volume: 12, jumlah: 60000, volume_rincian: [{ qty: 4, sat: "Orang" }, { qty: 3, sat: "Hari" }], sumber_dana: "BLU" }, lama)] });
let p = daftarPerubahan(a);
ok(p.map((x) => `${x.kolom}: ${x.dari} → ${x.ke}`).join("; ") === "Rincian volume: 10 Orang → 4 Orang x 3 Hari; Volume: 10 → 12; Jumlah: Rp 50.000 → Rp 60.000; Sumber dana: RM → BLU", "hanya kolom yang berubah, dalam bahasa pengguna");
ok(p[0].bagian === "Detail Belanja · Topi", "nama bagian detail memakai uraiannya");
ok(kalimat(a) === "mengubah Detail Belanja", "kalimat ubah satu detail");
p = daftarPerubahan(buat({ isi: [det({ uraian: "Topi", volume: 0 }, { uraian: "Topi", volume: 0, satuan: "Orang" })] }));
ok(p.length === 1 && p[0].dari === "Orang" && p[0].ke === "", "nilai yang dikosongkan terlihat sebagai kosong");
ok(daftarPerubahan(buat({ isi: [det({ kode: "" }, {})] })).length === 0, "kosong → kosong bukan perubahan");
p = daftarPerubahan(buat({ jenis: "Status", isi: [{ level: null, lama: { status: "Draft" }, baru: { status: "Final" } }], jalur: [] }));
ok(p.length === 1 && p[0].dari === "Draft" && p[0].ke === "Final" && p[0].bagian === "Usulan", "perubahan status usulan");

console.log("kalimat:");
const kro = { level: "KRO", lama: { kode: "3996.DDA", uraian: "Vokasi" }, baru: null };
ok(kalimat(buat({ jenis: "Hapus", banyak: 46, isi: [kro] })) === "menghapus KRO beserta 45 baris di bawahnya", "hapus KRO beserta isinya");
ok(kalimat(buat({ jenis: "Tambah", banyak: 5, akar: 5, isi: Array(5).fill({ level: "KOMPONEN", lama: null, baru: {} }) })) === "menambah 5 Komponen", "tambah beberapa yang sejenis");
ok(kalimat(buat({ jenis: "Tambah", banyak: 3, akar: 2, isi: [kro, det({})] })) === "menambah 2 bagian beserta 1 baris di bawahnya", "tambah campuran");
ok(kalimat(buat({ jenis: "Hapus", banyak: 612, akar: 2, isi: [{ level: null, lama: {}, baru: null }] })) === "menghapus usulan beserta 611 baris isinya", "hapus usulan");
ok(kalimat(buat({ jenis: "Tambah", isi: [{ level: null, lama: null, baru: {} }] })) === "membuat usulan", "buat usulan");
ok(kalimat(buat({ jenis: "Hapus" })) === "menghapus rincian", "tanpa isi tetap terbaca");

console.log("letak & rincian:");
ok(kodeLetak(buat({})) === "3996.DDA.002.053.A.521211" && uraianLetak(buat({})) === "Topi", "kode lengkap sampai akun, uraian detailnya");
ok(kodeLetak(buat({ jalur: jalur.slice(0, 3) })) === "3996.DDA", "KRO: kode induk tidak dobel");
ok(kodeLetak(buat({ akar: 2 })) === "3996.DDA.002.053.A.521211" && uraianLetak(buat({ akar: 2 })) === "Belanja Bahan", "beberapa detail sekaligus → akunnya");
ok(kodeLetak(buat({ jalur: jalur.slice(4) })) === "053.A.521211" && kodeLetak(buat({ jalur: [] })) === "", "induk yang tak ditemukan tidak merusak");
ok(namaBagian(kro) === "KRO 3996.DDA", "nama bagian berkode");
ok(hitungan(det(lama)) === "10 Orang × Rp 5.000 = Rp 50.000", "hitungan detail");
ok(ringkasan(buat({ jenis: "Tambah", isi: [det(lama)], nilai: 50000 })) === "10 Orang × Rp 5.000 = Rp 50.000", "ringkasan satu detail");
ok(ringkasan(buat({ jenis: "Hapus", banyak: 46, nilai: 72000, isi: [kro] })) === "Nilai Rp 72.000", "ringkasan hapus banyak → nilainya");
ok(ringkasan(buat({ jenis: "Salin", nilai: 1000, isi: [{ level: null, lama: null, baru: { salin: 1234 } }] })) === "1.234 baris · Rp 1.000", "ringkasan salin usulan");

console.log("waktu WITA:");
ok(jamWita("2026-12-27T01:05:00Z") === "09:05" && tglWita("2026-12-26T16:30:00Z") === "2026-12-27", "jam & tanggal WITA, bukan zona komputer");
const kini = new Date("2026-12-26T16:30:00Z");
ok(judulTanggal("2026-12-27", kini) === "Hari ini · Minggu, 27 Desember 2026", "judul hari ini");
ok(judulTanggal("2026-12-26", kini).startsWith("Kemarin · Sabtu") && judulTanggal("2026-08-07", kini) === "Jumat, 7 Agustus 2026", "judul kemarin & tanggal lama");

console.log(`\n${pass} lulus, ${fail} gagal`);
if (fail) process.exit(1);
