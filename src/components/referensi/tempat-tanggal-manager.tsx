"use client";
import * as React from "react";
import { Loader2, Save, MapPin, Calendar, CheckCircle2 } from "lucide-react";
import { Button, Input, Card, Select } from "@/components/ui";
import { createClient } from "@/lib/supabase";
import { BULAN, jumlahHari, teksTglTtd, uraiTglTtd, type PengaturanTgl } from "@/lib/tgl-ttd";

const angka = (v: string) => (v === "" ? null : Number(v));

/** Pengaturan tempat (kota) & tanggal tanda tangan pada RAB, TOR, dan POK (satu baris, id=1). */
export function TempatTanggalManager() {
  const [kota, setKota] = React.useState("");
  const [tgl, setTgl] = React.useState<PengaturanTgl>({ hari: null, bulan: null, tahun: null });
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const sb = createClient();
        const { data, error } = await sb
          .from("pengaturan_rab")
          .select("kota, hari, bulan, tahun")
          .eq("id", 1)
          .maybeSingle();
        if (error) throw error;
        if (!alive) return;
        setKota(data?.kota ?? "Makassar");
        if (data) setTgl({ hari: data.hari, bulan: data.bulan, tahun: data.tahun });
      } catch (e) {
        if (alive) setErr((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  async function save() {
    if (!kota.trim()) { setErr("Tempat (kota) wajib diisi."); return; }
    setBusy(true);
    setErr(null);
    setSaved(false);
    try {
      const sb = createClient();
      const { error } = await sb.from("pengaturan_rab").upsert({
        id: 1,
        kota: kota.trim(),
        ...tgl,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setSaved(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const kini = uraiTglTtd(null); // tanggal, bulan, dan tahun saat ini
  const cetak = uraiTglTtd(tgl);

  function ubah(p: Partial<PengaturanTgl>) {
    setTgl((t) => {
      const b = { ...t, ...p };
      // Tanggal pasti butuh bulan & tahun pasti, supaya tidak bergeser bulan depan.
      if (b.hari) {
        b.bulan ??= kini.bulan;
        b.tahun ??= kini.tahun;
        b.hari = Math.min(b.hari, jumlahHari(b.bulan, b.tahun));
      }
      return b;
    });
    setSaved(false);
  }

  const daftarTahun = [...new Set([-1, 0, 1, 2, 3].map((n) => kini.tahun + n).concat(cetak.tahun))].sort();

  if (loading) {
    return (
      <div className="py-10 text-center text-muted-foreground">
        <Loader2 className="mx-auto size-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 pb-3 pt-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
            <Calendar className="size-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold">Tempat &amp; Tanggal Tanda Tangan</h2>
            <p className="text-xs text-muted-foreground">
              Dicetak di atas tanda tangan pada RAB, TOR, dan POK.
            </p>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <MapPin className="size-3.5" /> Tempat (Kota)
            </label>
            <Input
              value={kota}
              onChange={(e) => { setKota(e.target.value); setSaved(false); }}
              placeholder="mis. Makassar"
            />
          </div>

          <div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="ttd-hari" className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Calendar className="size-3.5" /> Tanggal
                </label>
                <Select
                  id="ttd-hari"
                  value={tgl.hari ?? ""}
                  onChange={(e) => {
                    const hari = angka(e.target.value);
                    // "Hari ini" dan "Dikosongkan" kembali ke bulan & tahun berjalan.
                    ubah(hari ? { hari } : { hari, bulan: null, tahun: null });
                  }}
                >
                  <option value="0">Dikosongkan</option>
                  <option value="">Hari ini (otomatis)</option>
                  {Array.from({ length: jumlahHari(cetak.bulan, cetak.tahun) }, (_, i) => (
                    <option key={i + 1} value={i + 1}>{i + 1}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="ttd-bulan" className="mb-1 block text-xs font-medium text-muted-foreground">Bulan</label>
                <Select
                  id="ttd-bulan"
                  value={tgl.bulan ?? ""}
                  disabled={tgl.hari === null}
                  onChange={(e) => ubah({ bulan: angka(e.target.value) })}
                >
                  {!tgl.hari && <option value="">{BULAN[kini.bulan - 1]} (otomatis)</option>}
                  {BULAN.map((b, i) => (
                    <option key={b} value={i + 1}>{b}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="ttd-tahun" className="mb-1 block text-xs font-medium text-muted-foreground">Tahun</label>
                <Select
                  id="ttd-tahun"
                  value={tgl.tahun ?? ""}
                  disabled={tgl.hari === null}
                  onChange={(e) => ubah({ tahun: angka(e.target.value) })}
                >
                  {!tgl.hari && <option value="">{kini.tahun} (otomatis)</option>}
                  {daftarTahun.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Select>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {tgl.hari === null
                ? "Memakai tanggal hari ini setiap kali dokumen dibuat."
                : tgl.hari === 0
                  ? "Tanggal dikosongkan untuk ditulis tangan. Bulan dan tahun otomatis mengikuti waktu dokumen dibuat, kecuali Anda pilih sendiri."
                  : "Tanggal ini dicetak tetap sampai Anda mengubahnya."}
            </p>
          </div>

          <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-sm">
            <span className="text-xs text-muted-foreground">Pratinjau cetakan: </span>
            <span className="font-medium">{kota || "—"}, {teksTglTtd(tgl)}</span>
          </div>

          {err && <p className="text-sm text-destructive">{err}</p>}
          {saved && (
            <p className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-4" /> Tersimpan. Dipakai pada RAB, TOR, dan POK berikutnya.
            </p>
          )}

          <div className="flex justify-end">
            <Button onClick={save} disabled={busy}>
              {busy ? <><Loader2 className="size-4 animate-spin" /> Menyimpan…</> : <><Save className="size-4" /> Simpan</>}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
