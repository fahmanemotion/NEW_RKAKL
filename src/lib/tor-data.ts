// SIPPT — penyiapan data TOR per komponen (untuk generator hal. 1-2).
import { createClient } from "@/lib/supabase";
import { fetchAllStruktur } from "@/lib/fetch-struktur";
import { terbilang } from "./rab-data";
import type { TorTokens, RabRow, TahapanRow } from "./tor-generate";
import { compareKodeHuruf } from "./kode-sort";
import { cocokkanBank, kodePenuh, normKomp, samaRo, type IsiSendiri } from "./tor-cocok";
import { ambilNaskah, listIndeksPustaka, normSumberDana, type SumberDana, type TorIsi } from "./tor-isi-api";
import { bagianKosong, BAGIAN_TOR, gabungNarasi, type BagianTor, type IdentitasTor } from "./tor-bank";
import { isiPenanda, isiPenandaNarasi, lengkapiProfil, nilaiProfil } from "./tor-profil";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = (): any => createClient();

function titleCase(s: string): string {
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}
/** Angka → "N (Ejaan Dalam Huruf)". Kosong bila 0. */
function ejaAngka(n: number): string {
  const w = terbilang(Math.round(n || 0)).replace(/\s*rupiah\s*$/i, "").trim();
  return titleCase(w);
}
function volRO(n: number): string {
  return n ? `${Math.round(n)} (${ejaAngka(n)})` : "";
}
function volKomp(n: number, satuan: string): string {
  return n ? `${Math.round(n)} (${ejaAngka(n)})${satuan ? " " + satuan : ""}` : "";
}
function fmtRupiah(n: number): string {
  return `${Math.round(n || 0).toLocaleString("id-ID")},-`;
}
/** Ambil nama kota dari lokus: buang kode "19.51 - " & prefiks "Kota/Kabupaten". */
function cityName(s: string): string {
  return String(s || "")
    .replace(/^\s*[\d.]+\s*[-–—]\s*/, "")
    .replace(/^(kota|kabupaten|kab\.?)\s+/i, "")
    .trim();
}
/** Ambil hanya Eselon I (bagian sebelum "/") dari teks unit eselon I/II. */
function eselon1Only(s: string): string {
  return String(s || "").split("/")[0].trim();
}
/** Gabung kode berjenjang → path lengkap (program.kegiatan.KRO.RO.komponen),
 *  tahan bila kode tersimpan penuh ("3996.DCB.011.051") maupun singkat ("051"). */
function joinKode(parts: (string | null | undefined)[]): string {
  const segs: string[] = [];
  for (const raw of parts) {
    for (const s of String(raw || "").split(".")) {
      const seg = s.trim();
      if (seg && !segs.includes(seg)) segs.push(seg);
    }
  }
  return segs.join(".");
}
/** "Kota, DD Bulan YYYY" (Indonesia). tanggal ISO opsional → default hari ini. */
function fmtTempatTgl(kota: string, tanggalIso: string | null): string {
  const bln = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  const d = tanggalIso ? new Date(tanggalIso + "T00:00:00") : new Date();
  const tgl = `${d.getDate()} ${bln[d.getMonth()]} ${d.getFullYear()}`;
  return kota ? `${kota}, ${tgl}` : tgl;
}

/**
 * Bandingkan kode secara "natural": deret angka dibaca sebagai angka sehingga
 * "2" < "11" (bukan "11" < "2" ala urutan teks), huruf tetap alfabetis.
 */
function cmpKode(a: string | null | undefined, b: string | null | undefined): number {
  return String(a || "").localeCompare(String(b || ""), "id", { numeric: true, sensitivity: "base" });
}

/** Label sumber dana untuk narasi Bagian E. */
/** Sebutan sumber dana di dalam kalimat narasi. */
const NAMA_SUMBER_DANA: Record<SumberDana, string> = {
  RM: "Rupiah Murni (RM)",
  BLU: "Badan Layanan Umum (BLU)",
  RM_BLU: "Rupiah Murni (RM) dan Badan Layanan Umum (BLU)",
};
function labelSumberDana(v: string): string {
  return v === "RM_BLU" ? "RM & BLU" : v === "BLU" ? "BLU" : "RM";
}

