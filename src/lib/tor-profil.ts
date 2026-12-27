// SIPPT — Profil Kampus untuk TOR: isian milik satker yang menggantikan penanda
// pada naskah bank ({KAMPUS}, {PROFIL_KAMPUS}, …). Naskah bank dipakai bersama
// semua kampus; yang membedakan hanya profil ini. Murni & dapat diuji di Node.

export interface ProfilKampus {
  nama: string;
  singkat: string;
  /** Jabatan pimpinan, mis. "Direktur". */
  pimpinan: string;
  kota: string;
  /** Unit penyelenggara diklat, ditulis di Bagian Pelaksana. */
  unit_diklat: string;
  /** Paragraf perkenalan lembaga (Gambaran Umum). */
  profil: string;
  /** Satu lokasi per baris. */
  lokasi: string;
  /** Peraturan tentang lembaga (Statuta, Organisasi, BLU, Tarif) — satu per baris. */
  dasar_hukum: string;
  /** Peraturan Standar Biaya Masukan yang berlaku; ganti tiap tahun. */
  peraturan_sbm: string;
}

const SBM = "Peraturan Menteri Keuangan Nomor 32 Tahun 2025 tentang Standar Biaya Masukan Tahun Anggaran 2026;";

/** Diambil dari TOR milik PIP Makassar sendiri di bank BPSDM. */
const PIP_MAKASSAR: ProfilKampus = {
  nama: "Politeknik Ilmu Pelayaran Makassar",
  singkat: "PIP Makassar",
  pimpinan: "Direktur",
  kota: "Makassar",
  unit_diklat: "Unit Pelatihan di bawah koordinasi Koordinator/ Ketua Tim Substansi Akademik",
  profil:
    "Politeknik Ilmu Pelayaran (PIP) Makassar merupakan perguruan tinggi vokasi kedinasan di bidang pelayaran yang berada di bawah Kementerian Perhubungan, dengan penyelenggaraan pendidikan, pelatihan, dan sertifikasi berbasis kompetensi sesuai standar nasional dan internasional. Status, tugas, dan fungsi PIP Makassar diatur melalui Peraturan Menteri Perhubungan Nomor PM 113 Tahun 2021 tentang Organisasi dan Tata Kerja Politeknik Ilmu Pelayaran Makassar.",
  lokasi:
    "Kampus I Politeknik Ilmu Pelayaran (PIP) Makassar, Jl. Tentara Pelajar No. 173 Makassar;\n" +
    "Kampus II Politeknik Ilmu Pelayaran (PIP) Makassar, Jl. Salodong No. 1 Kelurahan Untia Makassar.",
  dasar_hukum:
    "Keputusan Menteri Keuangan Nomor 509/KMK.05/2009 tentang Penetapan Politeknik Ilmu Pelayaran Makassar pada Departemen Perhubungan sebagai Instansi Pemerintah yang Menerapkan Pengelolaan Keuangan Badan Layanan Umum;\n" +
    "Peraturan Menteri Keuangan Nomor 44/PMK.05/2018 tentang Perubahan Atas Peraturan Menteri Keuangan Nomor 262/PMK.05/2015 tentang Tarif Layanan Badan Layanan Umum Politeknik Ilmu Pelayaran Makassar pada Kementerian Perhubungan;\n" +
    "Peraturan Menteri Perhubungan Nomor PM 87 Tahun 2015 tentang Statuta Politeknik Ilmu Pelayaran Makassar;\n" +
    "Peraturan Menteri Perhubungan Nomor PM 113 Tahun 2021 tentang Organisasi dan Tata Kerja Politeknik Ilmu Pelayaran Makassar;",
  peraturan_sbm: SBM,
};

