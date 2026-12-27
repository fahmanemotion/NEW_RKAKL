// SIPPT — pengurai & pembersih BANK TOR (naskah seragam BPSDM Perhubungan).
//
// Bank TOR adalah kumpulan TOR/KAK dari berbagai kampus yang diseragamkan Eselon I
// untuk dipakai SEMUA kampus. Karena itu hasil impor dibuat NETRAL: nama kampus,
// pimpinan, lokasi, profil, dasar hukum lembaga, tahun, dan volume diganti penanda
// ({KAMPUS}, {TAHUN}, …) yang baru diisi saat dokumen dibuat — dari Profil Kampus
// milik satker dan dari kertas kerja.
//
// Modul MURNI (tanpa DOM/zip/DB): masukan berupa isi word/document.xml, sehingga
// dapat diuji di Node. Pembacaan berkas ada di tor-bank-berkas.ts.

import { PEMBEDA } from "./tor-cocok.ts";

/* ── Tipe ──────────────────────────────────────────────────────────────────── */

export const BAGIAN_TOR = [
  "DASAR_HUKUM", "GAMBARAN_UMUM", "MAKSUD_TUJUAN", "OUTPUT_OUTCOME", "LINGKUP",
  "PENERIMA_MANFAAT", "METODE", "TAHAPAN", "PELAKSANA",
] as const;
export type BagianTor = (typeof BAGIAN_TOR)[number];

export const NAMA_BAGIAN: Record<BagianTor, string> = {
  DASAR_HUKUM: "Dasar Hukum",
  GAMBARAN_UMUM: "Gambaran Umum",
  MAKSUD_TUJUAN: "Maksud dan Tujuan",
  OUTPUT_OUTCOME: "Output dan Outcome",
  LINGKUP: "Lingkup, Jenis, dan Lokasi",
  PENERIMA_MANFAAT: "Penerima Manfaat",
  METODE: "Metode Pelaksanaan",
  TAHAPAN: "Tahapan dan Waktu",
  PELAKSANA: "Pelaksana dan Penanggung Jawab",
};

/** periksa = harus dibaca orang sebelum dipakai; info = sekadar pemberitahuan. */
export interface CatatanTor {
  tingkat: "periksa" | "info";
  bagian?: BagianTor;
  pesan: string;
  kutipan?: string;
}

export interface TahapanBank {
  nama: string;
  bulan_mulai: number;
  bulan_selesai: number;
}

/** Isian tabel identitas hal. 2 (sasaran & indikator menurut Renstra/RSPP). */
export interface IdentitasTor {
  unit_eselon: string;
  sasaran_program: string;
  indikator_kinerja_program: string;
  sasaran_kegiatan: string;
  indikator_kinerja_kegiatan: string;
  indikator_kro: string;
  indikator_ro: string;
}

export interface HasilBankTor {
  kode: string; // "3996.DCB.011.051"
  nama: string; // "Basic Safety Training (BST)"
  revisi: boolean;
  asal: string; // nama UPT di sampul berkas
  narasi: Partial<Record<BagianTor, string>>;
  tahapan: TahapanBank[];
  sumberDana: "RM" | "BLU" | "RM_BLU";
  identitas: IdentitasTor;
  catatan: CatatanTor[];
}

/* ── Nama berkas → kode & nama komponen ────────────────────────────────────── */

export function uraiNamaBerkas(path: string): { kode: string; nama: string; revisi: boolean } | null {
  const berkas = (path.split(/[\\/]/).pop() ?? "").replace(/(\.docx?)+$/i, "");
  const m = /^(?:TOR[_ ])?(\d{4})[_. ]([A-Z]{3})[_. ](\d{3})[_. ](\d{3})[_. ]+(.+)$/i.exec(berkas);
  if (!m) return null;
  let nama = m[5].replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const revisi = /\s(?:rev(?:isi)?\d*|baru)$/i.test(nama);
  nama = nama.replace(/\s(?:rev(?:isi)?\d*|baru)$/i, "").trim();
  return { kode: `${m[1]}.${m[2].toUpperCase()}.${m[3]}.${m[4]}`, nama, revisi };
}

const kata = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean));

