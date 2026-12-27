// SIPPT — data pelengkap POK dari Supabase (dipanggil di browser saat unduh):
// identitas kop, penanda tangan KPA, tempat & tanggal, dan jenis komponen.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";
import { labelKppn, LOKUS_BAWAAN } from "@/lib/constants";
import type { UsulanStruktur } from "@/types/database";
import type { PokIdentitas, PokOpsi } from "@/lib/pok";

interface UsulanKop {
  tahun_anggaran: number;
  satker: {
    kode_satker: string; nama_satker: string; kppn: string | null; lokus: string | null;
    unit: { kode: string; nama: string; kem: { kode: string; nama: string } | null } | null;
  } | null;
}
interface Pejabat {
  nama: string; jabatan: string | null; pangkat_golongan: string | null;
  nip: string | null; peran: string | null;
}

export async function ambilDataPok(
  usulanId: string,
  rows: UsulanStruktur[],
): Promise<{ identitas: PokIdentitas; opsi: PokOpsi }> {
  const sb = createClient() as unknown as SupabaseClient;
  const [usulan, pejabat, pengaturan, komponen] = await Promise.all([
    sb
      .from("usulan_anggaran")
      .select(
        `tahun_anggaran, satker:master_satker!satker_id ( kode_satker, nama_satker, kppn, lokus,
          unit:master_unit_eselon1!unit_id ( kode, nama,
            kem:master_kementerian!kementerian_id ( kode, nama ) ) )`,
      )
      .eq("id", usulanId)
      .single(),
    sb.from("master_penandatangan").select("nama, jabatan, pangkat_golongan, nip, peran").order("nama"),
    sb.from("pengaturan_rab").select("kota, tanggal").eq("id", 1).maybeSingle(),
    sb.from("master_komponen").select("id, jenis").not("jenis", "is", null),
  ]);
  for (const r of [usulan, pejabat, pengaturan, komponen]) if (r.error) throw r.error;

  const u = usulan.data as unknown as UsulanKop;
  const satker = u.satker;
  const unit = satker?.unit;
  const daftar = (pejabat.data ?? []) as Pejabat[];
  const kpa =
    daftar.find((p) => p.peran?.trim().toLowerCase() === "kpa") ??
    daftar.find((p) => /kuasa pengguna anggaran/i.test(p.jabatan ?? "")) ??
    null;
  const tanggal = pengaturan.data?.tanggal as string | null | undefined;

  const jenis = new Map(
    ((komponen.data ?? []) as { id: string; jenis: string | null }[]).map((k) => [k.id, k.jenis]),
  );
  const jenisKomponen = new Map<string, string | null>();
  for (const r of rows) {
    if (r.level === "KOMPONEN" && r.referensi_id) {
      jenisKomponen.set(r.id, jenis.get(r.referensi_id) ?? null);
    }
  }

  return {
    identitas: {
      tahun: u.tahun_anggaran,
      kementerianKode: unit?.kem?.kode ?? "",
      kementerianNama: unit?.kem?.nama ?? "",
      unitKode: unit?.kode ?? "",
      unitNama: unit?.nama ?? "",
      satkerKode: satker?.kode_satker ?? "",
      satkerNama: satker?.nama_satker ?? "",
      kota: (pengaturan.data?.kota as string | undefined) || "Makassar",
      tanggal: tanggal ? new Date(`${tanggal}T00:00:00`) : new Date(),
      pejabat: kpa && { nama: kpa.nama, pangkat: kpa.pangkat_golongan ?? "", nip: kpa.nip ?? "" },
    },
    opsi: {
      lokus: satker?.lokus || LOKUS_BAWAAN,
      kppn: labelKppn(satker?.kppn),
      jenisKomponen,
    },
  };
}
