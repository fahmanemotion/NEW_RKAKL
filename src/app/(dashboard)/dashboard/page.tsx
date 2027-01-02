import { requireUser } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase-server";
import {
  DashboardClient,
  type UsulanRingkas,
} from "@/components/dashboard/dashboard-client";

// Tanpa <Suspense>: datanya ringan (±10 ms), sedangkan React menahan pergantian kerangka → isi
// sedikitnya 300 ms. Selama menunggu server, ikon menu & bilah atas sudah memberi tanda.
export default async function DashboardPage() {
  const sb = (await createServerSupabase()) as unknown as {
    from: (t: string) => any;
  };

  const [user, { data }] = await Promise.all([
    requireUser(),
    sb
      .from("usulan_anggaran")
      .select("id, tahun_anggaran, tahap_pagu, status, total_anggaran")
      .order("tahun_anggaran", { ascending: false }),
  ]);

  const usulanList: UsulanRingkas[] = (data ?? []).map(
    (u: {
      id: string;
      tahun_anggaran: number;
      tahap_pagu: string | null;
      status: string;
      total_anggaran: number | null;
    }) => ({
      id: u.id,
      tahun: u.tahun_anggaran,
      tahap: u.tahap_pagu ?? "KEBUTUHAN",
      status: u.status,
      total: Number(u.total_anggaran) || 0,
    }),
  );

  return (
    <DashboardClient
      usulanList={usulanList}
      satkerNama={user.satker_nama ?? "Satker"}
    />
  );
}
