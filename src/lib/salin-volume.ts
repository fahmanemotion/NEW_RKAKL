// SIPPT — salin volume & satuan komponen dari tahap/tahun lain.
// Hanya mengisi yang masih kosong. Murni & dapat diuji di Node.
import { kodePenuh, normKomp } from "./tor-cocok.ts";
import { TAHAP_ORDER, type TahapPagu } from "./tahap-pagu.ts";

export interface BarisVolume {
  id: string;
  parent_id: string | null;
  level: string;
  kode: string | null;
  uraian: string | null;
  volume: number | null;
  satuan: string | null;
}

export interface UsulanTahap {
  id: string;
  tahun: number;
  tahap: string;
}

export interface IsianVolume {
  id: string;
  kode: string;
  uraian: string;
  volume: number;
  satuan: string | null;
  /** Hal yang perlu diperiksa pengguna; terisi = tidak dicentang otomatis. */
  catatan: string | null;
}
export interface IsianSatuan {
  id: string;
  satuan: string;
}
export interface RencanaSalin {
  komponen: IsianVolume[];
  /** Satuan RO & KRO yang masih kosong (volumenya dihitung otomatis). */
  satuanInduk: IsianSatuan[];
  /** Komponen kosong yang di sumber pun tidak ada volumenya. */
  tanpaSumber: { id: string; kode: string; uraian: string }[];
}

const isi = (s: string | null | undefined) => (s ?? "").trim();
const rapat = (s: string | null) => normKomp(s ?? "").replace(/ /g, "");
const TERUKUR = ["KOMPONEN", "RO", "KRO"];
export const volumeKosong = (r: Pick<BarisVolume, "level" | "volume">) => r.level === "KOMPONEN" && !(Number(r.volume) > 0);

/** Kode lengkap & KRO induk setiap KRO, RO, dan Komponen. */
function petakan(rows: BarisVolume[]) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rows
    .filter((r) => TERUKUR.includes(r.level))
    .map((r) => {
      const kode: Record<string, string> = {};
      let kro = "";
      for (let n: BarisVolume | undefined = r; n; n = n.parent_id ? byId.get(n.parent_id) : undefined) {
        kode[n.level] = isi(n.kode);
        if (n.level === "KRO") kro = n.id;
      }
      return { r, kro, kode: kodePenuh(kode.KEGIATAN ?? "", kode.KRO ?? "", kode.RO ?? "", kode.KOMPONEN ?? "") };
    });
}

/** Susun isian untuk baris kosong di bawah KRO `kroBoleh`, dicocokkan lewat kode lengkap. */
export function susunSalinan(tujuan: BarisVolume[], sumber: BarisVolume[], kroBoleh: Set<string>): RencanaSalin {
  const dari = new Map<string, BarisVolume[]>();
  for (const s of petakan(sumber)) {
    if (s.r.level === "KOMPONEN" ? volumeKosong(s.r) : !isi(s.r.satuan)) continue;
    const kunci = `${s.r.level}|${s.kode}`;
    dari.set(kunci, [...(dari.get(kunci) ?? []), s.r]);
  }

  const hasil: RencanaSalin = { komponen: [], satuanInduk: [], tanpaSumber: [] };
  for (const { r, kro, kode } of petakan(tujuan)) {
    if (!kroBoleh.has(kro)) continue;
    const calon = dari.get(`${r.level}|${kode}`) ?? [];
    if (r.level !== "KOMPONEN") {
      if (!isi(r.satuan) && calon[0]) hasil.satuanInduk.push({ id: r.id, satuan: isi(calon[0].satuan) });
      continue;
    }
    if (!volumeKosong(r)) continue;
    const uraian = isi(r.uraian);
    const senama = calon.find((c) => rapat(c.uraian) === rapat(uraian));
    const c = senama ?? calon[0];
    if (!c) {
      hasil.tanpaSumber.push({ id: r.id, kode, uraian });
      continue;
    }
    const lama = isi(r.satuan), baru = isi(c.satuan);
    const catatan = !senama
      ? `Nama di sumber berbeda: ${isi(c.uraian)}`
      : lama && baru && lama.toLowerCase() !== baru.toLowerCase()
        ? `Satuan akan berubah dari ${lama} menjadi ${baru}`
        : null;
    hasil.komponen.push({ id: r.id, kode, uraian, volume: Number(c.volume), satuan: baru || lama || null, catatan });
  }
  const urut = (a: { kode: string }, b: { kode: string }) => a.kode.localeCompare(b.kode, "id", { numeric: true });
  hasil.komponen.sort(urut);
  hasil.tanpaSumber.sort(urut);
  return hasil;
}

/** Jarak dua usulan dalam hitungan tahap (4 tahap = 1 tahun). */
function jarak(a: UsulanTahap, b: UsulanTahap): number {
  const ke = (u: UsulanTahap) => u.tahun * TAHAP_ORDER.length + TAHAP_ORDER.indexOf(u.tahap as TahapPagu);
  return Math.abs(ke(a) - ke(b));
}

/** Sumber yang mengisi paling banyak di depan; bila sama, tahap yang paling dekat. */
export function urutkanSumber<T extends UsulanTahap & { terisi: number }>(tujuan: UsulanTahap, sumber: T[]): T[] {
  return [...sumber].sort((a, b) => b.terisi - a.terisi || jarak(a, tujuan) - jarak(b, tujuan));
}
