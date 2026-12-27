"use client";
import * as React from "react";
import { Loader2, Save, MapPin, Calendar, CheckCircle2, ChevronUp, ChevronDown } from "lucide-react";
import { Button, Input, Card } from "@/components/ui";
import { createClient } from "@/lib/supabase";
import { bacaBulan, BULAN, jumlahHari, teksTglTtd, ubahTgl, uraiTglTtd, type PengaturanTgl } from "@/lib/tgl-ttd";

/** Kolom yang bisa diketik, atau digeser dengan panah (tombol maupun papan ketik). */
function IsianPanah({
  id, label, teks, placeholder, digit, onKetik, onGeser,
}: {
  id: string;
  label: React.ReactNode;
  teks: string;
  placeholder?: string;
  digit?: number; // hanya angka, paling banyak sekian digit
  onKetik: (teks: string) => void;
  onGeser: (arah: 1 | -1) => void;
}) {
  // Ketikan yang belum lengkap ("20", "ma") ditahan di sini sampai kolom ditinggalkan.
  const [draf, setDraf] = React.useState<string | null>(null);
  const geser = (arah: 1 | -1) => { setDraf(null); onGeser(arah); };
  const nama = id.replace("ttd-", "");
  return (
    <div>
      <label htmlFor={id} className="mb-1 flex h-4 items-center gap-1.5 text-xs font-medium text-muted-foreground">{label}</label>
      <div className="relative">
        <Input
          id={id}
          className="pr-10"
          autoComplete="off"
          inputMode={digit ? "numeric" : undefined}
          placeholder={placeholder}
          value={draf ?? teks}
          onFocus={(e) => e.target.select()}
          onBlur={() => setDraf(null)}
          onChange={(e) => {
            const v = digit ? e.target.value.replace(/\D/g, "").slice(0, digit) : e.target.value;
            setDraf(v);
            onKetik(v);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            geser(e.key === "ArrowUp" ? 1 : -1);
          }}
        />
        <div className="absolute inset-y-1 right-2 flex w-7 flex-col">
          {([1, -1] as const).map((arah) => (
            <button
              key={arah}
              type="button"
              tabIndex={-1}
              onClick={() => geser(arah)}
              aria-label={`${arah > 0 ? "Naikkan" : "Turunkan"} ${nama}`}
              className="grid flex-1 place-items-center rounded-full text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {arah > 0 ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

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

  const cetak = uraiTglTtd(tgl);
  const ubah = (p: Partial<PengaturanTgl>) => {
    setTgl((t) => ubahTgl(t, p));
    setSaved(false);
  };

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
              <IsianPanah
                id="ttd-tanggal"
                label={<><Calendar className="size-3.5" /> Tanggal</>}
                teks={cetak.hari ? String(cetak.hari) : ""}
                placeholder="Kosong"
                digit={2}
                onKetik={(v) => ubah({ hari: Number(v) })}
                onGeser={(arah) =>
                  ubah({ hari: Math.max(0, Math.min((cetak.hari ?? 0) + arah, jumlahHari(cetak.bulan, cetak.tahun))) })
                }
              />
              <IsianPanah
                id="ttd-bulan"
                label="Bulan"
                teks={BULAN[cetak.bulan - 1]}
                onKetik={(v) => { const bulan = bacaBulan(v); if (bulan) ubah({ bulan }); }}
                onGeser={(arah) => ubah({ bulan: ((cetak.bulan - 1 + arah + 12) % 12) + 1 })}
              />
              <IsianPanah
                id="ttd-tahun"
                label="Tahun"
                teks={String(cetak.tahun)}
                digit={4}
                onKetik={(v) => { if (/^20\d\d$/.test(v)) ubah({ tahun: Number(v) }); }}
                onGeser={(arah) => ubah({ tahun: Math.max(2000, Math.min(cetak.tahun + arah, 2099)) })}
              />
            </div>
            <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={tgl.hari === null}
                onChange={(e) => ubah({ hari: e.target.checked ? null : 0 })}
              />
              Selalu pakai tanggal hari ini
            </label>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {tgl.hari === null
                ? "Tanggal mengikuti hari dokumen dibuat."
                : tgl.hari
                  ? "Tanggal ini dicetak tetap sampai Anda mengubahnya. Hapus angkanya untuk mengosongkan."
                  : tgl.bulan === null
                    ? "Tanggal kosong untuk ditulis tangan. Bulan dan tahun mengikuti waktu dokumen dibuat."
                    : "Tanggal kosong untuk ditulis tangan. Bulan dan tahun dicetak tetap."}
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