function hurufJudul(s: string): string {
  return s
    .toLowerCase()
    .replace(/[a-z]+/g, (w) => (/^(?:dan|yang|di|untuk|and|of|for|the|in)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .replace(/\b(?:i{1,3}|iv|vi?)\b/gi, (w) => w.toUpperCase())
    .replace(/\(([^)]*)\)/g, (m) => m.toUpperCase());
}

/** Nama di sampul dipakai bila nama berkas keliru pada kata pembeda
 *  (mis. berkas "Jurnal Nasional" padahal sampulnya JURNAL INTERNASIONAL). */
export function pilihNama(berkas: string, sampul: string): string {
  if (!sampul) return berkas;
  const a = kata(berkas), b = kata(sampul);
  const sama = [...a].filter((w) => b.has(w)).length;
  const beda = [...b].some((w) => PEMBEDA.has(w) && !a.has(w));
  return beda && sama >= Math.min(a.size, b.size) / 2 ? hurufJudul(sampul) : berkas;
}

/* ── document.xml → blok (paragraf & tabel) ────────────────────────────────── */

interface Sel { teks: string; arsir: boolean; lebar: number }
type Blok =
  | { jenis: "p"; teks: string; butir: boolean }
  | { jenis: "t"; baris: Sel[][] };

function lepasEntitas(s: string): string {
  return s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

/** Potong elemen `tag` beserta isinya, termasuk yang bersarang. */
function buangElemen(xml: string, tag: string): { xml: string; jumlah: number } {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?(/?)>|</${tag}>`, "g");
  let hasil = "", dalam = 0, akhir = 0, jumlah = 0;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const tutup = m[0].startsWith("</");
    if (!tutup && m[1] === "/") {
      if (dalam === 0) { hasil += xml.slice(akhir, m.index); akhir = re.lastIndex; }
      continue;
    }
    if (!tutup) {
      if (dalam === 0) { hasil += xml.slice(akhir, m.index); jumlah++; }
      dalam++;
    } else if (dalam > 0 && --dalam === 0) akhir = re.lastIndex;
  }
  return { xml: hasil + (dalam === 0 ? xml.slice(akhir) : ""), jumlah };
}

function teksParagraf(p: string): string {
  let s = "";
  for (const m of p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr)(?:\s[^>]*)?\/>|<w:noBreakHyphen\/>/g))
    s += m[1] !== undefined ? m[1] : m[0].includes("Hyphen") ? "-" : " ";
  return lepasEntitas(s).replace(/[\s\u00a0]+/g, " ").trim();
}

const RE_P = /<w:p(?:\s[^>]*)?>(?:(?!<\/w:p>)[\s\S])*<\/w:p>/g;

function uraiTabel(t: string): Sel[][] {
  const baris: Sel[][] = [];
  for (const tr of t.match(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g) ?? []) {
    baris.push(
      (tr.match(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g) ?? []).map((tc) => {
        const pr = /<w:tcPr>[\s\S]*?<\/w:tcPr>/.exec(tc)?.[0] ?? "";
        const fill = /<w:shd\s[^>]*w:fill="([^"]+)"/.exec(pr)?.[1] ?? "auto";
        const tema = /<w:shd\s[^>]*w:themeFill="(?!background1")/.test(pr);
        return {
          teks: (tc.match(RE_P) ?? []).map(teksParagraf).filter(Boolean).join(" "),
          arsir: tema || !/^(auto|FFFFFF)$/i.test(fill),
          lebar: Number(/<w:gridSpan w:val="(\d+)"/.exec(pr)?.[1] ?? 1),
        };
      }),
    );
  }
  return baris;
}

function uraiBlok(xml: string): { blok: Blok[]; bagan: boolean } {
  let x = xml;
  // Kotak teks (bagan alur) ditulis dua kali oleh Word dan tak punya urutan baca →
  // dikeluarkan agar serpihannya tidak bercampur dengan narasi.
  // Beberapa kotak di sampul itu biasa; bagan alur selalu terdiri dari banyak kotak.
  const bagan = (x.match(/<w:txbxContent[\s>]/g) ?? []).length >= 12;
  for (const tag of ["mc:AlternateContent", "w:pict", "w:drawing", "w:object", "w:txbxContent", "w:del", "w:moveFrom"])
    x = buangElemen(x, tag).xml;
  const blok: Blok[] = [];
  const paragraf = (s: string) => {
    for (const p of s.match(RE_P) ?? []) {
      const teks = teksParagraf(p);
      if (!teks) continue;
      const num = /<w:numId w:val="(\d+)"/.exec(p)?.[1];
      blok.push({ jenis: "p", teks, butir: !!num && num !== "0" });
    }
  };
  const re = /<w:tbl>|<\/w:tbl>/g;
  let dalam = 0, akhir = 0, awal = 0;
  for (let m = re.exec(x); m; m = re.exec(x)) {
    if (m[0] === "<w:tbl>") {
      if (dalam++ === 0) { paragraf(x.slice(akhir, m.index)); awal = m.index; }
    } else if (dalam > 0 && --dalam === 0) {
      blok.push({ jenis: "t", baris: uraiTabel(x.slice(awal, re.lastIndex)) });
      akhir = re.lastIndex;
    }
  }
  paragraf(x.slice(akhir));
  return { blok, bagan };
}

/* ── Teks petunjuk pengisian "[diisikan dengan …]" ─────────────────────────── */

const KATA_PETUNJUK =
  "di(?:isikan|berikan|sampaikan|jelaskan|uraikan|sesuaikan|pastikan)|menjelaskan|menggambarkan|merupakan penegasan|menguraikan|nomenklatur|kode|nama|tuliskan|sebutkan|jelaskan|contoh";
const RE_PETUNJUK = new RegExp(`\\[\\s*(?:${KATA_PETUNJUK})[^\\]]*\\]`, "gi");
const RE_PETUNJUK_BUKA = new RegExp(`\\[\\s*(?:${KATA_PETUNJUK})[^\\]]*$`, "i");
const RE_PETUNJUK_TANPA_BUKA = new RegExp(`^(?:${KATA_PETUNJUK})[^\\[\\]]*\\]\\s*`, "i");

function buangPetunjuk(blok: Blok[]): Blok[] {
  const out: Blok[] = [];
  let terbuka = 0; // sisa paragraf yang boleh dilewati saat "[" belum bertemu "]"
  for (const b of blok) {
    if (b.jenis === "t") { terbuka = 0; out.push(b); continue; }
    let t = b.teks;
    if (terbuka > 0) {
      const i = t.indexOf("]");
      if (i < 0) { terbuka--; if (!judulBagian(t)) continue; terbuka = 0; }
      else { t = t.slice(i + 1); terbuka = 0; }
    }
    t = t.replace(RE_PETUNJUK, " ").replace(RE_PETUNJUK_TANPA_BUKA, "");
    if (RE_PETUNJUK_BUKA.test(t)) { t = t.replace(RE_PETUNJUK_BUKA, " "); terbuka = 2; }
    t = t.replace(/\s+/g, " ").trim();
    if (t) out.push({ ...b, teks: t });
  }
  return out;
}

/* ── Pemecahan menurut judul bagian ────────────────────────────────────────── */

type Judul = BagianTor | "WAKTU" | "BIAYA" | "LAIN";
const POLA_JUDUL: [Judul, RegExp][] = [
  ["DASAR_HUKUM", /^dasar hukum$/],
  ["GAMBARAN_UMUM", /^gambaran umum/],
  ["MAKSUD_TUJUAN", /^maksud ?(?:dan|\/|&|,) ?tujuan/],
  ["OUTPUT_OUTCOME", /^(?:output|keluaran).{0,12}(?:outcome|hasil)/],
  ["LINGKUP", /^(?:ruang )?lingkup kegiatan ?(?:,|dan|\/).{4,}|^(?:ruang )?lingkup.{0,40}lokasi/],
  ["PENERIMA_MANFAAT", /^penerima manfaat/],
  ["LAIN", /^strategi pencapaian keluaran/],
  ["METODE", /^metode pelaksanaan/],
  ["TAHAPAN", /^tahap(?:an)?.{0,24}waktu pelaksanaan|^tahapan(?: pelaksanaan| kegiatan)?$|^tahap pelaksanaan$/],
  ["PELAKSANA", /^pelaksana.{0,14}(?:dan|&|\/) ?penanggung ?jawab/],
  ["WAKTU", /^(?:kurun )?waktu pencapaian|^kurun waktu/],
  ["BIAYA", /^biaya yang (?:di)?(?:perlu|butuh)kan|^biaya$/],
];
const URUTAN: Judul[] = POLA_JUDUL.map(([j]) => j);

function judulBagian(teks: string): Judul | null {
  if (teks.length > 90) return null;
  const t = teks
    .toLowerCase()
    .replace(/^\(?(?:(?:[a-z]|\d{1,2}|[ivx]+)[.)]+|\d{1,2}(?=\s))\s*/, "")
    .replace(/[\s:.]+$/, "")
    .trim();
  return POLA_JUDUL.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** Sub-judul baku di dalam bagian → ditulis "## …" agar tercetak tebal. */
const SUB_JUDUL =
  /^(maksud(?: kegiatan)?|tujuan(?: kegiatan)?|output|outcome|(?:ruang )?lingkup kegiatan|jenis kegiatan|lokasi(?: kegiatan)?|(?:tahap )?persiapan|(?:tahap )?pelaksanaan|(?:tahap )?evaluasi(?: dan pelaporan)?|(?:tahap )?pelaporan|(?:tahap )?monitoring dan evaluasi|pelaksana(?: kegiatan)?|penanggung ?jawab(?: kegiatan)?)$/i;

/** Sebagian naskah tak menulis judul bagiannya; sub-judul pertama menjadi pembukanya. */
const PEMBUKA: { dari: Judul[]; ke: BagianTor; re: RegExp }[] = [
  { dari: ["MAKSUD_TUJUAN"], ke: "OUTPUT_OUTCOME", re: /^output$/i },
  { dari: ["OUTPUT_OUTCOME"], ke: "LINGKUP", re: /^(?:ruang )?lingkup kegiatan$/i },
  { dari: ["METODE"], ke: "TAHAPAN", re: /^(?:tahap )?persiapan$/i },
  { dari: ["METODE", "TAHAPAN"], ke: "PELAKSANA", re: /^(?:pelaksana(?: kegiatan)?|penanggung ?jawab(?: kegiatan)?)$/i },
];

interface Baris { teks: string; butir: boolean; sub: boolean }

function pecahBagian(blok: Blok[]) {
  const isi = new Map<Judul, Baris[]>();
  const tabelWaktu: Sel[][][] = [];
  let kini: Judul | null = null;
  for (const b of blok) {
    if (b.jenis === "t") {
      if (kini === "WAKTU" || kini === "TAHAPAN" || kini === "PELAKSANA") tabelWaktu.push(b.baris);
      else if (kini && kini !== "BIAYA")
        for (const r of b.baris) {
          const t = r.map((c) => c.teks).filter(Boolean).join(" — ");
          if (t) isi.get(kini)?.push({ teks: t, butir: true, sub: false });
        }
      else if (kini === "BIAYA")
        for (const r of b.baris) isi.get("BIAYA")?.push({ teks: r.map((c) => c.teks).join(" "), butir: false, sub: false });
      continue;
    }
    const j = judulBagian(b.teks);
    // Judul hanya boleh maju; judul yang sama/lebih awal adalah kalimat isi biasa.
    if (j && !isi.has(j) && (!kini || URUTAN.indexOf(j) > URUTAN.indexOf(kini))) {
      kini = j;
      isi.set(j, []);
      continue;
    }
    if (!kini) continue;
    const polos = b.teks.replace(/^\(?(?:[a-z]|\d{1,2})[.)]\s+/i, "").replace(/[\s:.]+$/, "");
    const sub = SUB_JUDUL.test(polos);
    const buka = sub ? PEMBUKA.find((p) => p.dari.includes(kini!) && !isi.has(p.ke) && p.re.test(polos)) : undefined;
    if (buka) isi.set((kini = buka.ke), []);
    isi.get(kini)!.push(sub ? { teks: polos, butir: false, sub: true } : { teks: b.teks, butir: b.butir, sub: false });
  }
  return { isi, tabelWaktu };
}

/* ── Nama kampus → penanda ─────────────────────────────────────────────────── */

const KOTA =
  "Makassar|Malahayati(?:\\s+Aceh)?|Surabaya|Banten|Semarang|Sulawesi\\s+Utara|Sorong|Barombong|Sumatera\\s+Barat";
const POLA_PANJANG = [
  `Balai\\s+Besar\\s+Pendidikan,?\\s*Penyegaran,?\\s+dan\\s+(?:Peningkatan|Pelatihan)\\s+Ilmu\\s+Pelayaran(?:\\s*\\(\\s*BP3IP\\s*\\))?(?:\\s+Jakarta)?`,
  `Balai\\s+Pendidikan\\s+dan\\s+Pelatihan\\s+Transportasi\\s+Laut(?:\\s*\\(\\s*BP2TL\\s*\\))?(?:\\s+Jakarta)?`,
  `Balai\\s+(?:Besar\\s+)?Pendidikan\\s+dan\\s+(?:Pelatihan|Pengembangan)\\s+Ilmu\\s+Pelayaran(?:\\s*\\(\\s*BP2IP(?:\\s+\\w+)?\\s*\\))?(?:\\s+(?:${KOTA}|Tangerang))?`,
  `Sekolah\\s+Tinggi\\s+Ilmu\\s+Pelayaran(?:\\s*\\(\\s*STIP\\s*\\))?(?:\\s+Jakarta)?`,
  `Pol\\w*ni?k\\w?\\s+(?:Ilmu\\s+)?Pelayaran\\s*(?:\\(\\s*(?:POLTEKPEL|PIP)\\s*\\))?\\s*(?:${KOTA})(?:\\s*\\(\\s*(?:POLTEKPEL|PIP)[^)]*\\))?`,
];
const POLA_PUSAT =
  `Pusat\\s+Pengembangan\\s+(?:SDM|Sumber\\s+Daya\\s+Manusia(?:\\s*\\(SDM\\))?)\\s+Perhubungan\\s+Laut(?:\\s*\\(\\s*PPSDMPL\\s*\\))?`;
const POLA_SINGKAT = [`(?:Pol?tekpel|PIP)\\s+(?:${KOTA})`, `Pol?tekpel`, `BP3IP(?:\\s+Jakarta)?`, `BP2TL(?:\\s+Jakarta)?`, `BP2IP(?:\\s+(?:${KOTA}|Tangerang))?`, `STIP(?:\\s+Jakarta)?`];

/** Ganti semua sebutan kampus menjadi {KAMPUS}/{KAMPUS_SINGKAT}. `pusat` = berkas milik Pusbang. */
export function netralkanKampus(teks: string, pusat = false): string {
  let t = teks;
  for (const p of pusat ? [...POLA_PANJANG, POLA_PUSAT] : POLA_PANJANG) t = t.replace(new RegExp(p, "gi"), "{KAMPUS}");
  for (const p of pusat ? [...POLA_SINGKAT, "PPSDMPL"] : POLA_SINGKAT)
    t = t.replace(new RegExp(`(?<![\\w.])${p}(?![\\w])`, "gi"), "{KAMPUS_SINGKAT}");
  return t
    .replace(/\{KAMPUS\}\s*\(\s*\{KAMPUS_SINGKAT\}\s*\)/g, "{KAMPUS}")
    .replace(/\{KAMPUS\}\s*(?:atau|\/)\s*\{KAMPUS_SINGKAT\}/g, "{KAMPUS}")
    .replace(/(?:Direktur|Kepala|Ketua)\s*(\{KAMPUS(?:_SINGKAT)?\})/g, "{PIMPINAN} $1")
    .replace(/(?<=[a-z,])(\{KAMPUS)/g, " $1")
    .replace(/(\{KAMPUS(?:_SINGKAT)?\})(?=[A-Za-z(])/g, "$1 ");
}

/* ── Pembersihan per bagian ────────────────────────────────────────────────── */

const RE_SBM = /peraturan (?:menteri|kementerian) keuangan.{0,70}(?:standar|satuan) biaya masukan/i;
const RE_PERATURAN = /^(?:undang|peraturan|keputusan|instruksi|surat|konvensi|ketentuan pasal|international|standards? of|imo|stcw|pp|pm|permen)\b/i;
const K = "\\{KAMPUS(?:_SINGKAT)?\\}";
/** Paragraf yang isinya memperkenalkan lembaga (bukan kegiatannya). */
const RE_PROFIL = [
  new RegExp(`^${K}[^.]{0,60}\\s(?:merupakan|adalah|berdiri|berlokasi|terletak|mempunyai\\s+tugas|memiliki\\s+tugas|sebelumnya|didirikan)\\b`, "i"),
  new RegExp(`^(?:Berdasarkan|Sesuai|Sebagaimana|Dalam\\s+Peraturan)\\b.{0,170}(?:Organisasi\\s+dan\\s+Tata\\s+Kerja|Statuta|Pembukaan\\s+Program).*${K}.*\\b(?:tugas|fungsi)\\b`, "i"),
  new RegExp(`^Dalam\\s+menjalankan\\s+tugas\\s+tersebut,\\s+${K}`, "i"),
  new RegExp(`^Kampus\\s+${K}`, "i"),
  new RegExp(`^${K}\\.?\\s+Ini\\s+merupakan`, "i"),
  new RegExp(`^(?:Unit Pelaksana Teknis|Berdasarkan tugas utama)\\b.{0,90}${K}\\s+(?:mempunyai tugas|melaksanakan pendidikan)`, "i"),
];
const RE_KALIMAT_LEMBAGA = new RegExp(
  `${K}|\\bBPPTL\\b|\\b(?:lembaga|institusi|kampus|balai|sekolah|poltek\\w*) ini\\b|berdasarkan tugas utama tersebut|\\bstatut|tata kerja|\\bBLU\\b|\\bberdiri\\b|\\blahan\\b|\\bhektar|\\bvisi\\b|berlokasi|(?:tugas|fungsi)(?:nya)? (?:pokok|utama)|^(?:Selain itu, )?(?:lembaga|institusi|kampus) `,
  "i",
);
/**
 * Buang kalimat perkenalan lembaga dari sebuah paragraf profil dan sisakan uraian
 * kegiatannya — sebagian naskah menulis keduanya dalam satu paragraf.
 */
export function buangProfil(teks: string): string {
  if (!RE_PROFIL.some((re) => re.test(teks))) return teks;
  const kalimat = teks.split(/(?<=[a-z0-9)}”"]{2}[.!?])\s+(?=[A-Z{“"])/);
  let akhir = 0; // kalimat pertama selalu perkenalan
  kalimat.forEach((k, i) => { if (RE_KALIMAT_LEMBAGA.test(k)) akhir = i; });
  const sisa = kalimat.slice(akhir + 1).join(" ").trim();
  return sisa.split(/\s+/).length >= 15 ? sisa : "";
}
const adaKampus = (s: string) => new RegExp(K).test(s);

function rapikan(s: string): string {
  return s.replace(/\s+([,.;:])/g, "$1").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\s{2,}/g, " ").trim();
}
function kutip(s: string, maks = 160): string {
  return s.length > maks ? s.slice(0, maks - 1).trimEnd() + "…" : s;
}
/** Kutip di sekitar letak temuan, bukan selalu dari awal paragraf. */
function kutipSekitar(s: string, i: number, n: number): string {
  const a = Math.max(0, i - 60), z = Math.min(s.length, i + n + 60);
  return (a > 0 ? "…" : "") + s.slice(a, z).trim() + (z < s.length ? "…" : "");
}

/** Sambung paragraf yang terpotong di tengah kalimat ("Direktur Balai Besar" + "Penyegaran …"). */
function sambungPutus(b: Baris[]): Baris[] {
  const out: Baris[] = [];
  for (const x of b) {
    const p = out[out.length - 1];
    if (p && !p.sub && !x.sub && !x.butir && !p.butir && !/[.;:!?]$/.test(p.teks)) p.teks += " " + x.teks;
    else out.push({ ...x });
  }
  return out;
}

function gantiTahun(s: string, ta: string): string {
  return ta ? s.replace(new RegExp(`\\b${ta}\\b`, "g"), "{TAHUN}") : s;
}

const SATUAN_VOL =
  "orang|peserta|taruna\\/?i?|siswa|pasis|perwira siswa|lulusan|unit|paket|set|layanan|dokumen|laporan|kegiatan|sertifikat|kali";
/** Ganti "950 (sembilan ratus …) orang" yang sama dengan volume komponen berkas → {VOLUME}. */
function gantiVolume(s: string, vol: number): string {
  if (!vol) return s;
  const angka = `(?:${vol}|${vol.toLocaleString("id-ID").replace(/\./g, "\\.")})`;
  return s.replace(new RegExp(`(?<![\\d.,])${angka}\\s*(?:\\([^)]{3,80}\\)\\s*)?(?:${SATUAN_VOL})\\b`, "gi"), "{VOLUME}");
}

const RE_JUMLAH =
  /((?:sejumlah|sebanyak|berjumlah)\s+)((?:\d[\d.]*|x{2,}|[…._]{2,})\s*(?:\([^)]{3,80}\)\s*)?(?:orang|peserta|taruna\/?i?|siswa|lulusan)\b)/i;
/** Bila Output hanya menyebut SATU jumlah peserta, itulah volume komponen → {VOLUME}. */
function gantiJumlahTunggal(b: Baris[], catat: (pesan: string) => void): Baris[] {
  const semua = b.flatMap((x) => [...x.teks.matchAll(new RegExp(RE_JUMLAH, "gi"))].map((m) => m[2]));
  if (semua.length === 0 || new Set(semua.map((s) => s.toLowerCase())).size > 1) return b;
  if (b.some((x) => x.teks.includes("{VOLUME}"))) return b;
  catat(`Jumlah “${semua[0]}” di naskah asal diganti volume dari kertas kerja.`);
  return b.map((x) => ({ ...x, teks: x.teks.replace(new RegExp(RE_JUMLAH, "gi"), "$1{VOLUME}") }));
}

const TEMPAT_ASAL =
  /\b(?:Malahayati|Banten|Semarang|Surabaya|Jakarta|Aceh|Tangerang|Marunda|Minahasa|Barombong|Sorong|Padang Pariaman|Sulawesi Utara|Altair|BP3IP|BP2TL|BP2IP|STIP|PPSDMPL|Poltekpel)\b/i;

/* ── Matriks waktu ─────────────────────────────────────────────────────────── */

const ROMAWI: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };

function uraiMatriks(tabel: Sel[][][]): TahapanBank[] {
  for (const t of tabel) {
    // Baris kepala: sel berisi 1..12 (bulan) atau I..IV (triwulan).
    let kolom: { awal: number; akhir: number; bulan: [number, number] }[] = [];
    let mulai = -1;
    for (let i = 0; i < Math.min(4, t.length); i++) {
      let pos = 0;
      const k: typeof kolom = [];
      for (const c of t[i]) {
        const v = c.teks.toLowerCase().replace(/^(?:tw|triwulan|bulan|b)\.?\s*(?:ke)?\s*-?\s*/, "").trim();
        const angka = /^\d{1,2}$/.test(v) ? Number(v) : 0;
        if (angka >= 1 && angka <= 12) k.push({ awal: pos, akhir: pos + c.lebar, bulan: [angka, angka] });
        else if (ROMAWI[v]) k.push({ awal: pos, akhir: pos + c.lebar, bulan: [ROMAWI[v] * 3 - 2, ROMAWI[v] * 3] });
        pos += c.lebar;
      }
      if (k.length >= 4) { kolom = k; mulai = i + 1; }
    }
    if (mulai < 0) continue;
    const out: TahapanBank[] = [];
    for (const r of t.slice(mulai)) {
      const nama = r.map((c) => c.teks).find((x) => /[a-z]{4}/i.test(x));
      if (!nama) continue;
      let pos = 0, a = 13, z = 0;
      for (const c of r) {
        const aktif = c.arsir || /^[xv√✓✔■●]+$/i.test(c.teks);
        if (aktif)
          for (const k of kolom)
            if (k.awal < pos + c.lebar && k.akhir > pos) { a = Math.min(a, k.bulan[0]); z = Math.max(z, k.bulan[1]); }
        pos += c.lebar;
      }
      if (z > 0) out.push({ nama: rapikan(nama.replace(/^\(?(?:[a-z]|\d{1,2})[.)]\s*/i, "")).slice(0, 120), bulan_mulai: a, bulan_selesai: z });
    }
    if (out.length) return out.slice(0, 24);
  }
  return [];
}

/* ── Tabel identitas hal. 2 ────────────────────────────────────────────────── */

function uraiIdentitas(blok: Blok[]): { identitas: IdentitasTor; volume: number } {
  const baris: [string, string][] = [];
  for (const b of blok)
    if (b.jenis === "t")
      for (const r of b.baris) {
        const sel = r
          // Sebagian petunjuk kehilangan salah satu kurungnya: "[diisikan … pada Renstra Indeks …".
          .map((c) => c.teks.replace(RE_PETUNJUK, " ").replace(/\[?\s*diisikan\b.*?\b(?:Renstra|RSPP)\b\s*\]?/gi, " ").replace(/\s+/g, " ").trim())
          .filter((x) => x && x !== ":");
        if (sel.length >= 2) baris.push([sel[0].toLowerCase(), sel.slice(1).join(" ").replace(/^:\s*/, "")]);
      }
  const cari = (...awal: string[]) => baris.find(([l]) => awal.some((a) => l.replace(/\s+/g, " ").startsWith(a)))?.[1] ?? "";
  const vol = /^\s*([\d.]+)/.exec(cari("volume komponen", "volume"))?.[1].replace(/\./g, "") ?? "";
  return {
    identitas: {
      unit_eselon: cari("unit eselon"),
      sasaran_program: cari("sasaran program"),
      indikator_kinerja_program: cari("indikator kinerja program"),
      sasaran_kegiatan: cari("sasaran kegiatan"),
      indikator_kinerja_kegiatan: cari("indikator kinerja kegiatan"),
      indikator_kro: cari("indikator kro", "indikator klasifikasi"),
      indikator_ro: cari("indikator ro", "indikator rincian"),
    },
    volume: Number(/^\s*([\d.]+)/.exec(cari("volume komponen"))?.[1].replace(/\./g, "") ?? 0) || Number(vol) || 0,
  };
}

/** Sumber dana mengikuti kertas kerja, bukan naskah asal. */
const RE_SUMBER_DANA = /\b((?:pagu anggaran|sumber dana)\s+)(?:Rupiah Murni|Badan Layanan Umum|BLU|RM)\b(?:\s*\((?:BLU|RM)\))?/gi;

/* ── Rangkaian lengkap ─────────────────────────────────────────────────────── */

export function uraiTorBank(path: string, documentXml: string): HasilBankTor {
  const { blok: mentah, bagan } = uraiBlok(documentXml);
  const semuaTeks = mentah.flatMap((b) => (b.jenis === "p" ? [b.teks] : b.baris.flat().map((c) => c.teks)));
  const sampul = semuaTeks.slice(0, 45);
  const catatan: CatatanTor[] = [];
  const catat = (tingkat: CatatanTor["tingkat"], pesan: string, bagian?: BagianTor, kutipan?: string) =>
    catatan.push({ tingkat, pesan, ...(bagian ? { bagian } : {}), ...(kutipan ? { kutipan } : {}) });

  // Kode & nama: utamakan nama berkas; cadangan dari kode di sampul.
  const kodeSampul = sampul.map((s) => /(\d{4}\.[A-Z]{3}\.\d{3}\.\d{3})/.exec(s.replace(/\s/g, ""))?.[1]).find(Boolean) ?? "";
  const dariNama = uraiNamaBerkas(path);
  const kode = dariNama?.kode ?? kodeSampul;
  const iKomp = sampul.findIndex((s) => /^\[\s*nomenklatur komponen/i.test(s));
  const barisKomp = iKomp >= 0 ? sampul.slice(iKomp + 1, iKomp + 5) : [];
  const akhirKomp = barisKomp.findIndex((s) => s.startsWith("["));
  const namaBerkas = dariNama?.nama ?? (path.split(/[\\/]/).pop() ?? "").replace(/(\.docx?)+$/i, "").replace(/_/g, " ");
  const nama = pilihNama(namaBerkas, akhirKomp > 0 ? barisKomp.slice(0, akhirKomp).join(" ") : "");
  if (nama !== namaBerkas) catat("info", `Nama di sampul dipakai karena berbeda dengan nama berkas (“${namaBerkas}”).`);
  if (!kode) catat("periksa", "Kode komponen tidak ditemukan di nama berkas maupun sampul.");
  else if (kodeSampul && kodeSampul !== kode)
    catat("info", `Kode di sampul (${kodeSampul}) berbeda dengan nama berkas; yang dipakai ${kode}.`);

  const iUpt = sampul.findIndex((s) => /^\[\s*nama upt/i.test(s));
  const asalMentah =
    (iUpt >= 0 ? sampul[iUpt + 1] : "") ||
    sampul.find((s) => /^(?:POLITEKNIK|BALAI|SEKOLAH TINGGI|PUSAT PENGEMBANGAN)/i.test(s)) || "";
  const asal = asalMentah.replace(/\s*BADAN PENGEMBANGAN.*$/i, "").trim();
  const pusat = /^PUSAT PENGEMBANGAN/i.test(asal);
  const ta = sampul.map((s) => /TAHUN ANGGARAN\s*(20\d\d)/i.exec(s)?.[1]).find(Boolean) ?? "";

  const { identitas, volume } = uraiIdentitas(mentah);
  const { isi, tabelWaktu } = pecahBagian(buangPetunjuk(mentah));

  const narasi: HasilBankTor["narasi"] = {};
  for (const bagian of BAGIAN_TOR) {
    let b = isi.get(bagian) ?? [];
    if (bagian === "PELAKSANA") b = sambungPutus(b);
    b = b.map((x) => ({ ...x, teks: rapikan(netralkanKampus(x.teks, pusat)) }));

    if (bagian === "DASAR_HUKUM") {
      // Peraturan tentang LEMBAGA kampus asal tak boleh sekadar ditukar namanya
      // (nomornya milik kampus itu) → diganti daftar milik kampus pemakai.
      let sisip = -1;
      const dibuang: string[] = [];
      b = b.filter((x, i) => {
        if (!adaKampus(x.teks) || x.sub || !/nomor|nomr|\bno\b/i.test(x.teks)) return true;
        if (sisip < 0) sisip = i;
        if (!/statuta|tata kerja|tugas dan fungsi|badan layanan umum|tarif|layanan badan umum|keputusan presiden/i.test(x.teks)) dibuang.push(x.teks);
        return false;
      });
      if (sisip >= 0) b.splice(Math.min(sisip, b.length), 0, { teks: "{DASAR_HUKUM_KAMPUS}", butir: true, sub: false });
      for (const d of dibuang)
        catat("info", "Peraturan khusus kampus asal dikeluarkan; tambahkan padanannya bila kampus Anda punya.", bagian, kutip(d));
      // Peraturan SBM berganti tiap tahun → satu isian bersama di Profil Kampus.
      b = b.map((x) => (RE_SBM.test(x.teks) && !/lainnya/i.test(x.teks) ? { teks: "{PERATURAN_SBM}", butir: true, sub: false } : x));
      const pernah = new Set<string>();
      b = b
        .map((x) => (!x.sub && RE_PERATURAN.test(x.teks) ? { ...x, butir: true } : x))
        .filter((x) => {
          const kunci = x.teks.toLowerCase().replace(/[^a-z0-9]+/g, "");
          return !pernah.has(kunci) && !!pernah.add(kunci);
        });
    } else {
      b = b.map((x) => ({ ...x, teks: gantiVolume(gantiTahun(x.teks, ta), volume) }));
    }

    if (bagian === "OUTPUT_OUTCOME") b = gantiJumlahTunggal(b, (p) => catat("info", p, bagian));
    b = b.map((x) => ({
      ...x,
      teks: x.teks
        .replace(/(\b[Tt]ransportasi\s+)[A-Z][a-z]+(?=\s+dan sekitarnya)/g, "$1{KOTA}")
        .replace(/\bKlinik Utama Altair yang juga sebagai\s+/g, ""),
    }));

    if (bagian === "PELAKSANA") {
      // Nama seksi/unit milik kampus asal belum tentu ada di kampus pemakai.
      b = b.map((x) => {
        if (x.sub || !/^pelaks\w+ kegiatan/i.test(x.teks)) return x;
        const diklat = /^\d{4}\.(?:DCB|SCB|DBC)\.(?!00[34]\.051|018)/.test(kode) && !/\.(?:[56]\d\d)$/.test(kode);
        if (diklat && /unit pelatihan|seksi|bidang penyelenggara|unit penyelenggara|surat keputusan/i.test(x.teks))
          return { ...x, teks: "Pelaksana kegiatan adalah {UNIT_DIKLAT}, {KAMPUS}." };
        if (/\b(?:seksi|sub ?bidang|sub ?bag\w*|sub bagian|bidang|kebapa)\b/i.test(x.teks))
          catat("periksa", "Nama unit pelaksana mengikuti naskah asal; sesuaikan dengan struktur kampus Anda.", bagian, kutip(x.teks));
        return x;
      });
    }

    // Butir pendek yang langsung diikuti paragraf penjelas sebenarnya adalah sub-judul.
    if (bagian !== "DASAR_HUKUM")
      b = b.map((x, i) => {
        const n = b[i + 1];
        return x.butir && n && !n.butir && !n.sub && !/[.;:,]$/.test(x.teks) && x.teks.split(" ").length <= 7
          ? { teks: x.teks, butir: false, sub: true } : x;
      });

    if (bagian === "GAMBARAN_UMUM") {
      b = b.map((x) => ({ ...x, teks: buangProfil(x.teks) })).filter((x) => x.teks);
      b.unshift({ teks: "{PROFIL_KAMPUS}", butir: false, sub: false });
    }

    if (bagian === "LINGKUP") {
      const i = b.findIndex((x) => x.sub && /^lokasi/i.test(x.teks));
      if (i >= 0) {
        const lama = b.slice(i + 1);
        const luar = lama.filter((x) => !adaKampus(x.teks) && !/\b(?:jl|jln|jalan|kampus|kec|kab|kota)\b/i.test(x.teks));
        b = [...b.slice(0, i + 1), { teks: "{LOKASI_KAMPUS}", butir: true, sub: false }];
        if (luar.length) catat("info", "Keterangan lokasi lain dari naskah asal tidak dibawa.", bagian, kutip(luar.map((x) => x.teks).join(" ")));
      }
    }

    if (bagian === "METODE") b = b.map((x) => ({ ...x, teks: x.teks.replace(RE_SUMBER_DANA, "$1{SUMBER_DANA}") }));

    const teks = b
      .map((x) => (x.sub ? `## ${x.teks}` : x.butir ? `- ${x.teks.replace(/^(?:[-•*]|[a-z][.)]|\d{1,2}[.)])\s+/i, "")}` : x.teks))
      .join("\n");
    if (teks) narasi[bagian] = teks;

    const kata = teks.replace(/^## .*$/gm, "").replace(/\{PROFIL_KAMPUS\}|\{LOKASI_KAMPUS\}/g, "").split(/\s+/).filter(Boolean).length;
    if (kata < 6) {
      catat("periksa", "Bagian ini kosong di naskah asal; perlu ditulis.", bagian);
      if (kata === 0) delete narasi[bagian];
      continue;
    }
    // Sisa yang tak bisa diputuskan mesin → tandai, jangan ditebak.
    for (const x of b) {
      if (x.sub) continue;
      const bersih = x.teks.replace(/\{[A-Z_]+\}/g, (m) => " ".repeat(m.length));
      const tempat = TEMPAT_ASAL.exec(bersih);
      if (tempat) catat("periksa", `Masih menyebut “${tempat[0]}” dari naskah asal.`, bagian, kutipSekitar(x.teks, tempat.index, tempat[0].length));
      const kosong = /\bx{3,}\b|…{2,}|\.{5,}|_{4,}/i.exec(bersih);
      if (kosong) catat("periksa", "Ada isian yang belum dilengkapi di naskah asal.", bagian, kutipSekitar(x.teks, kosong.index, kosong[0].length));
      if (bagian !== "DASAR_HUKUM" && bagian !== "TAHAPAN" && bagian !== "METODE") {
        const vol = new RegExp(`(?<![\\d.,])\\d[\\d.]*\\s*(?:\\([^)]{3,80}\\)\\s*)?(?:orang|peserta|taruna|siswa|lulusan)\\b`, "i").exec(bersih);
        if (vol) catat("periksa", `Angka “${kutip(vol[0], 60)}” berasal dari naskah asal.`, bagian, kutipSekitar(x.teks, vol.index, vol[0].length));
      }
    }
  }

  if (!identitas.sasaran_program) catat("info", "Tabel identitas (sasaran dan indikator) tidak terbaca.");
  const tahapan = uraiMatriks(tabelWaktu).map((t) => ({ ...t, nama: gantiTahun(rapikan(netralkanKampus(t.nama, pusat)), ta) }));
  for (const t of tahapan) {
    const tempat = TEMPAT_ASAL.exec(t.nama.replace(/\{[A-Z_]+\}/g, (m) => " ".repeat(m.length)));
    if (tempat) catat("periksa", `Matriks waktu masih menyebut “${tempat[0]}” dari naskah asal.`, "TAHAPAN", kutip(t.nama));
  }
  if (!tahapan.length) catat("info", "Matriks waktu tidak terbaca (biasanya berupa gambar); dipakai jadwal bawaan.");
  if (bagan) catat("info", "Bagan alur berupa gambar tidak ikut diimpor.");

  const biaya = (isi.get("BIAYA") ?? []).map((x) => x.teks).join(" ") + " " + (isi.get("METODE") ?? []).map((x) => x.teks).join(" ");
  const blu = /\bBLU\b|Badan Layanan Umum/i.test(biaya), rm = /\bRM\b|Rupiah Murni/i.test(biaya);

  return {
    kode, nama, revisi: dariNama?.revisi ?? false, asal, narasi, tahapan,
    sumberDana: blu && rm ? "RM_BLU" : blu ? "BLU" : "RM", identitas, catatan,
  };
}

/** Bagian narasi yang belum berisi apa pun. */
export function bagianKosong(narasi: Partial<Record<string, string>> | null | undefined): BagianTor[] {
  return BAGIAN_TOR.filter((b) => !narasi?.[b]?.trim());
}

/** Tulisan sendiri didahulukan; bagian yang masih kosong dilengkapi dari naskah pustaka. */
export function gabungNarasi(
  sendiri: Partial<Record<string, string>>,
  naskah: Partial<Record<string, string>> | null | undefined,
): Record<string, string> {
  const hasil: Record<string, string> = {};
  for (const b of BAGIAN_TOR) {
    const teks = sendiri[b]?.trim() ? sendiri[b] : naskah?.[b];
    if (teks?.trim()) hasil[b] = teks;
  }
  return hasil;
}

export function perluDiperiksa(catatan: CatatanTor[]): boolean {
  return catatan.some((c) => c.tingkat === "periksa");
}
