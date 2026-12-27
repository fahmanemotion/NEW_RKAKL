// SIPPT — muat & simpan isi TOR per komponen: narasi bagian, matriks tahapan,
// dan pilihan sumber dana. Dipakai oleh form editor isi TOR.
import { createClient } from "@/lib/supabase";
import { normSumberDana, type SumberDana } from "./sumber-dana";
import { TOR_SECTIONS } from "./tor-ai-sections";
import { cocokkanBank, kunciBank, type CaraCocok, type IndeksBank } from "./tor-cocok";
import { kembalikanPenanda, lengkapiProfil, type ProfilKampus } from "./tor-profil";
import { bagianKosong, gabungNarasi, perluDiperiksa, type CatatanTor, type HasilBankTor, type IdentitasTor } from "./tor-bank";

export interface TorTahapanRow {
  nama: string;
  bulan_mulai: number;
  bulan_selesai: number;
}

export interface TorIsi {
  narasi: Record<string, string>; // section_id -> teks
  tahapan: TorTahapanRow[];
  sumberDana: SumberDana;
}

/** Tahapan awal saat komponen belum pernah diisi (bisa diubah pengguna). */
export const DEFAULT_TAHAPAN: TorTahapanRow[] = [
  { nama: "Persiapan", bulan_mulai: 1, bulan_selesai: 2 },
  { nama: "Pelaksanaan", bulan_mulai: 3, bulan_selesai: 5 },
  { nama: "Evaluasi dan Pelaporan", bulan_mulai: 6, bulan_selesai: 6 },
];

// Tabel tor_* belum ada di tipe Database bawaan → pakai klien longgar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = (): any => createClient();

