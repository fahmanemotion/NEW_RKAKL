// SIPPT — kunci KRO & izin pindah tangan. Semua aturan ditegakkan di database
// (lihat supabase/migrations/20261227_kro_klaim.sql); ini hanya pemanggilnya.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";
import type { StatusKro } from "@/lib/kro-izin";

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const sb = createClient() as unknown as SupabaseClient;
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Ambil KRO yang bebas; untuk yang dipakai orang lain, kirim permintaan izin. */
export const ambilKro = (usulan: string, kro: string[]) =>
  rpc<void>("kro_ambil", { p_usulan: usulan, p_kro: kro, p_minta: true });

/** Lepas KRO yang dibuka / batalkan permintaan izin milik sendiri. */
export const lepasKro = (usulan: string, kro: string[]) =>
  rpc<void>("kro_lepas", { p_usulan: usulan, p_kro: kro });

/** Setujui / tolak permintaan `peminta` atas KRO yang sedang saya buka. */
export const jawabKro = (
  usulan: string,
  peminta: string,
  kro: string[],
  setuju: boolean,
) =>
  rpc<void>("kro_jawab", {
    p_usulan: usulan,
    p_peminta: peminta,
    p_kro: kro,
    p_setuju: setuju,
  });

/** Tandai saya masih aktif, sekaligus ambil keadaan terkini. */
export const sinkronKro = (usulan: string, buka: string[], minta: string[]) =>
  rpc<StatusKro>("kro_sinkron", {
    p_usulan: usulan,
    p_buka: buka,
    p_minta: minta,
  });
