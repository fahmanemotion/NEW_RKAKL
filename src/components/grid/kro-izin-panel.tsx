"use client";
import * as React from "react";
import { Info, UserRoundCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { kelompokPeminta, type HasilStatus, type StatusKro } from "@/lib/kro-izin";

/**
 * Kartu mengambang (kanan bawah) untuk pemilik KRO: permintaan izin yang masuk
 * dan pemberitahuan KRO yang baru berpindah. Sengaja bukan modal, agar isian
 * yang sedang diketik bisa diselesaikan & disimpan dulu sebelum menjawab.
 */
export function KroIzinPanel({
  masuk, hilang, label, onJawab, onTutupHilang,
}: {
  masuk: StatusKro["masuk"];
  hilang: HasilStatus["hilang"];
  label: (kroId: string) => string;
  onJawab: (pemintaId: string, kros: string[], setuju: boolean) => Promise<void>;
  onTutupHilang: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const peminta = React.useMemo(() => kelompokPeminta(masuk), [masuk]);
  if (peminta.length === 0 && hilang.length === 0) return null;

  async function jawab(id: string, kros: string[], setuju: boolean) {
    setBusy(true);
    try {
      await onJawab(id, kros, setuju);
    } catch (e) {
      alert("Gagal mengirim jawaban: " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      aria-live="assertive"
      className="fixed bottom-0 right-0 z-[60] flex max-h-[80vh] w-[min(26rem,100vw)] flex-col gap-3 overflow-y-auto p-4"
    >
      {peminta.map((p) => (
        <div key={p.id} role="alertdialog" aria-label={`Permintaan KRO dari ${p.nama}`}
          className="rounded-2xl border border-peach-400 bg-card p-5 shadow-lg shadow-navy-950/15">
          <p className="flex items-start gap-2 text-sm">
            <UserRoundCheck className="mt-0.5 size-4 shrink-0 text-peach-600 dark:text-peach-400" />
            <span><strong>{p.nama}</strong> meminta izin menggunakan KRO yang sedang Anda buka:</span>
          </p>
          <DaftarKro ids={p.kros} label={label} />
          <p className="mt-2 text-xs text-muted-foreground">
            Simpan dulu isian Anda. Jika disetujui, KRO ini langsung tertutup di layar Anda.
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => jawab(p.id, p.kros, false)}>Tolak</Button>
            <Button size="sm" disabled={busy} onClick={() => jawab(p.id, p.kros, true)}>Setujui</Button>
          </div>
        </div>
      ))}
      {hilang.length > 0 && (
        <div role="status" className="rounded-2xl border border-border bg-card p-5 shadow-lg shadow-navy-950/15">
          <p className="flex items-start gap-2 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>KRO berikut sudah berpindah dan ditutup dari layar Anda:</span>
          </p>
          <DaftarKro ids={hilang.map((h) => h.kro_id)}
            label={(id) => `${label(id)} → ${hilang.find((h) => h.kro_id === id)!.nama}`} />
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="outline" onClick={onTutupHilang}>Mengerti</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function DaftarKro({ ids, label }: { ids: string[]; label: (id: string) => string }) {
  return (
    <ul className="mt-2 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-9 text-sm font-medium">
      {ids.map((id) => <li key={id}>{label(id)}</li>)}
    </ul>
  );
}
