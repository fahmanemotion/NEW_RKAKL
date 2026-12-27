// SIPPT — parser "Kertas Kerja" SAKTI (.xlsx) → struktur usulan (hirarki penuh
// Program→Kegiatan→KRO→RO→Komponen→Sub Komponen→Akun→Detail) + rincian volume
// bertingkat. Murni & dapat diuji di Node.
//
// Mendukung dua format kode RO:
//   • lama : 3996.AEC.002  (3 segmen)
//   • baru : 3996.AE002    (2 segmen: 2 huruf + 3 angka)
// Detail dikenali dari KODE kosong + uraian (dengan/atau tanpa awalan "-"),
// dan hanya bila berada di bawah AKUN (langsung atau lewat HEADER).
//
// HEADER (pengelompok di bawah AKUN) dikenali dari uraian berawalan ">>" tanpa
// nilai volume × harga — sesuai hasil ekspor modul Review. Detail sesudahnya
// masuk ke HEADER tsb sampai subtotalnya terpenuhi, atau sampai HEADER/AKUN
// berikutnya.
//
// DEDUP: node berkode sama pada induk yang sama (Program..Akun) DIGABUNG menjadi
// satu — anak-anaknya diakumulasikan — sehingga tidak ada data terduplikat dan
// trigger anti-duplikat database tidak terpicu. Detail selalu ditambahkan.
//
// Tata letak kolom (indeks 0-based, SheetJS header:1):
//   1=KODE, 2=URAIAN, segmen (4,5)(7,8)(10,11)(13,14)(16,17),
//   18=Vol, 19=Satuan, 20=Harga, 21=Jumlah, 22..27=ops/non-ops, 32=Sumber Dana.

export interface KKImportNode {
  tempId: string;
  parentTempId: string | null;
  level: string;
  kode: string | null;
  uraian: string;
  volume: number | null;
  satuan: string | null;
  harga: number | null;
  jumlah: number;
  sumber_dana: string | null;
  jenis_belanja: string | null;
  segments: { qty: number; sat: string }[] | null;
}

export interface KKImportResult {
  nodes: KKImportNode[];
  counts: Record<string, number>;
  programTotals: { kode: string; jumlah: number }[];
  total: number;
  skipped: { orphanDetails: number; preProgramRows: number; wrappedOperational: number };
  /** Total resmi menurut baris satker (UNIT) di file SAKTI; 0 bila tak ada. */
  fileTotal: number;
}

const ORDER: Record<string, number> = {
  PROGRAM: 0, KEGIATAN: 1, KRO: 2, RO: 3,
  KOMPONEN: 4, SUB_KOMPONEN: 5, AKUN: 6, HEADER: 6.5, DETAIL: 7,
};
const SEG_COLS: [number, number][] = [[4, 5], [7, 8], [10, 11], [13, 14], [16, 17]];
const MERGE_LEVELS = new Set(["PROGRAM", "KEGIATAN", "KRO", "RO", "KOMPONEN", "SUB_KOMPONEN", "AKUN"]);

