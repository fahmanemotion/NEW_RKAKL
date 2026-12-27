"use client";
// Menu Aktivitas: siapa mengubah apa di menu input anggaran, dalam tabel per tanggal.
import * as React from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, ChevronDown, History, Loader2, RotateCcw } from "lucide-react";
import { Badge, Button, Card, CardHeader, SearchInput, Select } from "@/components/ui";
import { PageHero } from "@/components/ui/page-hero";
import { Pagination } from "@/components/ui/pagination";
import { createClient } from "@/lib/supabase";
import { cn, initials } from "@/lib/utils";
import { fmtN } from "@/lib/constants";
import { TAHAP_LABEL, type TahapPagu } from "@/lib/tahap-pagu";
import {
  daftarPerubahan, hitungan, jamWita, JENIS_AKTIVITAS, judulTanggal, kalimat, kodeLetak, namaBagian,
  ringkasan, tglWita, uraianLetak, type Aktivitas, type DaftarAktivitas, type JenisAktivitas,
} from "@/lib/aktivitas";

const PER_HALAMAN = 30;
const KOLOM = 7;
const MERAH = "text-destructive dark:text-red-400";
const HIJAU = "font-semibold text-emerald-700 dark:text-emerald-300";
const SARING_AWAL = { user: "", jenis: "", periode: "", cari: "" };

