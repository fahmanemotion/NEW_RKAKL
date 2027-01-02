import { requireUser } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase-server";
import {
  MonitoringClient,
  type MonUsulanInput,
} from "@/components/monitoring/monitoring-client";

// Tanpa <Suspense>: datanya ringan (±10 ms), sedangkan React menahan pergantian kerangka → isi
// sedikitnya 300 ms. Selama menunggu server, ikon menu & bilah atas sudah memberi tanda.
export default async function MonitoringPage() {
  const sb = (await createServerSupabase()) as unknown as {
    from: (t: string) => any;
  };

  const [, { data }] = await Promise.all([
    requireUser(),
    sb
      .from("usulan_anggaran")
      .select(
        "id, tahun_anggaran, tahap_pagu, status, total_anggaran, satker:master_satker!satker_id(id, nama_satker, kode_satker)",
      )
      .order("tahun_anggaran", { ascending: false }),
  ]);

  const usulan: MonUsulanInput[] = (data ?? []).map(
    (u: {
      id: string;
      tahun_anggaran: number;
      tahap_pagu: string | null;
      status: string;
      total_anggaran: number | null;
      satker: {
        id?: string;
        nama_satker?: string;
        kode_satker?: string;
      } | null;
    }) => ({
      id: u.id,
      tahun: u.tahun_anggaran,
      tahap: u.tahap_pagu ?? "KEBUTUHAN",
      status: u.status,
      total: u.total_anggaran ?? 0,
      satkerId: u.satker?.id ?? "?",
      satkerNama: u.satker?.nama_satker ?? "Satker",
      satkerKode: u.satker?.kode_satker ?? "",
    }),
  );

  return <MonitoringClient usulan={usulan} />;
}