/**
 * Pecah biaya sebuah komponen menurut sumber dana DIPA-nya.
 * Dijumlah pada level AKUN (bukan DETAIL) karena `jumlah` AKUN sudah merupakan
 * rollup detail di bawahnya — menjumlah keduanya akan dobel. Sumber dana memang
 * hanya tersimpan pada AKUN dan diwarisi detail-nya.
 */
function biayaPerSumber(anak: Map<string, StrukturRow[]>, komponenId: string): { rm: number; blu: number; lain: number } {
  const out = { rm: 0, blu: 0, lain: 0 };
  const telusuri = (id: string) => {
    for (const r of anak.get(id) ?? []) {
      if (r.level === "AKUN") {
        const s = String(r.sumber_dana || "").toUpperCase();
        const n = Number(r.jumlah || 0);
        if (s.includes("BLU")) out.blu += n;
        else if (s.includes("RM") || s.includes("RUPIAH") || !s) out.rm += n;
        else out.lain += n;
        continue; // jangan turun ke detail — sudah terhitung di jumlah AKUN
      }
      telusuri(r.id);
    }
  };
  telusuri(komponenId);
  return out;
}

function kelompokAnak(rows: StrukturRow[]): Map<string, StrukturRow[]> {
  const anak = new Map<string, StrukturRow[]>();
  for (const r of rows) {
    if (!r.parent_id) continue;
    const a = anak.get(r.parent_id) ?? [];
    a.push(r);
    anak.set(r.parent_id, a);
  }
  return anak;
}

/** Sumber dana menurut kertas kerja; null bila belum ada biaya pada komponen. */
function sumberDanaKertas(anak: Map<string, StrukturRow[]>, komponenId: string): SumberDana | null {
  const { rm, blu } = biayaPerSumber(anak, komponenId);
  return rm > 0 && blu > 0 ? "RM_BLU" : blu > 0 ? "BLU" : rm > 0 ? "RM" : null;
}

interface StrukturRow {
  id: string; parent_id: string | null; level: string;
  kode: string | null; uraian: string | null; volume: number | null; satuan: string | null;
  jumlah: number | null;
  /** Diisi pada level AKUN; dipakai memecah biaya RM vs BLU pada Bagian E. */
  sumber_dana: string | null;
}
interface TorKodeRow {
  komponen: string; unit_eselon: string | null;
  indikator_ro: string | null; indikator_kro: string | null;
  sasaran_program: string | null; indikator_kinerja_program: string | null;
  sasaran_kegiatan: string | null; indikator_kinerja_kegiatan: string | null;
}

export interface TorKomponenItem {
  id: string;
  kode: string;
  /** Kode lengkap "3996.DCB.011.051" — dipakai mencocokkan pustaka narasi TOR. */
  kodeLengkap: string;
  uraian: string;
  roKode: string;
  roUraian: string;
  kroId: string;
  kroKode: string;
  kroUraian: string;
  volume: number;
  /** Pilihan tersimpan, atau menurut akun di kertas kerja; null bila belum ada biaya. */
  sumberDana: SumberDana | null;
  /** Kelengkapan narasi yang tersimpan pada usulan ini sendiri. */
  sendiri: IsiSendiri;
}

type Konteks = Awaited<ReturnType<typeof loadContext>>;

