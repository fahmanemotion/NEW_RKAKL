import { Suspense } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { createServerSupabase } from '@/lib/supabase-server';
import { requireUser } from '@/lib/auth';
import { NewUsulanButton } from '@/components/penganggaran/new-usulan-dialog';
import { UsulanList, type UsulanListRow } from '@/components/penganggaran/usulan-list';
import { ListSkeleton } from '@/components/ui/skeleton';
import { PageHero } from '@/components/ui/page-hero';

// Streaming (#2): halaman TIDAK menunggu data. Rangka (judul + tombol Buat
// Usulan) dirender SEKETIKA; daftar usulan dibungkus <Suspense> sehingga mengalir
// masuk setelah query DB selesai — pengguna langsung melihat halaman "hidup".
export default function PenganggaranListPage() {
  return (
    <div className="space-y-5">
      <PageHero
        icon={<FileSpreadsheet />}
        eyebrow="RKA-KL"
        title="Penganggaran"
        description="Daftar usulan anggaran satker Anda."
      >
        <NewUsulanButton />
      </PageHero>

      <Suspense fallback={<ListSkeleton />}>
        <UsulanData />
      </Suspense>
    </div>
  );
}

async function UsulanData() {
  await requireUser();
  const supabase = (await createServerSupabase()) as unknown as { from: (t: string) => any };
  // Satu query: daftar usulan sudah memuat tahap_pagu (tidak lagi query terpisah).
  const { data: list } = await supabase
    .from('usulan_anggaran')
    .select(`id, satker_id, tahun_anggaran, status, total_anggaran, tahap_pagu,
      program:master_program!program_id(kode_program, nama_program),
      kegiatan:master_kegiatan!kegiatan_id(kode_kegiatan, nama_kegiatan)`)
    .order('created_at', { ascending: false });

  return <UsulanList rows={(list ?? []) as UsulanListRow[]} />;
}
