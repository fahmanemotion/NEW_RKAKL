"use client";
// SIRANGGA — pemuatan struktur usulan untuk semua menu (lihat struktur-simpanan.ts).
import * as React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";
import { fetchAllStruktur } from "@/lib/fetch-struktur";
import { buatSimpanan, type JawabanVersi } from "@/lib/struktur-simpanan";
import type { UsulanStruktur } from "@/types/database";

// Database yang belum dipasangi migrasi 20270102_kecepatan.sql tetap dilayani cara lama.
let tanpaFungsi = false;

const simpanan = buatSimpanan<UsulanStruktur>(async (id, versi) => {
  const sb = createClient() as unknown as SupabaseClient;
  if (!tanpaFungsi) {
    const { data, error } = await sb.rpc("muat_struktur", { p_usulan: id, p_versi: versi });
    if (!error) return data as JawabanVersi<UsulanStruktur>;
    if (error.code !== "PGRST202") throw error;
    tanpaFungsi = true;
  }
  return { versi: null, baris: await fetchAllStruktur(sb, id) };
});

/** Struktur terkini dari database. Dipakai setelah menulis, atau sebelum membuat dokumen. */
export const muatStruktur = simpanan.muat;
/** Sama, tetapi berbagi unduhan dengan pembaca lain yang meminta bersamaan. */
export const muatStrukturBersama = simpanan.muatBersama;
/** Salinan di memori (bisa tertinggal dari database), atau undefined. */
export const strukturTersimpan = simpanan.tersimpan;
/** Unduh lebih awal, mis. saat tautan usulan mulai ditekan. */
export const siapkanStruktur = (id: string) => void muatStrukturBersama(id).catch(() => {});

const KOSONG: UsulanStruktur[] = [];
interface Keadaan {
  id: string | null;
  rows: UsulanStruktur[];
  loading: boolean;
  /** true = sudah dicocokkan dengan database. Sebelum itu jangan membuat dokumen. */
  cocok: boolean;
  galat: string | null;
}
function awal(id: string | null): Keadaan {
  const ada = id ? strukturTersimpan(id) : undefined;
  return { id, rows: ada ?? KOSONG, loading: !!id && !ada, cocok: !id, galat: null };
}

/**
 * Struktur usulan terpilih untuk halaman baca (Dashboard, Review, Laporan). Yang tersimpan
 * tampil seketika, lalu dicocokkan dengan database. `usulan` baru (mis. setelah
 * router.refresh) memicu pencocokan ulang walau id-nya sama.
 */
export function useStruktur(usulan: { id: string } | null): Keadaan {
  const id = usulan?.id ?? null;
  const [s, setS] = React.useState(() => awal(id));
  // Usulan berganti → disetel saat render, agar angka usulan lama tidak sempat tampil.
  const kini = s.id === id ? s : awal(id);
  if (kini !== s) setS(kini);

  React.useEffect(() => {
    if (!usulan) return;
    let alive = true;
    setS((x) => (x.cocok ? { ...x, cocok: false } : x));
    muatStrukturBersama(usulan.id)
      .then((rows) => alive && setS({ id: usulan.id, rows, loading: false, cocok: true, galat: null }))
      .catch((e: { message?: string }) => {
        if (!alive) return;
        console.error("Gagal memuat struktur usulan:", e);
        setS({ id: usulan.id, rows: KOSONG, loading: false, cocok: true,
          galat: e?.message ?? "Gagal memuat data usulan. Coba muat ulang halaman." });
      });
    return () => { alive = false; };
  }, [usulan]);
  return kini;
}
