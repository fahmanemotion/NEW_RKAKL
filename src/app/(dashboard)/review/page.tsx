import { requireUser } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase-server";
import {
  ReviewClient,
  type ReviewUsulan,
} from "@/components/review/review-client";

// Tanpa <Suspense>: datanya ringan (±10 ms), sedangkan React menahan pergantian kerangka → isi
// sedikitnya 300 ms. Selama menunggu server, ikon menu & bilah atas sudah memberi tanda.
export default async function ReviewPage() {
  const sb = (await createServerSupabase()) as unknown as {
    from: (t: string) => any;
  };

  const [, { data }] = await Promise.all([
    requireUser(),
    sb
      .from("usulan_anggaran")
      .select(
        "id, tahun_anggaran, tahap_pagu, status, satker:master_satker!satker_id(nama_satker, kode_satker)",
      )
      .order("tahun_anggaran", { ascending: false }),
  ]);

  const usulanList: ReviewUsulan[] = (data ?? []).map(
    (u: {
      id: string;
      tahun_anggaran: number;
      tahap_pagu: string | null;
      status: string;
      satker: { nama_satker?: string; kode_satker?: string } | null;
    }) => ({
      id: u.id,
      tahun: u.tahun_anggaran,
      tahap: u.tahap_pagu ?? "KEBUTUHAN",
      status: u.status,
      satkerNama: u.satker?.nama_satker ?? "Satker",
      satkerKode: u.satker?.kode_satker ?? "",
    }),
  );

  return <ReviewClient usulanList={usulanList} />;
}
