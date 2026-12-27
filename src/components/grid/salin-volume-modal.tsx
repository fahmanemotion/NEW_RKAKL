'use client';
import * as React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Button, Select } from '@/components/ui';
import { Modal } from '@/components/ui/modal';
import { fmtN } from '@/lib/constants';
import { susunSalinan, urutkanSumber, type BarisVolume } from '@/lib/salin-volume';
import { ambilSumberVolume, simpanSalinanVolume } from '@/lib/salin-volume-api';
import { TAHAP_LABEL, type TahapPagu } from '@/lib/tahap-pagu';

/** Kotak centang: input asli tetap ada untuk keyboard & pembaca layar. */
function Centang({ checked, disabled, onChange }: { checked: boolean; disabled: boolean; onChange: () => void }) {
  return (
    <>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={onChange} />
      <span
        className={
          'flex size-5 shrink-0 items-center justify-center rounded-md border peer-focus-visible:ring-2 peer-focus-visible:ring-ring ' +
          (checked ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground bg-card')
        }
      >
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </>
  );
}

/** Isi volume & satuan yang masih kosong dari tahap/tahun lain, setelah diperiksa pengguna. */
export function SalinVolumeModal({
  usulanId, rows, kros, onClose, onSelesai,
}: {
  usulanId: string;
  rows: BarisVolume[];
  /** KRO yang sedang saya buka; hanya ini yang boleh diubah. */
  kros: Set<string>;
  onClose: () => void;
  onSelesai: (terisi: number) => void;
}) {
  const [data, setData] = React.useState<Awaited<ReturnType<typeof ambilSumberVolume>> | null>(null);
  const [pilihan, setPilihan] = React.useState(''); // kosong = sumber terbaik
  const [ubah, setUbah] = React.useState<Map<string, boolean>>(new Map()); // centang yang diubah pengguna
  const [denganInduk, setDenganInduk] = React.useState(true);
  const [maju, setMaju] = React.useState<number | null>(null); // null = tidak sedang menyimpan
  const [galat, setGalat] = React.useState<string | null>(null);

  React.useEffect(() => {
    let hidup = true;
    ambilSumberVolume(usulanId)
      .then((d) => hidup && setData(d))
      .catch((e) => hidup && setGalat('Gagal memuat usulan lain: ' + (e as Error).message));
    return () => { hidup = false; };
  }, [usulanId]);

  const sumber = React.useMemo(() => {
    if (!data) return [];
    const semua = data.sumber.map((s) => {
      const rencana = susunSalinan(rows, s.rows, kros);
      return { ...s, rencana, terisi: rencana.komponen.length };
    });
    return urutkanSumber(data.tujuan, semua.filter((s) => s.terisi > 0));
  }, [data, rows, kros]);

  const aktif = sumber.find((s) => s.id === pilihan) ?? sumber[0];
  const daftar = aktif?.rencana.komponen ?? [];
  const induk = aktif?.rencana.satuanInduk ?? [];
  const tanpaSumber = aktif?.rencana.tanpaSumber ?? [];
  const tercentang = (k: (typeof daftar)[number]) => ubah.get(k.id) ?? !k.catatan;
  const dipilih = daftar.filter(tercentang);
  const semua = daftar.length > 0 && dipilih.length === daftar.length;
  const sibuk = maju !== null;
  const jumlahKerja = dipilih.length + (denganInduk ? induk.length : 0);

  function tutup() {
    if (!sibuk) onClose();
  }

  async function simpan() {
    setMaju(0);
    setGalat(null);
    try {
      onSelesai(await simpanSalinanVolume(usulanId, dipilih, denganInduk ? induk : [], setMaju));
    } catch (e) {
      setGalat(`Gagal menyimpan: ${(e as Error).message} Volume yang sudah terisi tetap tersimpan. Klik lagi untuk melanjutkan sisanya.`);
      setMaju(null);
    }
  }

  return (
    <Modal
      open
      onClose={tutup}
      title="Salin volume dari tahap lain"
      className="max-w-3xl"
      footer={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={simpan} disabled={sibuk || dipilih.length === 0}>
            {sibuk && <Loader2 className="size-4 animate-spin" />}
            <span className="tabular-nums" aria-live="polite">
              {sibuk ? `Menyimpan ${maju} / ${jumlahKerja}` : dipilih.length ? `Isi ${dipilih.length} volume` : 'Isi volume'}
            </span>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {galat && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{galat}</p>}
        {!data ? (
          !galat && (
            <p className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Memuat volume dari usulan lain…
            </p>
          )
        ) : !aktif ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Belum ada usulan lain yang memiliki volume untuk komponen ini. Isi volumenya langsung pada baris komponen.
          </p>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">Ambil volume dari</span>
              <Select
                value={aktif.id}
                disabled={sibuk}
                onChange={(e) => { setPilihan(e.target.value); setUbah(new Map()); }}
                className="w-full"
              >
                {sumber.map((s) => (
                  <option key={s.id} value={s.id}>
                    {TAHAP_LABEL[s.tahap as TahapPagu] ?? s.tahap} {s.tahun}, ada {s.terisi} volume
                  </option>
                ))}
              </Select>
              {aktif.tahun !== data.tujuan.tahun && (
                <span className="mt-1.5 block text-xs text-muted-foreground">
                  Angka ini volume tahun {aktif.tahun}. Setelah terisi, sesuaikan bila target {data.tujuan.tahun} berbeda.
                </span>
              )}
            </label>

            <div className="overflow-hidden rounded-xl border border-border">
              <label className="flex cursor-pointer items-center gap-3 border-b border-border bg-muted px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                <Centang
                  checked={semua}
                  disabled={sibuk}
                  onChange={() => setUbah(new Map(daftar.map((k) => [k.id, !semua])))}
                />
                <span className="flex-1">Komponen yang volumenya masih kosong</span>
                <span>Volume baru</span>
              </label>
              <div className="max-h-[42vh] overflow-y-auto">
                {daftar.map((k) => (
                  <label
                    key={k.id}
                    className="flex cursor-pointer items-center gap-3 border-b border-border px-4 py-2.5 transition-colors last:border-b-0 hover:bg-accent/50"
                  >
                    <Centang
                      checked={tercentang(k)}
                      disabled={sibuk}
                      onChange={() => setUbah((m) => new Map(m).set(k.id, !tercentang(k)))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{k.uraian}</span>
                      <span className="block text-xs tabular-nums text-muted-foreground">{k.kode}</span>
                      {k.catatan && <span className="block text-xs text-peach-700 dark:text-peach-300">{k.catatan}</span>}
                    </span>
                    <span className="shrink-0 text-right text-sm font-medium tabular-nums">
                      {fmtN(k.volume)} {k.satuan}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {induk.length > 0 && (
              <label className="flex cursor-pointer items-center gap-3 px-1 text-sm">
                <Centang checked={denganInduk} disabled={sibuk} onChange={() => setDenganInduk((v) => !v)} />
                Isi juga {induk.length} satuan KRO dan RO yang masih kosong
              </label>
            )}
            {tanpaSumber.length > 0 && (
              <details className="px-1 text-xs text-muted-foreground">
                <summary className="cursor-pointer">
                  {tanpaSumber.length} komponen lain tidak punya volume di sumber ini, jadi perlu diisi sendiri
                </summary>
                <ul className="mt-2 space-y-1">
                  {tanpaSumber.map((k) => (
                    <li key={k.id}><span className="tabular-nums">{k.kode}</span> {k.uraian}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
