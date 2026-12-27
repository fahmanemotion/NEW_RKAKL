'use client';
import * as React from 'react';
import Link from 'next/link';
import { Modal } from '@/components/ui/modal';
import { Button, Input } from '@/components/ui';
import { Check, CircleX, Loader2, UserRound } from 'lucide-react';
import type { HasilStatus } from '@/lib/kro-izin';

export interface KroOption {
  id: string;
  kode: string;
  uraian: string;
  programLabel: string; // "022.12.DL Pendidikan ..."
  kegiatanLabel: string; // "3996 Dukungan Manajemen ..."
}

/**
 * Modal "Pilih KRO". Satu KRO hanya boleh dibuka satu pengguna.
 *
 * KRO yang sedang dipakai pengguna lain tetap BISA dicentang, tetapi Ok akan
 * mengirim permintaan izin ke pemiliknya. Selama menunggu — dan bila ditolak —
 * modal tetap terbuka sehingga halaman input tidak dapat dimasuki.
 */
export function KroFilterModal({
  open, onClose, options, value, siap, galat, dipakai, menunggu, ditolak, hrefKembali,
  dismissable = true, onApply, onBatal,
}: {
  open: boolean;
  onClose: () => void;
  options: KroOption[];
  value: Set<string>;
  /** false selama status pemakaian KRO belum termuat. */
  siap: boolean;
  /** true bila sinkron status terakhir gagal (dicoba lagi otomatis). */
  galat: boolean;
  /** KRO yang sedang dibuka pengguna lain: id → nama. */
  dipakai: Map<string, string>;
  /** KRO yang permintaan izinnya belum dijawab. */
  menunggu: string[];
  /** KRO yang permintaan izinnya ditolak. */
  ditolak: HasilStatus['ditolak'];
  hrefKembali: string;
  /** false = mode wajib (belum ada KRO terbuka): modal tak bisa ditutup. */
  dismissable?: boolean;
  onApply: (next: Set<string>) => Promise<void>;
  onBatal: () => Promise<void>;
}) {
  const [draft, setDraft] = React.useState<Set<string>>(new Set());
  const [q, setQ] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const menungguRef = React.useRef(menunggu);
  menungguRef.current = menunggu;
  React.useEffect(() => {
    // Jangan mengubah centang selagi permintaannya masih menunggu jawaban.
    if (open && menungguRef.current.length === 0) { setDraft(new Set(value)); setQ(''); }
  }, [open, value]);
  // Yang ditolak otomatis tidak lagi tercentang.
  React.useEffect(() => {
    if (ditolak.length === 0) return;
    setDraft((prev) => new Set([...prev].filter((id) => !ditolak.some((d) => d.kro_id === id))));
  }, [ditolak]);

  const penolak = React.useMemo(() => new Map(ditolak.map((d) => [d.kro_id, d.oleh])), [ditolak]);
  const tunggu = React.useMemo(() => new Set(menunggu), [menunggu]);
  const menungguIzin = menunggu.length > 0;
  const terkunci = !siap || busy || menungguIzin; // pilihan tak bisa diubah

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter(
      (o) =>
        o.kode.toLowerCase().includes(s) ||
        o.uraian.toLowerCase().includes(s) ||
        o.programLabel.toLowerCase().includes(s) ||
        o.kegiatanLabel.toLowerCase().includes(s),
    );
  }, [options, q]);

  function toggle(id: string) {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // "Pilih semua" hanya mencakup KRO yang bebas, supaya satu klik tidak
  // mengirim permintaan izin ke semua orang.
  const bebas = React.useMemo(() => filtered.filter((o) => !dipakai.has(o.id)), [filtered, dipakai]);
  const semuaTercentang = bebas.length > 0 && bebas.every((o) => draft.has(o.id));
  function toggleSemua() {
    setDraft((prev) => {
      const next = new Set(prev);
      bebas.forEach((o) => (semuaTercentang ? next.delete(o.id) : next.add(o.id)));
      return next;
    });
  }

  const perluIzin = [...draft].filter((id) => dipakai.has(id));
  const namaUnik = (ids: string[]) =>
    [...new Set(ids.map((id) => dipakai.get(id)).filter(Boolean))].join(', ');

  async function jalankan(kerja: () => Promise<void>) {
    setBusy(true);
    try {
      await kerja();
    } catch (e) {
      alert('Gagal memproses pilihan KRO: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function tutup() {
    if (busy) return;
    onClose();
    void onBatal().catch(() => {});
  }

  const info = galat
    ? 'Koneksi bermasalah, mencoba memuat status KRO lagi…'
    : !siap
    ? 'Memuat status KRO…'
    : menungguIzin
      ? `Menunggu persetujuan ${namaUnik(menunggu) || 'pemilik KRO'}…`
      : draft.size === 0
        ? 'Pilih minimal satu KRO untuk lanjut'
        : perluIzin.length
          ? `${draft.size} KRO dipilih, ${perluIzin.length} perlu izin ${namaUnik(perluIzin)}`
          : `${draft.size} KRO dipilih`;

  return (
    <Modal
      open={open}
      onClose={tutup}
      dismissable={dismissable}
      title="Pilih KRO yang akan ditampilkan"
      className="max-w-3xl"
      footer={<>
        <span className="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {(menungguIzin || !siap) && <Loader2 className="size-3.5 shrink-0 animate-spin" />}
          {info}
        </span>
        {menungguIzin ? (
          <Button variant="outline" disabled={busy} onClick={() => jalankan(onBatal)}>Batalkan permintaan</Button>
        ) : (
          <>
            {dismissable ? (
              <Button variant="outline" onClick={tutup} disabled={busy}>Batal</Button>
            ) : (
              <Link href={hrefKembali} className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium text-muted-foreground hover:bg-accent">
                Kembali ke daftar
              </Link>
            )}
            <Button
              onClick={() => jalankan(() => onApply(new Set(draft)))}
              disabled={terkunci || draft.size === 0}
            >
              {busy ? 'Memproses…' : perluIzin.length ? 'Minta izin' : 'Ok'}
            </Button>
          </>
        )}
      </>}
    >
      <div className="space-y-3">
        {ditolak.length > 0 && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <CircleX className="mt-0.5 size-4 shrink-0" />
            <span>
              Permintaan Anda ditolak oleh {[...new Set(ditolak.map((d) => d.oleh))].join(', ')}.
              Pilih KRO lain untuk melanjutkan.
            </span>
          </p>
        )}
        <div className="flex items-center gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Pencarian kode / uraian…"
            className="flex-1"
          />
          {options.length > 0 && (
            <Button variant="secondary" onClick={toggleSemua} disabled={terkunci || bebas.length === 0}>
              {semuaTercentang ? 'Kosongkan' : dipakai.size ? 'Pilih semua yang bebas' : 'Pilih semua'}
            </Button>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-border">
          <div className="grid grid-cols-[1fr_64px] items-center border-b border-border bg-muted px-4 py-2.5 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
            <span>Kode</span>
            <span className="text-center">Pilih</span>
          </div>
          <div className="max-h-[55vh] overflow-y-auto">
            {filtered.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Tidak ada KRO yang cocok.
              </p>
            )}
            {filtered.map((o) => {
              const checked = draft.has(o.id);
              const pemakai = dipakai.get(o.id);
              return (
                <label
                  key={o.id}
                  className={
                    'grid grid-cols-[1fr_64px] items-center gap-2 border-b border-border px-4 py-2.5 transition-colors last:border-b-0 focus-within:bg-accent/50 ' +
                    (terkunci ? 'cursor-default' : 'cursor-pointer hover:bg-accent/50')
                  }
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {o.kode}{o.uraian ? ` — ${o.uraian}` : ''}
                    </span>
                    {(o.programLabel || o.kegiatanLabel) && (
                      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {[o.programLabel, o.kegiatanLabel].filter(Boolean).join('  ›  ')}
                      </span>
                    )}
                    {pemakai && (
                      <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-peach-700 dark:text-peach-300">
                        <UserRound className="size-3 shrink-0" />
                        {tunggu.has(o.id)
                          ? `Menunggu persetujuan ${pemakai}…`
                          : penolak.has(o.id)
                            ? `Ditolak oleh ${penolak.get(o.id)}`
                            : `Sedang digunakan oleh ${pemakai}`}
                      </span>
                    )}
                  </span>
                  <span className="flex justify-center">
                    <span
                      className={
                        'flex size-5 items-center justify-center rounded-md border ' +
                        (!checked
                          ? 'border-foreground/35 bg-card'
                          : pemakai
                            ? 'border-peach-400 bg-peach-400 text-navy-800'
                            : 'border-primary bg-primary text-primary-foreground')
                      }
                    >
                      {checked && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      disabled={terkunci}
                      onChange={() => toggle(o.id)}
                    />
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