/** Profil awal menurut nama satker; kampus lain mulai dari nama saja lalu dilengkapi. */
export function profilBawaan(namaSatker: string): ProfilKampus {
  if (/pelayaran\s+makassar/i.test(namaSatker)) return { ...PIP_MAKASSAR };
  const nama = namaSatker.trim();
  const m = /^politeknik\s+(ilmu\s+)?pelayaran\s+(.+)$/i.exec(nama);
  return {
    nama,
    singkat: m ? `${m[1] ? "PIP" : "Poltekpel"} ${m[2]}` : nama,
    pimpinan: "Direktur",
    kota: m?.[2] ?? "",
    unit_diklat: PIP_MAKASSAR.unit_diklat,
    profil: "",
    lokasi: nama ? `${nama}.` : "",
    dasar_hukum: "",
    peraturan_sbm: SBM,
  };
}

/** Gabung profil tersimpan (jsonb, bisa sebagian) dengan bawaannya. */
export function lengkapiProfil(tersimpan: unknown, namaSatker: string): ProfilKampus {
  const dasar = profilBawaan(namaSatker);
  const s = (tersimpan ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(dasar) as (keyof ProfilKampus)[]) if (typeof s[k] === "string") dasar[k] = s[k] as string;
  return dasar;
}

/** Penanda → isi. Penanda yang tidak disebut di sini dibiarkan apa adanya. */
export function nilaiProfil(p: ProfilKampus): Record<string, string> {
  return {
    KAMPUS: p.nama,
    KAMPUS_SINGKAT: p.singkat || p.nama,
    PIMPINAN: p.pimpinan,
    KOTA: p.kota,
    UNIT_DIKLAT: p.unit_diklat,
    PROFIL_KAMPUS: p.profil,
    LOKASI_KAMPUS: p.lokasi,
    DASAR_HUKUM_KAMPUS: p.dasar_hukum,
    PERATURAN_SBM: p.peraturan_sbm,
  };
}

const KOSONG = "……";

/**
 * Isi penanda pada teks narasi. Penanda yang berdiri sendiri dalam satu baris boleh
 * berisi beberapa baris (mis. daftar peraturan) dan hilang bila isinya kosong;
 * penanda di tengah kalimat yang kosong menjadi "……" agar terlihat belum lengkap.
 */
export function isiPenanda(teks: string, nilai: Record<string, string>): string {
  return teks
    .split("\n")
    .flatMap((baris) => {
      const m = /^(-\s+)?\{([A-Z_]+)\}[.;]?$/.exec(baris.trim());
      if (m && m[2] in nilai)
        return nilai[m[2]].split("\n").map((s) => s.trim()).filter(Boolean).map((s) => (m[1] ?? "") + s);
      return [baris.replace(/\{([A-Z_]+)\}/g, (semua, k: string) => (k in nilai ? nilai[k].trim() || KOSONG : semua))];
    })
    .join("\n");
}

export function isiPenandaNarasi(narasi: Record<string, string>, nilai: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(narasi).map(([k, t]) => [k, isiPenanda(t, nilai)]));
}

/** Kebalikan isiPenanda: saat narasi usulan dinaikkan ke pustaka bersama, isian milik
 *  kampus dikembalikan menjadi penanda agar tetap bisa dipakai kampus lain. */
export function kembalikanPenanda(teks: string, p: ProfilKampus): string {
  let t = teks;
  for (const [penanda, isi] of [
    ["DASAR_HUKUM_KAMPUS", p.dasar_hukum], ["LOKASI_KAMPUS", p.lokasi], ["PROFIL_KAMPUS", p.profil], ["PERATURAN_SBM", p.peraturan_sbm],
  ] as const) {
    const baris = isi.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!baris.length) continue;
    for (const awalan of ["- ", ""]) {
      const blok = baris.map((s) => awalan + s).join("\n");
      if (`\n${t}\n`.includes(`\n${blok}\n`)) { t = `\n${t}\n`.replace(`\n${blok}\n`, () => `\n${awalan}{${penanda}}\n`).slice(1, -1); break; }
    }
  }
  for (const [penanda, isi] of [["UNIT_DIKLAT", p.unit_diklat], ["KAMPUS", p.nama], ["KAMPUS_SINGKAT", p.singkat]] as const)
    if (isi.trim().length >= 6) t = t.split(isi).join(`{${penanda}}`);
  return t.split(`${p.pimpinan} {KAMPUS`).join("{PIMPINAN} {KAMPUS");
}