const WARNA: Record<JenisAktivitas, { lencana: string; garis: string }> = {
  Tambah: { lencana: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200", garis: "border-l-emerald-600" },
  Ubah: { lencana: "bg-peach-100 text-peach-800 dark:bg-peach-900/50 dark:text-peach-200", garis: "border-l-peach-500" },
  Hapus: { lencana: "bg-destructive/10 text-destructive dark:bg-red-900/40 dark:text-red-300", garis: "border-l-destructive" },
  Salin: { lencana: "bg-navy-100 text-navy-700 dark:bg-navy-700/50 dark:text-navy-100", garis: "border-l-navy-500" },
  Status: { lencana: "bg-brand-100 text-brand-800 dark:bg-brand-800/60 dark:text-brand-100", garis: "border-l-brand-500" },
};

async function ambil(s: typeof SARING_AWAL, halaman: number): Promise<DaftarAktivitas> {
  const { data, error } = await (createClient() as unknown as SupabaseClient).rpc("aktivitas_anggaran", {
    p_user: s.user || null,
    p_jenis: s.jenis || null,
    p_periode: s.periode || null,
    p_cari: s.cari || null,
    p_batas: PER_HALAMAN,
    p_lewati: (halaman - 1) * PER_HALAMAN,
  });
  if (error) throw new Error(error.message);
  return data as DaftarAktivitas;
}

export function AktivitasClient() {
  const [saring, setSaring] = React.useState(SARING_AWAL);
  const [cari, setCari] = React.useState(""); // ketikan; masuk ke `saring` setelah jeda
  const [halaman, setHalaman] = React.useState(1);
  const [muat, setMuat] = React.useState(0); // dinaikkan untuk memuat ulang
  const [data, setData] = React.useState<DaftarAktivitas | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState<string | null>(null);
  const [terbuka, setTerbuka] = React.useState<ReadonlySet<number>>(new Set());
  const tabelRef = React.useRef<HTMLDivElement>(null);

  const ubah = React.useCallback((p: Partial<typeof SARING_AWAL>) => {
    setSaring((s) => ({ ...s, ...p }));
    setHalaman(1);
  }, []);

  React.useEffect(() => {
    if (cari.trim() === saring.cari) return;
    const t = setTimeout(() => ubah({ cari: cari.trim() }), 350);
    return () => clearTimeout(t);
  }, [cari, saring.cari, ubah]);

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr(null);
    ambil(saring, halaman)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setTerbuka(new Set());
        tabelRef.current?.scrollTo({ top: 0 });
      })
      .catch((e: Error) => alive && setErr(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [saring, halaman, muat]);

  const adaSaring = Object.values(saring).some(Boolean) || cari !== "";
  const baris = data?.baris ?? [];
  const total = data?.total ?? 0;
  const dari = (halaman - 1) * PER_HALAMAN;

  return (
    <div className="space-y-5">
      <PageHero
        icon={<History />}
        eyebrow="Input Anggaran"
        title="Riwayat Aktivitas"
        description="Pantau perubahan yang dilakukan pengguna di menu input anggaran: siapa, kapan, bagian mana, dan apa yang diubah."
      />

      <Card className="overflow-hidden">
        <CardHeader icon={<History />} title="Daftar Aktivitas" count={data ? fmtN(total) : null}>
          {data && (
            <dl className="flex flex-wrap items-center gap-2 text-xs">
              {[
                ["Hari ini", data.ringkas.hari_ini],
                ["Diubah 7 hari", data.ringkas.ubah],
                ["Dihapus 7 hari", data.ringkas.hapus],
              ].map(([label, n]) => (
                <div key={label} className="flex gap-1.5 rounded-full border border-foreground/70 bg-muted px-3 py-1.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-semibold tabular-nums">{fmtN(Number(n))}</dd>
                </div>
              ))}
            </dl>
          )}
        </CardHeader>

        <div className="flex flex-wrap items-center gap-2 px-5 pb-4 pt-1 [&_input]:h-9 [&_input]:border-foreground/70 [&_select]:h-9 [&_select]:border-foreground/70">
          <Select aria-label="Pengguna" className="w-full sm:w-48" value={saring.user} onChange={(e) => ubah({ user: e.target.value })}>
            <option value="">Semua pengguna</option>
            {data?.pengguna.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
          </Select>
          <Select aria-label="Jenis aktivitas" className="w-full sm:w-44" value={saring.jenis} onChange={(e) => ubah({ jenis: e.target.value })}>
            <option value="">Semua aktivitas</option>
            {JENIS_AKTIVITAS.map((j) => <option key={j} value={j}>{j}</option>)}
          </Select>
          <Select aria-label="Periode" className="w-full sm:w-44" value={saring.periode} onChange={(e) => ubah({ periode: e.target.value })}>
            <option value="">Semua waktu</option>
            <option value="hari">Hari ini</option>
            <option value="7hari">7 hari terakhir</option>
            <option value="bulan">Bulan ini</option>
          </Select>
          <SearchInput
            className="w-full min-w-[220px] sm:w-auto sm:flex-1"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari kode atau uraian…"
          />
          {adaSaring && (
            <Button
              variant="outline"
              size="sm"
              className="h-9 border-foreground/70"
              onClick={() => { setCari(""); ubah(SARING_AWAL); }}
            >
              <RotateCcw /> Reset
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-9 border-foreground/70" onClick={() => setMuat((n) => n + 1)} disabled={loading}>
            {loading && <Loader2 className="animate-spin" />} Muat ulang
          </Button>
        </div>

        <div ref={tabelRef} className="max-h-[62vh] overflow-auto px-3 pb-3">
          <table className={cn("data-table min-w-[1040px] text-sm transition-opacity", loading && data && "opacity-60")} aria-busy={loading}>
            <thead>
              <tr>
                <th className="w-16 px-3">Jam</th>
                <th className="px-3">Pengguna</th>
                <th className="px-3">Aktivitas</th>
                <th className="px-3">Bagian</th>
                <th className="px-3">Usulan</th>
                <th className="px-3">Rincian</th>
                <th className="w-12 px-2"><span className="sr-only">Buka rincian</span></th>
              </tr>
            </thead>
            <tbody>
              {err ? (
                <tr>
                  <td colSpan={KOLOM} className="px-3 py-12 text-center text-sm text-destructive">
                    <AlertTriangle className="mx-auto mb-2 size-6" />
                    Gagal memuat aktivitas: {err}
                  </td>
                </tr>
              ) : !data ? (
                <tr>
                  <td colSpan={KOLOM} className="px-3 py-12 text-center">
                    <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
                  </td>
                </tr>
              ) : baris.length === 0 ? (
                <tr>
                  <td colSpan={KOLOM} className="px-3 py-12 text-center text-sm text-muted-foreground">
                    {adaSaring ? "Tidak ada aktivitas yang cocok dengan saringan." : "Belum ada aktivitas tercatat."}
                  </td>
                </tr>
              ) : (
                baris.map((a, i) => {
                  const tgl = tglWita(a.waktu);
                  return (
                    <React.Fragment key={a.id}>
                      {(i === 0 || tglWita(baris[i - 1].waktu) !== tgl) && (
                        <tr>
                          <th colSpan={KOLOM} scope="colgroup" className="px-3 pb-2 pt-4 text-left text-xs font-bold uppercase tracking-wide">
                            {judulTanggal(tgl)}
                          </th>
                        </tr>
                      )}
                      <Baris
                        a={a}
                        buka={terbuka.has(a.id)}
                        onBuka={() => setTerbuka((s) => {
                          const b = new Set(s);
                          if (!b.delete(a.id)) b.add(a.id);
                          return b;
                        })}
                      />
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!err && total > 0 && (
          <Pagination
            label="Halaman aktivitas"
            total={total}
            onChange={setHalaman}
            info={{ isi: baris, halaman, jumlah: Math.max(1, Math.ceil(total / PER_HALAMAN)), dari: dari + 1, sampai: Math.min(dari + PER_HALAMAN, total) }}
          />
        )}
      </Card>
    </div>
  );
}

/** Satu tindakan = satu baris, ditambah baris rincian bila dibuka. */
function Baris({ a, buka, onBuka }: { a: Aktivitas; buka: boolean; onBuka: () => void }) {
  const ubah = daftarPerubahan(a);
  const kode = kodeLetak(a);
  const uraian = uraianLetak(a);
  const ringkas = ringkasan(a);
  const adaRinci = ubah.length > 0 || (a.jenis !== "Salin" && a.banyak > 1);
  const sel = "!rounded-none border-b border-border/70 px-3 py-2.5 align-top";

  return (
    <>
      <tr>
        <td className={cn(sel, "border-l-[3px] text-xs tabular-nums text-muted-foreground", WARNA[a.jenis].garis)}>
          <time dateTime={a.waktu}>{jamWita(a.waktu)}</time>
        </td>
        <td className={cn(sel, "whitespace-nowrap")}>
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground">
              {initials(a.nama)}
            </span>
            <div>
              <div className="font-semibold leading-tight">{a.nama}</div>
              {a.peran && <div className="mt-0.5 text-xs text-muted-foreground">{a.peran}</div>}
            </div>
          </div>
        </td>
        <td className={cn(sel, "min-w-[200px]")}>
          <Badge className={cn("mr-2", WARNA[a.jenis].lencana)}>{a.jenis}</Badge>
          {kalimat(a)}
        </td>
        <td className={cn(sel, "min-w-[180px] max-w-[280px]")}>
          {kode && <span className="inline-block rounded-full border border-border bg-muted px-2 py-px text-[11px] font-medium tabular-nums text-primary dark:text-brand-200">{kode}</span>}
          {uraian && <span className="mt-1 line-clamp-2 text-xs" title={uraian}>{uraian}</span>}
          {!kode && !uraian && <span className="text-muted-foreground">-</span>}
        </td>
        <td className={cn(sel, "whitespace-nowrap")}>
          <div className="font-medium">{a.tahun ? `TA ${a.tahun}` : "-"}</div>
          {a.tahap && <div className="mt-0.5 text-xs text-muted-foreground">{TAHAP_LABEL[a.tahap as TahapPagu] ?? a.tahap}</div>}
        </td>
        <td className={cn(sel, "min-w-[240px] max-w-[360px] text-xs leading-relaxed")}>
          {ubah.slice(0, 2).map((p, i) => (
            <div key={i} className="truncate" title={`${p.kolom}: ${p.dari || "kosong"} → ${p.ke || "kosong"}`}>
              <b className="font-semibold">{p.kolom}</b> <SebelumSesudah p={p} />
            </div>
          ))}
          {ubah.length > 2 && <div className="font-semibold text-muted-foreground">+{ubah.length - 2} perubahan lain</div>}
          {ringkas && a.jenis !== "Ubah" && a.jenis !== "Status" && <span className="tabular-nums">{ringkas}</span>}
          {!ubah.length && !ringkas && <span className="text-muted-foreground">-</span>}
        </td>
        <td className={cn(sel, "px-2 text-right")}>
          {adaRinci && (
            <button
              type="button"
              onClick={onBuka}
              aria-expanded={buka}
              aria-label={buka ? "Tutup rincian" : "Buka rincian"}
              title={buka ? "Tutup rincian" : "Buka rincian"}
              className="grid size-7 place-items-center rounded-full border border-foreground/70 transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronDown className={cn("size-3.5 transition-transform", buka && "rotate-180")} />
            </button>
          )}
        </td>
      </tr>
      {buka && adaRinci && (
        <tr>
          <td colSpan={KOLOM} className="!rounded-none border-b border-border/70 bg-muted/60 px-3 py-3 sm:px-6">
            <Rincian a={a} />
          </td>
        </tr>
      )}
    </>
  );
}

function SebelumSesudah({ p }: { p: { dari: string; ke: string } }) {
  return (
    <>
      <del className={cn(MERAH, "decoration-1")}>{p.dari || "kosong"}</del>
      {" → "}
      <ins className={cn(HIJAU, "no-underline")}>{p.ke || "kosong"}</ins>
    </>
  );
}

/** Isi baris yang dibuka: tabel sebelum/sesudah, atau daftar baris yang ditambah/dihapus. */
function Rincian({ a }: { a: Aktivitas }) {
  const ubah = daftarPerubahan(a);
  const banyakBagian = ubah.some((p) => p.bagian !== ubah[0].bagian);
  const kepala = ubah.length
    ? [...(banyakBagian ? ["Bagian"] : []), "Kolom", "Sebelum", "Sesudah"]
    : ["Bagian", a.jenis === "Hapus" ? "Isi saat dihapus" : "Isi"];
  const sel = "border-t border-border/70 px-3 py-2 align-top";
  const sisa = a.banyak - a.isi.length;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card text-xs">
      {/* Kepalanya sengaja tidak memakai <thead>: gaya .data-table thead milik tabel luar. */}
      <table className="w-full">
        <tbody>
          <tr>
            {kepala.map((k) => (
              <th key={k} scope="col" className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{k}</th>
            ))}
          </tr>
          {ubah.length > 0
            ? ubah.map((p, i) => (
                <tr key={i}>
                  {banyakBagian && <td className={sel}>{p.bagian}</td>}
                  <td className={cn(sel, "font-medium")}>{p.kolom}</td>
                  <td className={cn(sel, MERAH)}><del className="decoration-1">{p.dari || "kosong"}</del></td>
                  <td className={cn(sel, HIJAU)}>{p.ke || "kosong"}</td>
                </tr>
              ))
            : a.isi.map((b, i) => {
                const isi = b.baru ?? b.lama ?? {};
                return (
                  <tr key={i}>
                    <td className={cn(sel, "font-medium")}>
                      {namaBagian(b)}
                      {b.level && isi.kode ? <span className="font-normal text-muted-foreground"> · {String(isi.uraian ?? "")}</span> : null}
                    </td>
                    <td className={cn(sel, "tabular-nums")}>{(b.level && hitungan(b)) || "-"}</td>
                  </tr>
                );
              })}
        </tbody>
      </table>
      {sisa > 0 && <p className="border-t border-border/70 px-3 py-2 text-muted-foreground">dan {fmtN(sisa)} baris lain</p>}
    </div>
  );
}