/** Muat isi TOR tersimpan untuk satu komponen. */
export async function loadTorIsi(usulanId: string, komponenId: string): Promise<TorIsi> {
  const [{ data: n }, { data: t }, { data: o }] = await Promise.all([
    sb().from("tor_narasi").select("section_id, teks").eq("usulan_id", usulanId).eq("komponen_id", komponenId),
    sb()
      .from("tor_tahapan")
      .select("nama, urutan, bulan_mulai, bulan_selesai")
      .eq("usulan_id", usulanId)
      .eq("komponen_id", komponenId)
      .order("urutan"),
    sb()
      .from("tor_komponen_opsi")
      .select("sumber_dana")
      .eq("usulan_id", usulanId)
      .eq("komponen_id", komponenId)
      .maybeSingle(),
  ]);
  const narasi: Record<string, string> = {};
  for (const r of (n ?? []) as { section_id: string; teks: string }[]) narasi[r.section_id] = r.teks ?? "";
  const tahapan = ((t ?? []) as TorTahapanRow[]).map((r) => ({
    nama: r.nama,
    bulan_mulai: Number(r.bulan_mulai) || 1,
    bulan_selesai: Number(r.bulan_selesai) || 1,
  }));
  return {
    narasi,
    tahapan: tahapan.length ? tahapan : DEFAULT_TAHAPAN.map((x) => ({ ...x })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    sumberDana: normSumberDana((o as any)?.sumber_dana),
  };
}

/** Simpan isi TOR untuk satu komponen (ganti-total). Yang baru ditulis lebih dulu, baru
 *  sisa lama dibuang, sehingga koneksi putus di tengah tidak menghilangkan tulisan. */
export async function saveTorIsi(usulanId: string, komponenId: string, isi: TorIsi): Promise<void> {
  const c = sb();
  const key = { usulan_id: usulanId, komponen_id: komponenId };

  // 1) Narasi
  const updated_at = new Date().toISOString();
  const narasiRows = TOR_SECTIONS.map((s) => ({
    ...key,
    section_id: s.id,
    teks: (isi.narasi[s.id] ?? "").trim(),
    updated_at,
  })).filter((r) => r.teks.length > 0);
  if (narasiRows.length) {
    const insN = await c.from("tor_narasi").upsert(narasiRows, { onConflict: "usulan_id,komponen_id,section_id" });
    if (insN.error) throw insN.error;
  }
  let delN = c.from("tor_narasi").delete().match(key);
  if (narasiRows.length) delN = delN.not("section_id", "in", `(${narasiRows.map((r) => r.section_id).join()})`);
  const hapusN = await delN;
  if (hapusN.error) throw hapusN.error;

  // 2) Tahapan matriks
  const lama = await c.from("tor_tahapan").select("id").match(key);
  if (lama.error) throw lama.error;
  const tahapanRows = isi.tahapan
    .filter((t) => t.nama.trim())
    .map((t, i) => ({
      ...key,
      nama: t.nama.trim(),
      urutan: i,
      bulan_mulai: clampBulan(t.bulan_mulai),
      bulan_selesai: clampBulan(Math.max(t.bulan_selesai, t.bulan_mulai)),
    }));
  if (tahapanRows.length) {
    const insT = await c.from("tor_tahapan").insert(tahapanRows);
    if (insT.error) throw insT.error;
  }
  const idLama = ((lama.data ?? []) as { id: string }[]).map((r) => r.id);
  if (idLama.length) {
    const delT = await c.from("tor_tahapan").delete().in("id", idLama);
    if (delT.error) throw delT.error;
  }

  // 3) Opsi sumber dana: upsert.
  const upO = await c
    .from("tor_komponen_opsi")
    .upsert({ ...key, sumber_dana: normSumberDana(isi.sumberDana) }, { onConflict: "usulan_id,komponen_id" });
  if (upO.error) throw upO.error;
}

function clampBulan(n: number): number {
  const v = Math.round(Number(n) || 1);
  return Math.min(12, Math.max(1, v));
}

/* ── Pustaka narasi TOR (dipakai ulang lintas usulan/tahun & kampus) ───────────
 * Sumbernya BANK TOR seragam BPSDM (impor .docx) dan narasi yang ditulis sendiri.
 * Dicocokkan lewat KODE komponen dulu, baru namanya (lihat tor-cocok.ts).
 * Teks pustaka NETRAL: sebutan kampus, tahun, dan volume berupa penanda.
 * ──────────────────────────────────────────────────────────────────────────── */

const TABEL = "tor_isi_template";
export type StatusPustaka = "siap" | "periksa";

export interface IndeksPustaka extends IndeksBank {
  status: StatusPustaka;
  /** Nama berkas asal; null bila ditulis sendiri. */
  sumber: string | null;
}
export interface TorTemplateRow extends IndeksPustaka {
  isi: TorIsi;
  catatan: CatatanTor[];
  identitas: IdentitasTor | null;
  updated_at: string;
}

const normStatus = (v: unknown): StatusPustaka => (v === "periksa" ? "periksa" : "siap");

/** Bentuk ulang jsonb `data` menjadi TorIsi yang utuh (tahan data lama/kosong). */
function toTorIsi(raw: unknown): TorIsi {
  const d = (raw ?? {}) as Partial<TorIsi>;
  return {
    narasi: d.narasi ?? {},
    tahapan: (d.tahapan ?? []) as TorTahapanRow[],
    sumberDana: normSumberDana(d.sumberDana),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toBaris(r: any): TorTemplateRow {
  return {
    komponen_key: String(r.komponen_key),
    komponen_nama: String(r.komponen_nama ?? ""),
    kode: r.kode ?? null,
    status: normStatus(r.status),
    sumber: r.sumber ?? null,
    catatan: Array.isArray(r.catatan) ? r.catatan : [],
    identitas: r.data?.identitas ?? null,
    isi: toTorIsi(r.data),
    updated_at: String(r.updated_at ?? ""),
  };
}

/** Daftar ringkas pustaka (tanpa teks) untuk mencocokkan komponen. */
export async function listIndeksPustaka(): Promise<IndeksPustaka[]> {
  const [{ data, error }, { data: lama, error: galatLama }] = await Promise.all([
    sb().from(TABEL).select("komponen_key, komponen_nama, kode, status, sumber"),
    // Naskah versi lama (tanpa kode) selalu bertanda siap walau baru terisi sebagian.
    sb().from(TABEL).select("komponen_key, narasi:data->narasi").is("kode", null),
  ]);
  if (error ?? galatLama) throw error ?? galatLama;
  const belumLengkap = new Set(
    ((lama ?? []) as { komponen_key: string; narasi: Record<string, string> | null }[])
      .filter((r) => bagianKosong(r.narasi).length)
      .map((r) => r.komponen_key),
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => ({
    komponen_key: String(r.komponen_key),
    komponen_nama: String(r.komponen_nama ?? ""),
    kode: r.kode ?? null,
    status: belumLengkap.has(String(r.komponen_key)) ? "periksa" : normStatus(r.status),
    sumber: r.sumber ?? null,
  }));
}

/** Narasi pustaka untuk sebuah komponen (null bila tidak ada yang cocok). */
export async function loadTorTemplate(k: {
  kode: string;
  nama: string;
}): Promise<(TorTemplateRow & { cara: CaraCocok }) | null> {
  const cocok = cocokkanBank(await listIndeksPustaka(), k);
  const baris = cocok && (await ambilNaskah([cocok.baris.komponen_key])).get(cocok.baris.komponen_key);
  return baris ? { ...baris, cara: cocok.cara } : null;
}

/** Ambil isi beberapa naskah pustaka sekaligus, per kunci. */
export async function ambilNaskah(kunci: string[]): Promise<Map<string, TorTemplateRow>> {
  const unik = [...new Set(kunci)];
  const bagian: string[][] = [];
  for (let i = 0; i < unik.length; i += 30) bagian.push(unik.slice(i, i + 30)); // jaga panjang URL
  const hasil = await Promise.all(bagian.map((b) => sb().from(TABEL).select("*").in("komponen_key", b)));
  const peta = new Map<string, TorTemplateRow>();
  for (const { data, error } of hasil) {
    if (error) throw error;
    for (const r of (data ?? []) as unknown[]) {
      const baris = toBaris(r);
      if (!baris.isi.tahapan.length) baris.isi.tahapan = DEFAULT_TAHAPAN.map((x) => ({ ...x }));
      peta.set(baris.komponen_key, baris);
    }
  }
  return peta;
}

/** Daftar seluruh pustaka beserta isinya, urut kode lalu nama. */
export async function listTorTemplates(): Promise<TorTemplateRow[]> {
  const { data, error } = await sb().from(TABEL).select("*").order("kode", { nullsFirst: false }).order("komponen_nama");
  if (error) throw error;
  return ((data ?? []) as unknown[]).map(toBaris);
}

/** Simpan/perbarui satu naskah pustaka. `kunci` diisi saat mengedit baris yang ada. */
export async function saveTorTemplate(t: {
  kunci?: string;
  kode?: string | null;
  nama: string;
  isi: TorIsi;
  identitas?: IdentitasTor | null;
  status?: StatusPustaka;
}): Promise<void> {
  const nama = (t.nama || "").trim();
  const kode = (t.kode ?? "").trim() || null;
  const kunci = t.kunci || kunciBank(kode, nama);
  if (!kunci) throw new Error("Nama komponen wajib diisi.");
  const { error } = await sb()
    .from(TABEL)
    .upsert(
      {
        komponen_key: kunci,
        komponen_nama: nama,
        kode,
        // Naskah yang belum lengkap tidak boleh dianggap siap pakai.
        status: bagianKosong(t.isi.narasi).length ? "periksa" : (t.status ?? "siap"),
        ...(t.status === "periksa" ? {} : { catatan: [] }),
        data: {
          narasi: t.isi.narasi,
          tahapan: t.isi.tahapan.filter((x) => x.nama.trim()),
          sumberDana: normSumberDana(t.isi.sumberDana),
          ...(t.identitas ? { identitas: t.identitas } : {}),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "komponen_key" },
    );
  if (error) throw error;
}

/** Hapus satu naskah pustaka. */
export async function deleteTorTemplate(komponenKey: string): Promise<void> {
  const { error } = await sb().from(TABEL).delete().eq("komponen_key", komponenKey);
  if (error) throw error;
}

/** Simpan hasil impor bank TOR (sudah ditinjau pengguna) secara bertahap. */
export async function simpanBankTor(
  daftar: { hasil: HasilBankTor; sumber: string }[],
  onMaju?: (selesai: number) => void,
): Promise<void> {
  const now = new Date().toISOString();
  const baris = daftar.map(({ hasil: h, sumber }) => ({
    komponen_key: kunciBank(h.kode, h.nama),
    komponen_nama: h.nama,
    kode: h.kode || null,
    sumber,
    status: perluDiperiksa(h.catatan) ? "periksa" : "siap",
    catatan: h.catatan,
    data: { narasi: h.narasi, tahapan: h.tahapan, sumberDana: h.sumberDana, identitas: h.identitas },
    updated_at: now,
  }));
  for (let i = 0; i < baris.length; i += 20) {
    const { error } = await sb().from(TABEL).upsert(baris.slice(i, i + 20), { onConflict: "komponen_key" });
    if (error) throw error;
    onMaju?.(Math.min(i + 20, baris.length));
  }
}

/** Naikkan SELURUH narasi usulan ini ke pustaka (hanya komponen yang berisi). */
export async function saveTorTemplateForUsulan(
  usulanId: string,
  komponen: { id: string; uraian: string; kodeLengkap: string }[],
): Promise<{ saved: number }> {
  const c = sb();
  const [{ data: n }, { data: t }, { data: o }, indeks, profil] = await Promise.all([
    c.from("tor_narasi").select("komponen_id, section_id, teks").eq("usulan_id", usulanId),
    c.from("tor_tahapan").select("komponen_id, nama, urutan, bulan_mulai, bulan_selesai").eq("usulan_id", usulanId).order("urutan"),
    c.from("tor_komponen_opsi").select("komponen_id, sumber_dana").eq("usulan_id", usulanId),
    listIndeksPustaka(),
    loadProfilUsulan(usulanId),
  ]);
  const narasiByKomp = new Map<string, Record<string, string>>();
  for (const r of (n ?? []) as { komponen_id: string; section_id: string; teks: string }[]) {
    if (!(r.teks && r.teks.trim())) continue;
    const m = narasiByKomp.get(r.komponen_id) ?? {};
    m[r.section_id] = kembalikanPenanda(r.teks, profil);
    narasiByKomp.set(r.komponen_id, m);
  }
  const tahapanByKomp = new Map<string, TorTahapanRow[]>();
  for (const r of (t ?? []) as (TorTahapanRow & { komponen_id: string })[]) {
    const arr = tahapanByKomp.get(r.komponen_id) ?? [];
    arr.push({ nama: kembalikanPenanda(r.nama, profil), bulan_mulai: Number(r.bulan_mulai) || 1, bulan_selesai: Number(r.bulan_selesai) || 1 });
    tahapanByKomp.set(r.komponen_id, arr);
  }
  const opsiByKomp = new Map<string, string>();
  for (const r of (o ?? []) as { komponen_id: string; sumber_dana: string }[]) opsiByKomp.set(r.komponen_id, r.sumber_dana || "RM");

  // Timpa hanya naskah yang KODEnya sama; selain itu buat baris baru.
  const kunciLama = new Map<string, string>();
  for (const k of komponen) {
    const cocok = narasiByKomp.has(k.id) ? cocokkanBank(indeks, { kode: k.kodeLengkap, nama: k.uraian }) : null;
    if (cocok?.cara === "kode") kunciLama.set(k.id, cocok.baris.komponen_key);
  }
  const pustaka = await ambilNaskah([...kunciLama.values()]);
  const rows = new Map<string, Record<string, unknown>>();
  const now = new Date().toISOString();
  for (const k of komponen) {
    const narasi = narasiByKomp.get(k.id);
    if (!narasi || Object.keys(narasi).length === 0) continue; // hanya komponen BERISI
    const ada = pustaka.get(kunciLama.get(k.id) ?? "");
    // Bagian yang tidak diisi pada usulan ini tetap memakai naskah lama, bukan terhapus.
    const lengkap = gabungNarasi(narasi, ada?.isi.narasi);
    const kunci = ada?.komponen_key ?? kunciBank(k.kodeLengkap, k.uraian);
    if (!kunci || rows.has(kunci)) continue; // dedup kunci dalam satu batch upsert
    rows.set(kunci, {
      komponen_key: kunci,
      komponen_nama: k.uraian,
      kode: k.kodeLengkap || null,
      sumber: ada?.sumber ?? null,
      status: bagianKosong(lengkap).length ? "periksa" : "siap",
      catatan: [],
      data: {
        narasi: lengkap,
        tahapan: tahapanByKomp.get(k.id) ?? ada?.isi.tahapan ?? [],
        sumberDana: normSumberDana(opsiByKomp.get(k.id)),
        ...(ada?.identitas ? { identitas: ada.identitas } : {}),
      },
      updated_at: now,
    });
  }
  if (rows.size) {
    const { error: e } = await c.from(TABEL).upsert([...rows.values()], { onConflict: "komponen_key" });
    if (e) throw e;
  }
  return { saved: rows.size };
}

/* ── Profil Kampus (isian penanda, per satker) ─────────────────────────────── */

export interface SatkerProfil {
  id: string;
  nama: string;
  /** true bila profil sudah pernah disimpan; false = masih bawaan aplikasi. */
  tersimpan: boolean;
  profil: ProfilKampus;
}

export async function listProfilSatker(): Promise<SatkerProfil[]> {
  const { data, error } = await sb().from("master_satker").select("id, nama_satker, profil_tor").order("nama_satker");
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => ({
    id: String(r.id),
    nama: String(r.nama_satker ?? ""),
    tersimpan: !!r.profil_tor,
    profil: lengkapiProfil(r.profil_tor, String(r.nama_satker ?? "")),
  }));
}

export async function loadProfilUsulan(usulanId: string): Promise<ProfilKampus> {
  const { data, error } = await sb()
    .from("usulan_anggaran")
    .select("satker:master_satker!satker_id ( nama_satker, profil_tor )")
    .eq("id", usulanId)
    .maybeSingle();
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = (data as any)?.satker;
  return lengkapiProfil(s?.profil_tor, s?.nama_satker ?? "");
}

export async function simpanProfilSatker(satkerId: string, profil: ProfilKampus): Promise<void> {
  const { data, error } = await sb().from("master_satker").update({ profil_tor: profil }).eq("id", satkerId).select("id");
  if (error) throw error;
  // RLS menolak diam-diam (0 baris) bila bukan Administrator.
  if (!data?.length) throw new Error("Hanya Administrator yang dapat mengubah Profil Kampus.");
}
