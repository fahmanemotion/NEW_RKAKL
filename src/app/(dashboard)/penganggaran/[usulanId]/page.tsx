import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase-server";
import { getCurrentUser } from "@/lib/auth";
import { fetchStrukturServer } from "./data";
import {
  PenganggaranClient,
  type UsulanHeader,
} from "@/components/grid/penganggaran-client";
import { TableSkeleton } from "@/components/ui/skeleton";
import { TAHAP_LABEL, type TahapPagu } from "@/lib/tahap-pagu";
import { labelKppn, LOKUS_BAWAAN } from "@/lib/constants";

export default async function Page({
  params,
}: {
  params: Promise<{ usulanId: string }>;
}) {
  const { usulanId } = await params;
  const supabase = (await createServerSupabase()) as unknown as {
    from: (t: string) => any;
  };

  // Hanya HEADER usulan (satu baris — cepat) yang ditunggu di sini agar breadcrumb
  // + judul + tahap pagu tampil SEKETIKA. Struktur (bisa ribuan baris & jadi biang
  // "loading") dialirkan lewat <Suspense> di bawah (streaming #2).
  const { data: u, error: uErr } = await supabase
    .from("usulan_anggaran")
    .select(
      `
      id, tahun_anggaran, status, kegiatan_id, tahap_pagu,
      satker:master_satker!satker_id ( kode_satker, nama_satker, kppn, lokus,
        unit:master_unit_eselon1!unit_id ( nama,
          kem:master_kementerian!kementerian_id ( nama,
            ba:master_ba!ba_id ( kode_ba, nama_ba ) ) ) ),
      program:master_program!program_id ( kode_program, nama_program ),
      kegiatan:master_kegiatan!kegiatan_id ( id, kode_kegiatan, nama_kegiatan )
    `,
    )
    .eq("id", usulanId)
    .single();

  if (uErr) {
    return (
      <div className="space-y-4">
        <Link
          href="/penganggaran"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-foreground/70 bg-card px-4 text-sm font-medium text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" /> Kembali ke daftar usulan
        </Link>
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          <p className="font-semibold">Gagal memuat usulan.</p>
          <p className="mt-1">{uErr.message ?? String(uErr)}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Jika pesan menyebut kolom <code>tahap_pagu</code> tidak ditemukan,
            jalankan migrasi di Supabase SQL Editor.
          </p>
        </div>
      </div>
    );
  }

  if (!u) notFound();

  const tahapPagu: string | undefined =
    (u as { tahap_pagu?: string } | null)?.tahap_pagu ?? undefined;

  const one = <T,>(v: T | T[] | null): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
  const satker: any = one((u as any).satker);
  const unit: any = one(satker?.unit);
  const kem: any = one(unit?.kem);
  const ba: any = one(kem?.ba);
  const program: any = one((u as any).program);
  const kegiatan: any = one((u as any).kegiatan);

  const header: UsulanHeader = {
    id: u.id as string,
    tahun_anggaran: u.tahun_anggaran as number,
    status: u.status as string,
    tahap_pagu: tahapPagu,
    ba: ba ? `${ba.kode_ba} — ${ba.nama_ba}` : "022",
    kementerian: kem?.nama ?? "—",
    unit: unit?.nama ?? "—",
    satker: satker ? `${satker.kode_satker} — ${satker.nama_satker}` : "—",
    program_kode: program
      ? `${ba?.kode_ba ?? "022"}.${program.kode_program}`
      : "",
    program_nama: program?.nama_program ?? "",
    kegiatan_id: (u.kegiatan_id as string) ?? kegiatan?.id ?? null,
    kegiatan_kode: kegiatan?.kode_kegiatan ?? "",
    kegiatan_nama: kegiatan?.nama_kegiatan ?? "",
    kppn: labelKppn(satker?.kppn),
    lokus: satker?.lokus ?? LOKUS_BAWAAN,
  };

  return (
    <div className="space-y-3">
      {/* Satu baris: tombol kembali (kiri) + judul RUH Belanja & tahap pagu (kanan, di bawah toggle tema) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/penganggaran?tahun=${header.tahun_anggaran}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-foreground/70 bg-card px-4 text-sm font-medium text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" /> Kembali ke daftar usulan
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold leading-none">RUH Belanja</h1>
          <span className="inline-flex items-center rounded-full bg-peach-400 px-3 py-1 text-xs font-semibold text-navy-800">
            {header.tahap_pagu
              ? (TAHAP_LABEL[header.tahap_pagu as TahapPagu] ?? header.tahap_pagu)
              : "—"}
          </span>
        </div>
      </div>

      {/* Grid (struktur berat) dialirkan terpisah — breadcrumb & judul di atas
          sudah tampil lebih dulu. */}
      <Suspense fallback={<TableSkeleton rows={14} />}>
        <GridLoader header={header} usulanId={usulanId} />
      </Suspense>
    </div>
  );
}

// Server Component yang MENUNGGU data berat (struktur + identitas pengguna) lalu
// merender editor. Dipisah agar bisa dibungkus <Suspense> → streaming.
async function GridLoader({
  header,
  usulanId,
}: {
  header: UsulanHeader;
  usulanId: string;
}) {
  const [rows, cu] = await Promise.all([
    fetchStrukturServer(usulanId),
    getCurrentUser(),
  ]);
  const me = {
    id: cu?.id ?? "",
    nama: cu?.nama ?? null,
    bolehUbah: cu?.role === "Administrator" || cu?.role === "Operator",
  };
  return <PenganggaranClient header={header} initialRows={rows} me={me} />;
}