async function loadContext(usulanId: string) {
  const [{ data: u }, { data: rows }, { data: tor }, { data: ttd }, { data: pgr }, { data: narasiRows }, { data: tahapanRows }, { data: opsiRows }] = await Promise.all([
    sb()
      .from("usulan_anggaran")
      .select(
        `id, tahun_anggaran,
         satker:master_satker!satker_id ( nama_satker, logo_tor, lokus, profil_tor,
           unit:master_unit_eselon1!unit_id ( nama,
             kem:master_kementerian!kementerian_id ( nama ) ) ),
         program:master_program!program_id ( kode_program, nama_program ),
         kegiatan:master_kegiatan!kegiatan_id ( kode_kegiatan, nama_kegiatan )`,
      )
      .eq("id", usulanId)
      .maybeSingle(),
    // PAGINASI: usulan besar (>1000 node, mis. hasil impor Kertas Kerja) akan
    // TERPOTONG diam-diam pada query biasa (batas 1000 baris PostgREST) sehingga
    // sebagian Komponen/Detail HILANG dari dokumen TOR. Pakai helper paginasi
    // yang sama dengan RAB agar TOR utuh. Bentuk hasil disamakan ({ data }) agar
    // pola destrukturisasi Promise.all di bawah tetap berlaku.
    fetchAllStruktur(
      sb(),
      usulanId,
      "id, parent_id, level, kode, uraian, volume, satuan, jumlah, sumber_dana",
    ).then((rows) => ({ data: rows })),
    sb().from("master_tor_kode").select(
      "komponen, unit_eselon, indikator_ro, indikator_kro, sasaran_program, indikator_kinerja_program, sasaran_kegiatan, indikator_kinerja_kegiatan",
    ),
    sb().from("master_penandatangan").select("nama, jabatan, pangkat_golongan, nip, peran").order("nama"),
    sb().from("pengaturan_rab").select("kota, tanggal").limit(1).maybeSingle(),
    sb().from("tor_narasi").select("komponen_id, section_id, teks").eq("usulan_id", usulanId),
    sb().from("tor_tahapan").select("komponen_id, nama, urutan, bulan_mulai, bulan_selesai").eq("usulan_id", usulanId).order("urutan"),
    sb().from("tor_komponen_opsi").select("komponen_id, sumber_dana").eq("usulan_id", usulanId),
  ]);
  return {
    u,
    rows: (rows ?? []) as StrukturRow[],
    tor: (tor ?? []) as TorKodeRow[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ttd: (ttd ?? []) as any[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pgr: (pgr ?? null) as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    narasiRows: (narasiRows ?? []) as any[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tahapanRows: (tahapanRows ?? []) as any[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    opsiRows: (opsiRows ?? []) as any[],
  };
}

/** Daftar komponen sebuah usulan (untuk dipilih di menu TOR). */
export async function listTorKomponen(usulanId: string): Promise<TorKomponenItem[]> {
  return susunKomponen(await loadContext(usulanId));
}

function susunKomponen({ rows, narasiRows, opsiRows }: Konteks): TorKomponenItem[] {
  const anak = kelompokAnak(rows);
  const narasi = new Map<string, Record<string, string>>();
  for (const r of narasiRows) narasi.set(r.komponen_id, { ...narasi.get(r.komponen_id), [r.section_id]: r.teks ?? "" });
  const opsi = new Map(opsiRows.map((r) => [r.komponen_id, r.sumber_dana]));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rows
    .filter((r) => r.level === "KOMPONEN")
    .map((k) => {
      const ro = k.parent_id ? byId.get(k.parent_id) : undefined;
      const kro = ro?.parent_id ? byId.get(ro.parent_id) : undefined;
      const kegiatan = kro?.parent_id ? byId.get(kro.parent_id) : undefined;
      return {
        id: k.id,
        kode: k.kode ?? "",
        kodeLengkap: kodePenuh(kegiatan?.level === "KEGIATAN" ? (kegiatan.kode ?? "") : "", kro?.kode ?? "", ro?.kode ?? "", k.kode ?? ""),
        uraian: k.uraian ?? "",
        roKode: ro?.kode ?? "",
        roUraian: ro?.uraian ?? "",
        kroId: kro?.id ?? "",
        kroKode: kro?.kode ?? "",
        kroUraian: kro?.uraian ?? "",
        volume: Number(k.volume || 0),
        sumberDana: opsi.get(k.id) ? normSumberDana(opsi.get(k.id)) : sumberDanaKertas(anak, k.id),
        sendiri: isiSendiri(narasi.get(k.id)),
      };
    })
    // Urut HIRARKIS: KRO → RO → Komponen. Sebelumnya hanya diurut kode komponen,
    // sehingga daftar melompat-lompat antar KRO (051 DCB.005, 051 DCB.004, …).
    .sort(
      (a, b) =>
        cmpKode(a.kroKode, b.kroKode) ||
        cmpKode(a.roKode, b.roKode) ||
        cmpKode(a.kode, b.kode) ||
        cmpKode(a.uraian, b.uraian),
    );
}

export function isiSendiri(narasi: Record<string, string> | undefined): IsiSendiri {
  const kosong = bagianKosong(narasi).length;
  return kosong === 0 ? "penuh" : kosong === BAGIAN_TOR.length ? "belum" : "sebagian";
}

/** Semua bahan satu dokumen TOR. */
export interface BahanTor {
  tokens: Partial<TorTokens>;
  logo: string | null;
  filename: string;
  rab: RabRow[];
  narasi: Record<string, string>;
  tahapan: TahapanRow[];
  /** Bagian narasi yang akan tampil kosong di dokumen. */
  kosong: BagianTor[];
}

export async function buildTorForKomponen(usulanId: string, komponenId: string): Promise<BahanTor> {
  return (await siapkanTor(usulanId, [komponenId]))(komponenId);
}

/**
 * Muat data usulan & naskah pustaka SEKALI, lalu bangun TOR komponen mana pun
 * tanpa kueri tambahan — dipakai satu dokumen maupun unduh semua.
 */
export async function siapkanTor(usulanId: string, komponenIds: string[]): Promise<(komponenId: string) => BahanTor> {
  const [ctx, indeks] = await Promise.all([loadContext(usulanId), listIndeksPustaka()]);
  const dipilih = new Set(komponenIds);
  const rencana = new Map<string, { item: TorKomponenItem; naskah?: string; identitas?: string }>();
  for (const item of susunKomponen(ctx)) {
    if (!dipilih.has(item.id)) continue;
    const cocok = cocokkanBank(indeks, { kode: item.kodeLengkap, nama: item.uraian })?.baris;
    // Sasaran & indikator (hal. 2) berlaku per RO, jadi hanya diambil dari RO yang sama.
    const seRo = samaRo(cocok?.kode ?? null, item.kodeLengkap) ? cocok : indeks.find((b) => samaRo(b.kode, item.kodeLengkap));
    rencana.set(item.id, { item, naskah: item.sendiri === "penuh" ? undefined : cocok?.komponen_key, identitas: seRo?.komponen_key });
  }
  const pustaka = await ambilNaskah([...rencana.values()].flatMap((r) => [r.naskah, r.identitas]).filter((k): k is string => !!k));
  return (komponenId) => {
    const r = rencana.get(komponenId);
    if (!r) throw new Error("Komponen tidak ditemukan pada kertas kerja usulan ini.");
    return bangunTor(ctx, r.item, pustaka.get(r.naskah ?? "")?.isi ?? null, pustaka.get(r.identitas ?? "")?.identitas ?? null);
  };
}

function bangunTor(
  { u, rows, tor, ttd, pgr, narasiRows, tahapanRows }: Konteks,
  item: TorKomponenItem,
  naskah: TorIsi | null,
  identitas: IdentitasTor | null,
): BahanTor {
  const komponenId = item.id;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const komp = byId.get(komponenId);
  const ro = komp?.parent_id ? byId.get(komp.parent_id) : undefined;
  const kro = ro?.parent_id ? byId.get(ro.parent_id) : undefined;
  // Program & Kegiatan diambil dari KERTAS KERJA (naik: KRO → KEGIATAN → PROGRAM).
  const kegiatanNode = kro?.parent_id ? byId.get(kro.parent_id) : undefined;
  const programNode = kegiatanNode?.parent_id ? byId.get(kegiatanNode.parent_id) : undefined;

  // Volume RO = Σ volume komponen di bawah RO (dari kertas kerja).
  let volRoNum = 0;
  if (ro) for (const r of rows) if (r.level === "KOMPONEN" && r.parent_id === ro.id) volRoNum += Number(r.volume || 0);
  const totalKomp = Number(komp?.jumlah || 0);
  // Isi TOR: yang tersimpan pada usulan ini didahulukan; bagian yang kosong dari naskah pustaka.
  const tersimpan: Record<string, string> = {};
  for (const r of narasiRows) if (r.komponen_id === komponenId) tersimpan[r.section_id] = r.teks ?? "";
  const narasi = gabungNarasi(tersimpan, naskah?.narasi);
  const jadwal = item.sendiri === "belum" ? [] : tahapanRows.filter((r) => r.komponen_id === komponenId);
  const tahapan: TahapanRow[] = (jadwal.length ? jadwal : (naskah?.tahapan ?? []))
    .map((r) => ({ nama: r.nama, bulanMulai: Number(r.bulan_mulai || 0), bulanSelesai: Number(r.bulan_selesai || 0) }));
  const sumberDana = item.sumberDana ?? naskah?.sumberDana ?? "RM";
  // Bagian E: bila komponen dibiayai DUA DIPA (RM & BLU), sebutkan rincian
  // nominal tiap sumber setelah total. Nilainya dihitung dari kertas kerja,
  // bukan diketik manual, agar tak pernah beda dengan RAB terlampir.
  const bagi = sumberDana === "RM_BLU" ? biayaPerSumber(kelompokAnak(rows), komponenId) : null;
  const rincianDana =
    bagi && (bagi.rm > 0 || bagi.blu > 0)
      ? `, terdiri dari DIPA RM sebesar Rp ${fmtRupiah(bagi.rm)} & DIPA BLU sebesar Rp ${fmtRupiah(bagi.blu)}`
      : "";
  // Penempatan tanda tangan: kiri = peran "Mengetahui", kanan = "KPA".
  // Bila peran belum diisi, pakai dua penandatangan pertama.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const byPeran = (p: string) => ttd.find((x: any) => String(x?.peran || "").trim().toLowerCase() === p);
  const t1 = byPeran("mengetahui") ?? ttd[0] ?? {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t2 = byPeran("kpa") ?? ttd.find((x: any) => x !== t1) ?? ttd[1] ?? {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const satker: any = u?.satker ?? {};
  const unit = satker?.unit ?? {};
  const kem = unit?.kem ?? {};
  const kompNama = komp?.uraian ?? "";
  // Cocokkan KODE TOR ke komponen: normalisasi dulu; bila belum ketemu, coba
  // salah satu memuat yang lain (menangani sufiks "(BST)" / prefiks kode).
  const kompKey = normKomp(kompNama);
  let t = kompKey ? tor.find((x) => normKomp(x.komponen) === kompKey) : undefined;
  if (!t && kompKey.length >= 5) {
    t = tor.find((x) => {
      const k = normKomp(x.komponen);
      return k.length >= 5 && (k.includes(kompKey) || kompKey.includes(k));
    });
  }

  const KL = kem?.nama || "Kementerian";
  // Utamakan dari kertas kerja (node pohon); fallback ke join usulan_anggaran.
  const program =
    programNode && programNode.level === "PROGRAM"
      ? `${programNode.uraian ?? ""}${programNode.kode ? ` (${programNode.kode})` : ""}`.trim()
      : u?.program
        ? `${u.program.nama_program} (${u.program.kode_program})`
        : "";
  const kegiatan =
    kegiatanNode && kegiatanNode.level === "KEGIATAN"
      ? `${kegiatanNode.uraian ?? ""}${kegiatanNode.kode ? ` (${kegiatanNode.kode})` : ""}`.trim()
      : u?.kegiatan
        ? `${u.kegiatan.nama_kegiatan} (${u.kegiatan.kode_kegiatan})`
        : "";
  const tahun = String(u?.tahun_anggaran ?? "");
  // Tahun pada COVER ("Kota, TAHUN") = tahun DISUSUN, BUKAN tahun pagu/anggaran.
  // Diambil dari tanggal pengaturan RAB (Referensi → Tempat & Tgl) bila diisi,
  // selain itu tahun berjalan. Prosedur ini memastikan tahun cover tak lagi
  // keliru mengikuti tahun pagu.
  const tahunSusun = String(
    pgr?.tanggal
      ? new Date(pgr.tanggal + "T00:00:00").getFullYear()
      : new Date().getFullYear(),
  );
  // Cover: kode mulai dari Kegiatan → kegiatan.KRO.RO.komponen.
  const kodeKomp = joinKode([
    kegiatanNode?.kode || u?.kegiatan?.kode_kegiatan,
    kro?.kode,
    ro?.kode,
    komp?.kode,
  ]);
  // Biaya: sertakan program di depan → program.kegiatan.KRO.RO.komponen.
  const kodeProgKomp = joinKode([programNode?.kode || u?.program?.kode_program, kodeKomp]);

  const tokens: Partial<TorTokens> = {
    KRO_UP: (kro?.uraian || "").toUpperCase(),
    RO_UP: (ro?.uraian || "").toUpperCase(),
    KOMP_UP: kompNama.toUpperCase(),
    KODE_FULL: kodeKomp,
    TAHUN: tahun,
    SATKER_UP: (satker?.nama_satker || "").toUpperCase(),
    ESELON1_UP: eselon1Only(t?.unit_eselon || unit?.nama || "").toUpperCase(),
    KL_UP: KL.toUpperCase(),
    TEMPAT_TAHUN: `${cityName(satker?.lokus || "").toUpperCase() || "…"}, ${tahunSusun}`,
    KL,
    UNIT_ESELON: t?.unit_eselon || identitas?.unit_eselon || unit?.nama || "",
    PROGRAM: program,
    SASARAN_PROG: t?.sasaran_program || identitas?.sasaran_program || "",
    IND_PROG: t?.indikator_kinerja_program || identitas?.indikator_kinerja_program || "",
    KEGIATAN: kegiatan,
    SASARAN_KEG: t?.sasaran_kegiatan || identitas?.sasaran_kegiatan || "",
    IND_KEG: t?.indikator_kinerja_kegiatan || identitas?.indikator_kinerja_kegiatan || "",
    KRO_ROW: kro ? `${kro.uraian} (${kro.kode})` : "",
    IND_KRO: t?.indikator_kro || identitas?.indikator_kro || "",
    RO_ROW: ro ? `${ro.uraian} (${ro.kode})` : "",
    IND_RO: t?.indikator_ro || identitas?.indikator_ro || "",
    VOL_RO: volRO(volRoNum),
    SATUAN_RO: ro?.satuan || komp?.satuan || "",
    KOMP: kompNama,
    VOL_KOMP: volKomp(Number(komp?.volume || 0), komp?.satuan || ""),
    TOTAL: fmtRupiah(totalKomp),
    TERBILANG: totalKomp ? titleCase(terbilang(Math.round(totalKomp))) : "",
    SUMBER_DANA: labelSumberDana(sumberDana),
    RINCIAN_DANA: rincianDana,
    TEMPAT_TGL_TTD: fmtTempatTgl(cityName(pgr?.kota || satker?.lokus || ""), pgr?.tanggal ?? null),
    TTD1_JABATAN: t1.jabatan || "",
    TTD1_NAMA: t1.nama || "",
    TTD1_NIP: t1.nip || "",
    TTD2_JABATAN: t2.jabatan || "",
    TTD2_NAMA: t2.nama || "",
    TTD2_NIP: t2.nip || "",
  };

  // Nama file: TOR_<kode>_<nama>, mis. TOR_3996_DCB_011_051_Basic_Safety_Training_BST.
  // Namanya ikut karena satu kode bisa dipakai beberapa komponen.
  const filename = `TOR_${`${kodeKomp || komp?.kode || "komponen"} ${kompNama}`
    .replace(/[^A-Za-z0-9]+/g, "_")
    .slice(0, 110)
    .replace(/^_+|_+$/g, "")}.docx`;

  // Rincian RAB Bagian E: per sub-komponen (fallback: komponen itu sendiri).
  const baseKode = kodeProgKomp;
  const subs = rows
    .filter((r) => r.level === "SUB_KOMPONEN" && r.parent_id === komponenId)
    .sort((a, b) => compareKodeHuruf(a.kode || "", b.kode || ""));
  const rab: RabRow[] = subs.length
    ? subs.map((s) => ({
        kode: baseKode + (s.kode || ""),
        uraian: s.uraian || "",
        nominal: fmtRupiah(Number(s.jumlah || 0)),
      }))
    : komp
      ? [{ kode: baseKode, uraian: komp.uraian || "", nominal: fmtRupiah(totalKomp) }]
      : [];

  // Isi penanda pada narasi: angka dari kertas kerja, sebutan kampus dari Profil Kampus.
  const nilai = {
    ...nilaiProfil(lengkapiProfil(satker?.profil_tor, satker?.nama_satker ?? "")),
    TAHUN: tahun,
    VOLUME: tokens.VOL_KOMP ?? "",
    SUMBER_DANA: NAMA_SUMBER_DANA[sumberDana],
  };

  return { tokens, logo: satker?.logo_tor ?? null, filename, rab, narasi: isiPenandaNarasi(narasi, nilai), tahapan: tahapan.map((t) => ({ ...t, nama: isiPenanda(t.nama, nilai) })), kosong: bagianKosong(narasi) };
}
