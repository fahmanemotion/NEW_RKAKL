import { requireUser } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase-server";
import { PenggunaClient } from "@/components/pengguna/pengguna-client";
import { listUsersAction } from "./actions";

// Tanpa <Suspense>: datanya ringan (±10 ms), sedangkan React menahan pergantian kerangka → isi
// sedikitnya 300 ms. Selama menunggu server, ikon menu & bilah atas sudah memberi tanda.
export default async function PenggunaPage() {
  const user = await requireUser();
  const isAdmin = user.role === "Administrator";

  // Kegagalan daftar pengguna datang sebagai { ok: false }, jadi tidak merusak halaman.
  const daftarAwal = isAdmin ? listUsersAction() : null;
  let roles: { id: string; nama: string; deskripsi: string | null }[] = [];
  let satkers: { id: string; nama_satker: string; kode_satker: string }[] = [];
  try {
    const sb = (await createServerSupabase()) as unknown as {
      from: (t: string) => any;
    };
    const [r, s] = await Promise.all([
      sb.from("roles").select("id, nama, deskripsi").order("nama"),
      sb
        .from("master_satker")
        .select("id, nama_satker, kode_satker")
        .order("nama_satker"),
    ]);
    roles = (r.data ?? []) as typeof roles;
    satkers = (s.data ?? []) as typeof satkers;
  } catch {
    // biarkan kosong; klien tetap dapat memuat ulang
  }

  return (
    <PenggunaClient
      isAdmin={isAdmin}
      daftarAwal={await daftarAwal}
      currentUser={{
        id: user.id,
        nama: user.nama ?? "",
        email: user.email ?? "",
        role: user.role ?? "",
      }}
      roles={roles}
      satkers={satkers}
    />
  );
}
