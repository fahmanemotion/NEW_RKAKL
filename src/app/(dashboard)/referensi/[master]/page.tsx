import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { Database } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { MASTERS, type MasterKey } from '@/lib/referensi';
import { PageHero } from "@/components/ui/page-hero";
import { ReferensiTabs } from '@/components/referensi/tabs';
import { MasterManager } from '@/components/referensi/master-manager';
import { KodeManager } from '@/components/referensi/kode-manager';
import { TorKodeManager } from '@/components/referensi/tor-kode-manager';
import { TorNarasiManager } from '@/components/referensi/tor-narasi-manager';
import { PenandatanganManager } from '@/components/referensi/penandatangan-manager';
import { TempatTanggalManager } from '@/components/referensi/tempat-tanggal-manager';
import { SatkerManager } from '@/components/referensi/satker-manager';
import { BackupManager } from '@/components/referensi/backup-manager';

/** Shell konsisten untuk semua sub-halaman Referensi: hero + tab + konten. */
function Shell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-5">
      <PageHero icon={<Database />} eyebrow="Data Referensi" title={title} description={subtitle} />
      <ReferensiTabs />
      {children}
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ master: string }> }) {
  const user = await requireUser();
  const { master } = await params;

  // Menu "KODE" = importer gabungan (BA→Komponen), bukan master tunggal.
  if (master === 'kode') {
    return (
      <Shell
        title="Referensi KODE KK"
        subtitle="Kode Kertas Kerja. Tambah / perbarui seluruh kode sekaligus (BA, Program, Kegiatan, KRO, RO, Komponen) dari satu file Excel."
      >
        <KodeManager />
      </Shell>
    );
  }

  // Menu "KODE TOR" = master metadata kinerja per komponen untuk generator TOR.
  if (master === 'kode-tor') {
    return (
      <Shell
        title="Referensi KODE TOR"
        subtitle="Metadata kinerja per komponen (Sasaran & Indikator Program/Kegiatan, Unit Eselon) untuk mengisi tabel identitas TOR yang tidak otomatis."
      >
        <TorKodeManager />
      </Shell>
    );
  }

  // Menu "NARASI TOR" = pustaka narasi TOR per komponen, dipakai ulang lintas tahun.
  if (master === 'narasi-tor') {
    return (
      <Shell
        title="Referensi NARASI TOR"
        subtitle="Isi narasi TOR per komponen yang dapat dipakai ulang lintas tahun — otomatis termuat saat menyusun TOR di modul Laporan."
      >
        <TorNarasiManager />
      </Shell>
    );
  }

  // Menu "Satker" = ubah identitas satker yang sedang memakai aplikasi (nama dll).
  if (master === 'satker') {
    return (
      <Shell
        title="Referensi Satker"
        subtitle="Ubah identitas satker. Perubahan nama langsung berlaku di seluruh aplikasi dan pada laporan RAB."
      >
        <SatkerManager satkerId={user.satker_id} />
      </Shell>
    );
  }

  // Menu "Tempat & Tgl" = pengaturan tempat (kota) & tanggal tanda tangan di RAB, TOR, dan POK.
  if (master === 'tempat-tanggal') {
    return (
      <Shell
        title="Referensi Tempat & Tanggal"
        subtitle="Atur tempat (kota) & tanggal tanda tangan yang dicetak pada RAB, TOR, dan POK."
      >
        <TempatTanggalManager />
      </Shell>
    );
  }

  // Menu "Penandatanganan" = daftar pejabat penanda tangan (dipilih saat buat laporan).
  if (master === 'penandatangan') {
    return (
      <Shell
        title="Referensi Penandatanganan"
        subtitle="Kelola daftar pejabat penanda tangan untuk laporan RAB."
      >
        <PenandatanganManager />
      </Shell>
    );
  }

  // Menu "Backup" = ekspor/impor seluruh data aplikasi (ZIP). Administrator saja.
  if (master === 'backup') {
    return (
      <Shell
        title="Backup & Restore Data"
        subtitle="Simpan SELURUH data ke satu berkas ZIP, atau pulihkan saat pindah aplikasi/server baru."
      >
        {user.role === 'Administrator' ? (
          <BackupManager />
        ) : (
          <p className="rounded-lg border border-peach-400/50 bg-peach-50 px-3 py-2.5 text-sm text-peach-800 dark:bg-peach-950/20 dark:text-peach-300">
            Hanya <strong>Administrator</strong> yang dapat mengakses Backup &amp; Restore.
          </p>
        )}
      </Shell>
    );
  }

  if (!(master in MASTERS)) notFound();
  const def = MASTERS[master as MasterKey];

  return (
    <Shell
      title="Referensi Kode"
      subtitle={
        <>
          Kelola master <span className="font-medium text-white">{def.label}</span> — tambah,
          ubah, hapus, atau impor dari Excel.
        </>
      }
    >
      <MasterManager masterKey={master as MasterKey} />
    </Shell>
  );
}
