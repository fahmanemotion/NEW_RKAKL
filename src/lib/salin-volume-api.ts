// SIPPT — baca sumber & simpan salinan volume (browser client, dijaga RLS).
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";
import type { BarisVolume, IsianSatuan, IsianVolume, UsulanTahap } from "@/lib/salin-volume";

const sb = (): SupabaseClient => createClient() as unknown as SupabaseClient;
const KOLOM = "id, parent_id, level, kode, uraian, volume, satuan";
const SERENTAK = 6;

export interface SumberVolume extends UsulanTahap {
  rows: BarisVolume[];
}

/** Usulan lain milik satker yang sama, beserta volume KRO/RO/Komponennya. */
export async function ambilSumberVolume(usulanId: string): Promise<{ tujuan: UsulanTahap; sumber: SumberVolume[] }> {
  const c = sb();
  const kolom = "id, satker_id, tahun_anggaran, tahap_pagu";
  const { data: t, error } = await c.from("usulan_anggaran").select(kolom).eq("id", usulanId).single();
  if (error) throw error;
  const { data: lain, error: e2 } = await c
    .from("usulan_anggaran")
    .select(kolom)
    .eq("satker_id", t.satker_id)
    .neq("id", usulanId);
  if (e2) throw e2;
  const ringkas = (u: { id: string; tahun_anggaran: number; tahap_pagu: string | null }): UsulanTahap => ({
    id: u.id,
    tahun: u.tahun_anggaran,
    tahap: u.tahap_pagu ?? "KEBUTUHAN",
  });
  const sumber = await Promise.all(
    (lain ?? []).map(async (u) => {
      const { data, error: e } = await c
        .from("usulan_struktur")
        .select(KOLOM)
        .eq("usulan_id", u.id)
        .in("level", ["KEGIATAN", "KRO", "RO", "KOMPONEN"]);
      if (e) throw e;
      return { ...ringkas(u), rows: (data ?? []) as BarisVolume[] };
    }),
  );
  return { tujuan: ringkas(t), sumber };
}

/**
 * Simpan isian. Syarat "masih kosong" ikut diperiksa database, sehingga volume
 * yang baru saja diketik pengguna lain tidak tertimpa. Mengembalikan jumlah
 * komponen yang benar-benar terisi.
 */
export async function simpanSalinanVolume(
  usulanId: string,
  komponen: IsianVolume[],
  satuanInduk: IsianSatuan[],
  onMaju: (selesai: number) => void,
): Promise<number> {
  const c = sb();
  const { data: u, error } = await c.from("usulan_anggaran").select("status").eq("id", usulanId).single();
  if (error) throw error;
  if (u.status === "Final") throw new Error("Usulan ini baru saja difinalkan, jadi volumenya tidak bisa diubah.");

  let terisi = 0;
  let selesai = 0;
  const kerja = [
    ...komponen.map((k) => async () => {
      const { data, error: e } = await c
        .from("usulan_struktur")
        .update({ volume: k.volume, satuan: k.satuan })
        .eq("id", k.id)
        .or("volume.is.null,volume.eq.0")
        .select("id");
      if (e) throw e;
      terisi += data?.length ?? 0;
    }),
    ...satuanInduk.map((s) => async () => {
      const { error: e } = await c
        .from("usulan_struktur")
        .update({ satuan: s.satuan })
        .eq("id", s.id)
        .or("satuan.is.null,satuan.eq.");
      if (e) throw e;
    }),
  ];
  const antrean = kerja[Symbol.iterator]();
  const pekerja = async () => {
    for (const k of antrean) {
      await k();
      onMaju(++selesai);
    }
  };
  await Promise.all(Array.from({ length: SERENTAK }, pekerja));
  return terisi;
}