function ct(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Tentukan level sebuah baris dari pola KODE (+ uraian untuk DETAIL). */
export function levelOf(kode: string, uraian: string): string | null {
  if (!kode) return uraian ? "DETAIL" : null;
  const s = kode.split(".");
  if (s.length === 1) {
    if (/^\d{6}$/.test(kode)) return "AKUN";
    if (/^\d{4}$/.test(kode)) return "KEGIATAN";
    if (/^\d{3}$/.test(kode)) return "KOMPONEN";
    if (/^[A-Z]{1,3}$/.test(kode)) return "SUB_KOMPONEN"; // A..Z, lalu AA, AB, ...
    return null;
  }
  if (s.length === 2) {
    const seg = s[1];
    if (/^\d+$/.test(seg)) return "UNIT";          // 022.12
    if (/^[A-Z]{3}$/.test(seg)) return "KRO";       // 3996.AEC
    if (/^[A-Z]{2}\d{3}$/.test(seg)) return "RO";   // 3996.AE002
    return /^[A-Za-z]+$/.test(seg) ? "KRO" : "RO"; // fallback
  }
  if (s.length === 3) {
    return /^\d+$/.test(s[1]) ? "PROGRAM" : "RO";   // 022.12.DL ; 3996.AEC.002 (lama)
  }
  return null;
}

/** Baris judul kelompok (">> Perlengkapan Diklat") — bukan rincian bernilai. */
function isHeaderRow(row: unknown[], uraian: string): boolean {
  if (!/^[\s-]*>>/.test(uraian)) return false;
  return (num(row[18]) ?? 0) * (num(row[20]) ?? 0) === 0;
}

function jenisBelanja(row: unknown[]): string {
  const ops = (num(row[22]) ?? 0) + (num(row[23]) ?? 0) + (num(row[24]) ?? 0);
  const nonops = (num(row[25]) ?? 0) + (num(row[26]) ?? 0);
  return nonops > ops ? "NON_OPS" : "OPS";
}

interface TNode {
  tempId: string;
  level: string;
  kode: string | null;
  uraian: string;
  volume: number | null;
  satuan: string | null;
  harga: number | null;
  jumlah: number;
  sumber_dana: string | null;
  jenis_belanja: string | null;
  segments: { qty: number; sat: string }[] | null;
  parent: TNode | null;
  children: TNode[];
  byKey: Map<string, TNode>;
}

/**
 * Bungkus blok operasional/gaji yang menggantung (detail/komponen di bawah
 * satker SEBELUM Program pertama) ke dalam satu Program sintetis
 * "Belanja Pegawai & Operasional" — dengan menyisipkan baris header sintetis
 * (Program→Kegiatan→KRO→RO→Komponen→Sub→Akun) sehingga parser utama
 * menanganinya secara wajar. File yang sudah rapi (tanpa blok menggantung)
 * tidak diubah.
 */
function injectOperationalHeaders(aoa: unknown[][]): { aoa: unknown[][]; wrapped: number } {
  let unitIdx = -1;
  let progIdx = -1;
  let satker = "022.XX";
  for (let i = 0; i < aoa.length; i++) {
    const k = ct((aoa[i] ?? [])[1]);
    const u = ct((aoa[i] ?? [])[2]);
    const lv = levelOf(k, u);
    if (lv === "UNIT" && unitIdx < 0) { unitIdx = i; satker = k; }
    if (lv === "PROGRAM") { progIdx = i; break; }
  }
  if (progIdx < 0) return { aoa, wrapped: 0 };

  const start = unitIdx < 0 ? 0 : unitIdx + 1;
  let wrapped = 0;
  for (let i = start; i < progIdx; i++) {
    const k = ct((aoa[i] ?? [])[1]);
    const u = ct((aoa[i] ?? [])[2]);
    const lv = levelOf(k, u);
    if (lv && lv !== "UNIT") wrapped++;
  }
  if (wrapped === 0) return { aoa, wrapped: 0 };

  const mkRow = (kode: string, uraian: string): unknown[] => {
    const r: unknown[] = new Array(34).fill("");
    r[1] = kode; r[2] = uraian;
    return r;
  };
  const headers: unknown[][] = [
    mkRow(satker + ".00", "Belanja Pegawai & Operasional (Non-Program)"), // PROGRAM
    mkRow("0001", "Operasional dan Pemeliharaan Satker"),                 // KEGIATAN
    mkRow("0001.OPS", "Layanan Operasional"),                            // KRO
    mkRow("0001.OP000", "Layanan Operasional"),                          // RO
    mkRow("000", "Belanja Operasional (perlu dirinci)"),                 // KOMPONEN catch-all
    mkRow("A", "Belanja Operasional"),                                    // SUB_KOMPONEN
    mkRow("525111", "Belanja Operasional (perlu dirinci)"),              // AKUN catch-all
  ];
  return { aoa: [...aoa.slice(0, start), ...headers, ...aoa.slice(start)], wrapped };
}

export function parseKertasKerja(aoa0: unknown[][]): KKImportResult {
  // Total resmi menurut file: nilai pada baris satker (UNIT), kolom Jumlah.
  let fileTotal = 0;
  for (const raw of aoa0) {
    const r = raw ?? [];
    if (levelOf(ct(r[1]), ct(r[2])) === "UNIT") {
      fileTotal = num(r[21]) ?? 0;
      break;
    }
  }
  const inj = injectOperationalHeaders(aoa0);
  const aoa = inj.aoa;
  const roots: TNode[] = [];
  const rootByKey = new Map<string, TNode>();
  const stack: TNode[] = [];
  // Subtotal tiap HEADER menurut file (kolom Jumlah) → penanda batas isinya.
  const headerSubtotal = new Map<TNode, number>();
  const isiHeader = (h: TNode) => h.children.reduce((s, c) => s + c.jumlah, 0);
  let seq = 0;
  let started = false;
  let skipPreProgram = 0;
  let skipOrphanDetail = 0;

  const mk = (lv: string, kode: string | null, uraian: string): TNode => ({
    tempId: "n" + ++seq, level: lv, kode, uraian,
    volume: null, satuan: null, harga: null, jumlah: 0,
    sumber_dana: null, jenis_belanja: null, segments: null,
    parent: null, children: [], byKey: new Map(),
  });

  for (const raw of aoa) {
    const row = raw ?? [];
    const kode = ct(row[1]);
    const uraianRaw = ct(row[2]);
    let lv = levelOf(kode, uraianRaw);
    if (!lv || lv === "UNIT") continue;
    if (lv === "DETAIL" && isHeaderRow(row, uraianRaw)) lv = "HEADER";

    if (!started) {
      if (lv === "PROGRAM") started = true;
      else { skipPreProgram++; continue; } // blok rekap/operasional di atas Program
    }

    while (stack.length && ORDER[stack[stack.length - 1].level] >= ORDER[lv]) stack.pop();

    // Rekonstruksi rantai induk (KEGIATAN, KRO) dari prefix kode bila header-nya
    // HILANG atau urutan baris teracak di file SAKTI. Kode RO 3-segmen
    // ("3996.BMA.005") memuat kegiatan "3996" + KRO "3996.BMA"; kode KRO
    // ("4627.EBA") memuat kegiatan "4627". Tanpa ini, KRO/RO "nyasar" ke
    // kegiatan/KRO yang salah sehingga susunan jadi berantakan.
    if ((lv === "KRO" || lv === "RO") && kode.includes(".")) {
      const seg = kode.split(".");
      let prog: TNode | null = null;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].level === "PROGRAM") { prog = stack[i]; break; }
      }
      if (prog) {
        const kegKode = seg[0];
        const kegKey = kegKode.toUpperCase();
        let keg = prog.byKey.get(kegKey);
        if (!keg) {
          keg = mk("KEGIATAN", kegKode, "Kegiatan " + kegKode);
          keg.parent = prog; prog.children.push(keg); prog.byKey.set(kegKey, keg);
        }
        while (stack.length && stack[stack.length - 1] !== prog) stack.pop();
        stack.push(keg);
        if (lv === "RO" && seg.length >= 3) {
          const kroKode = seg[0] + "." + seg[1];
          const kroKey = kroKode.toUpperCase();
          let kro = keg.byKey.get(kroKey);
          if (!kro) {
            kro = mk("KRO", kroKode, "KRO " + kroKode);
            kro.parent = keg; keg.children.push(kro); keg.byKey.set(kroKey, kro);
          }
          stack.push(kro);
        }
      }
    }

    let parent = stack.length ? stack[stack.length - 1] : null;

    if (lv === "HEADER") {
      if (!parent || parent.level !== "AKUN") continue; // isinya dilaporkan sbg orphan
      // Nilai awal sama dengan addHeader(): kode "", volume/harga 0.
      const node = mk("HEADER", "", uraianRaw.replace(/^[\s>-]+/, "").trim());
      node.volume = 0;
      node.harga = 0;
      node.parent = parent;
      headerSubtotal.set(node, num(row[21]) ?? 0);
      parent.children.push(node);
      stack.push(node);
      continue;
    }

    if (lv === "DETAIL") {
      // Subtotal HEADER sudah terpenuhi → rincian bernilai berikutnya adalah
      // detail LANGSUNG di bawah AKUN, bukan anggota HEADER.
      if (parent?.level === "HEADER" && (num(row[21]) ?? 0) !== 0) {
        const subtotal = headerSubtotal.get(parent) ?? 0;
        if (subtotal > 0 && isiHeader(parent) >= subtotal - 0.5) {
          stack.pop();
          parent = stack[stack.length - 1] ?? null;
        }
      }
      if (!parent || (parent.level !== "AKUN" && parent.level !== "HEADER")) {
        skipOrphanDetail++;
        continue;
      }
      const akun = parent.level === "HEADER" ? parent.parent : parent;
      const node = mk("DETAIL", null, uraianRaw.replace(/^[\s-]+/, "").trim());
      const segs: { qty: number; sat: string }[] = [];
      for (const [cq, cs] of SEG_COLS) {
        const q = num(row[cq]);
        const s = ct(row[cs]);
        if (q !== null && s && s !== "x") segs.push({ qty: q, sat: s });
      }
      node.segments = segs.length >= 2 ? segs : null;
      node.volume = num(row[18]);
      node.satuan = ct(row[19]) || null;
      node.harga = num(row[20]);
      node.jumlah = num(row[21]) ?? 0;
      node.sumber_dana = akun?.sumber_dana ?? null;
      node.jenis_belanja = akun?.jenis_belanja ?? "OPS";
      parent.children.push(node);
      stack.push(node);
      continue;
    }

    // Identitas node = KODE (patokan TUNGGAL). Node berkode SAMA pada induk yang
    // sama DIGABUNG walau uraiannya sedikit berbeda — sehingga tidak tersimpan
    // sebagai duplikat & tak melanggar unique index uq_usulan_struktur_sibling_kode
    // (kode wajib unik per induk untuk PROGRAM/KEGIATAN/KRO/RO/KOMPONEN/AKUN, dan
    // SUB_KOMPONEN via trigger). Karena `bag` sudah ber-scope INDUK, kode yang sama
    // dipakai ulang pada induk BERBEDA tetap tak tertukar (mis. komponen "051" di
    // bawah RO-A ≠ "051" di bawah RO-B). Hanya kode "kosong"/"-" (mis. Sub Komponen
    // tanpa kode) yang dibedakan per uraian, karena itu bukan kode sungguhan.
    const hasRealCode = !!kode && kode !== "-";
    const key = hasRealCode
      ? kode.toUpperCase()
      : ((kode || uraianRaw) + "\u0001" + uraianRaw).toUpperCase();
    const bag = parent ? parent.byKey : rootByKey;
    const existing = MERGE_LEVELS.has(lv) ? bag.get(key) : undefined;
    if (existing) {
      stack.push(existing);
      continue;
    }
    const node = mk(lv, kode, uraianRaw);
    node.jumlah = num(row[21]) ?? 0;
    if (lv === "AKUN") {
      node.sumber_dana = ct(row[32]) || null;
      node.jenis_belanja = jenisBelanja(row);
    }
    node.parent = parent;
    if (parent) parent.children.push(node);
    else roots.push(node);
    bag.set(key, node);
    stack.push(node);
  }

  const nodes: KKImportNode[] = [];
  const counts: Record<string, number> = {
    PROGRAM: 0, KEGIATAN: 0, KRO: 0, RO: 0, KOMPONEN: 0, SUB_KOMPONEN: 0, AKUN: 0, HEADER: 0, DETAIL: 0,
  };
  const walk = (n: TNode, parentTempId: string | null) => {
    if (n.level === "HEADER") n.jumlah = isiHeader(n);
    nodes.push({
      tempId: n.tempId, parentTempId, level: n.level, kode: n.kode, uraian: n.uraian,
      volume: n.volume, satuan: n.satuan, harga: n.harga, jumlah: n.jumlah,
      sumber_dana: n.sumber_dana, jenis_belanja: n.jenis_belanja, segments: n.segments,
    });
    counts[n.level] = (counts[n.level] ?? 0) + 1;
    for (const c of n.children) walk(c, n.tempId);
  };
  for (const r of roots) walk(r, null);

  const sumDetails = (n: TNode): number =>
    n.level === "DETAIL" ? (n.jumlah ?? 0) : n.children.reduce((s, c) => s + sumDetails(c), 0);
  const programTotals = roots
    .filter((n) => n.level === "PROGRAM")
    .map((n) => ({ kode: n.kode ?? "", jumlah: sumDetails(n) }));
  const total = programTotals.reduce((s, p) => s + p.jumlah, 0);
  return {
    nodes, counts, programTotals, total, fileTotal,
    skipped: { orphanDetails: skipOrphanDetail, preProgramRows: skipPreProgram, wrappedOperational: inj.wrapped },
  };
}
