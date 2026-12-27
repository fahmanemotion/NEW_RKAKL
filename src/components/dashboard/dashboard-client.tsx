"use client";
import * as React from "react";
import {
  Search,
  ChevronRight,
  Loader2,
  Inbox,
  AlertTriangle,
  RotateCcw,
  Layers,
  ChevronsUpDown,
  Check,
} from "lucide-react";
import { Button, Card, CardHeader, SearchInput, SumberChip } from "@/components/ui";
import {
  JenisBelanjaCard,
  KategoriCard,
  TahapChart,
  TotalCard,
  type UsulanRingkas,
} from "@/components/dashboard/ringkasan";
import { Pagination } from "@/components/ui/pagination";
import { createClient } from "@/lib/supabase";
import { fetchAllStruktur } from "@/lib/fetch-struktur";
import { fmtN } from "@/lib/constants";
import { ambilHalaman } from "@/lib/paginasi";
import { TAHAP_ORDER, type TahapPagu } from "@/lib/tahap-pagu";
import type { UsulanStruktur } from "@/types/database";
import {
  buildDashboardRows,
  summarize,
  type DashAkunRow,
} from "@/lib/dashboard-data";

export type { UsulanRingkas };

const ALL = "__all__";
const BARIS_PER_HALAMAN = 25;

function KategoriChip({ k }: { k: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span
        className={`size-2 rounded-full ${k === "NON" ? "bg-peach-400" : "bg-brand-500"}`}
      />
      {k}
    </span>
  );
}

export function DashboardClient({
  usulanList,
  satkerNama,
}: {
  usulanList: UsulanRingkas[];
  satkerNama: string;
}) {
  // ── Tahun & Tahap ───────────────────────────────────────────────────────
  const years = React.useMemo(
    () =>
      Array.from(new Set(usulanList.map((u) => u.tahun))).sort((a, b) => b - a),
    [usulanList],
  );
  const [tahun, setTahun] = React.useState<number | null>(years[0] ?? null);

  const tahapList = React.useMemo(
    () =>
      usulanList
        .filter((u) => u.tahun === tahun)
        // Urut sesuai alur tahap (Kebutuhan, Indikatif, Anggaran, Alokasi),
        // DIBALIK: tahap terkini di atas; tahap yang sudah dilalui di bawah.
        .sort(
          (a, b) =>
            TAHAP_ORDER.indexOf(b.tahap as TahapPagu) -
            TAHAP_ORDER.indexOf(a.tahap as TahapPagu),
        ),
    [usulanList, tahun],
  );
  const [tahap, setTahap] = React.useState<string | null>(
    tahapList[0]?.tahap ?? null,
  );

  // Saat tahun berganti, set tahap ke pilihan pertama yang tersedia.
  React.useEffect(() => {
    const list = usulanList
      .filter((u) => u.tahun === tahun)
      .sort(
        (a, b) =>
          TAHAP_ORDER.indexOf(b.tahap as TahapPagu) -
          TAHAP_ORDER.indexOf(a.tahap as TahapPagu),
      );
    setTahap((prev) =>
      list.some((u) => u.tahap === prev) ? prev : (list[0]?.tahap ?? null),
    );
  }, [tahun, usulanList]);

  const usulan = React.useMemo(
    () => usulanList.find((u) => u.tahun === tahun && u.tahap === tahap) ?? null,
    [usulanList, tahun, tahap],
  );

  // ── Muat struktur usulan terpilih ───────────────────────────────────────
  const [rows, setRows] = React.useState<UsulanStruktur[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadErr, setLoadErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!usulan) {
      setRows([]);
      return;
    }
    let alive = true;
    setLoading(true);
    setLoadErr(null);
    // Hanya kolom yang dipakai agregasi dashboard (tanpa volume_rincian JSON &
    // kolom klaim) → payload jauh lebih kecil untuk usulan besar, muat lebih cepat.
    fetchAllStruktur(
      createClient(),
      usulan.id,
      "id, parent_id, level, kode, uraian, volume, satuan, harga, jumlah, sumber_dana, jenis_belanja",
    )
      .then((data) => {
        if (!alive) return;
        setRows(data as UsulanStruktur[]);
        setLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        console.error("Gagal memuat struktur usulan:", e);
        setRows([]);
        setLoadErr(
          (e as { message?: string })?.message ??
            "Gagal memuat data usulan. Coba muat ulang halaman.",
        );
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [usulan]);

  const akunRows = React.useMemo(() => buildDashboardRows(rows), [rows]);

  // ── Filter ──────────────────────────────────────────────────────────────
  const [fProg, setFProg] = React.useState(ALL);
  const [fKro, setFKro] = React.useState(ALL);
  const [fRo, setFRo] = React.useState(ALL);
  const [fKomponen, setFKomponen] = React.useState(ALL);
  const [fAkun, setFAkun] = React.useState(ALL);
  const [fSumber, setFSumber] = React.useState(ALL);
  const [fKategori, setFKategori] = React.useState(ALL);
  const [q, setQ] = React.useState("");

  // Reset filter ketika usulan berganti.
  React.useEffect(() => {
    setFProg(ALL);
    setFKro(ALL);
    setFRo(ALL);
    setFKomponen(ALL);
    setFAkun(ALL);
    setFSumber(ALL);
    setFKategori(ALL);
    setQ("");
  }, [usulan]);

  const opt = (m: Map<string, string> | undefined) =>
    m ? Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0])) : [];

  // Opsi filter BERTINGKAT (cascading): setiap filter anak hanya menampilkan
  // nilai yang masih relevan dengan pilihan induknya. Memilih Program otomatis
  // mempersempit KRO → RO → Komponen → Akun mengikuti data terpilih.
  const cascade = React.useMemo(() => {
    const progM = new Map<string, string>();
    const kroM = new Map<string, string>();
    const roM = new Map<string, string>();
    const kompM = new Map<string, string>();
    const akunM = new Map<string, string>();
    const lbl = (kode: string, uraian: string) =>
      uraian ? `${kode} — ${uraian}` : kode;
    for (const r of akunRows) {
      if (r.progKode) progM.set(r.progKode, lbl(r.progKode, r.progUraian));
      const okProg = fProg === ALL || r.progKode === fProg;
      if (okProg && r.kroKey) kroM.set(r.kroKey, lbl(r.kroKode, r.kroLabel));
      const okKro = okProg && (fKro === ALL || r.kroKey === fKro);
      if (okKro && r.roKey) roM.set(r.roKey, lbl(r.roKode, r.roLabel));
      const okRo = okKro && (fRo === ALL || r.roKey === fRo);
      if (okRo && r.komponenKey)
        kompM.set(r.komponenKey, lbl(r.komponenKode, r.komponenLabel));
      const okKomp = okRo && (fKomponen === ALL || r.komponenKey === fKomponen);
      if (okKomp && r.akunKode) akunM.set(r.akunKode, lbl(r.akunKode, r.akunUraian));
    }
    return { progM, kroM, roM, kompM, akunM };
  }, [akunRows, fProg, fKro, fRo, fKomponen]);

  // Saat induk berubah, kosongkan pilihan anak agar tidak ada filter "yatim".
  const onProg = (v: string) => { setFProg(v); setFKro(ALL); setFRo(ALL); setFKomponen(ALL); setFAkun(ALL); };
  const onKro = (v: string) => { setFKro(v); setFRo(ALL); setFKomponen(ALL); setFAkun(ALL); };
  const onRo = (v: string) => { setFRo(v); setFKomponen(ALL); setFAkun(ALL); };
  const onKomponen = (v: string) => { setFKomponen(v); setFAkun(ALL); };

  // Status & aksi reset filter (UI).
  const anyFilter =
    fProg !== ALL || fKro !== ALL || fRo !== ALL || fKomponen !== ALL ||
    fAkun !== ALL || fSumber !== ALL || fKategori !== ALL || q.trim() !== "";
  const resetFilters = () => {
    setFProg(ALL); setFKro(ALL); setFRo(ALL); setFKomponen(ALL);
    setFAkun(ALL); setFSumber(ALL); setFKategori(ALL); setQ("");
  };

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    const needleDigits = needle.replace(/[^0-9]/g, "");
    return akunRows.filter((r) => {
      if (fProg !== ALL && r.progKode !== fProg) return false;
      if (fKro !== ALL && r.kroKey !== fKro) return false;
      if (fRo !== ALL && r.roKey !== fRo) return false;
      if (fKomponen !== ALL && r.komponenKey !== fKomponen) return false;
      if (fAkun !== ALL && r.akunKode !== fAkun) return false;
      if (fSumber !== ALL && !r.sumberSet.includes(fSumber)) return false;
      if (fKategori !== ALL && !r.kategoriSet.includes(fKategori)) return false;
      if (needle) {
        const hay = `${r.kode} ${r.akunUraian} ${r.context}`.toLowerCase();
        const matchText = hay.includes(needle);
        const matchNum =
          needleDigits.length > 0 &&
          (String(Math.round(r.pagu)).includes(needleDigits) ||
            r.details.some((d) =>
              String(Math.round(d.pagu)).includes(needleDigits),
            ));
        if (!matchText && !matchNum) return false;
      }
      return true;
    });
  }, [akunRows, fProg, fKro, fRo, fKomponen, fAkun, fSumber, fKategori, q]);

  // Ringkasan & total selalu dari SELURUH hasil filter, bukan halaman aktif.
  const sum = React.useMemo(() => summarize(filtered), [filtered]);

  // ── Halaman tabel ────────────────────────────────────────────────────────
  const [halaman, setHalaman] = React.useState(1);
  const tabelRef = React.useRef<HTMLDivElement>(null);
  // Hasil filter berganti → kembali ke halaman 1 (disetel saat render agar
  // halaman lama tidak sempat berkedip).
  const [hasilLama, setHasilLama] = React.useState(filtered);
  if (hasilLama !== filtered) {
    setHasilLama(filtered);
    setHalaman(1);
  }
  const hal = React.useMemo(
    () => ambilHalaman(filtered, halaman, BARIS_PER_HALAMAN),
    [filtered, halaman],
  );
  const keHalaman = (n: number) => {
    setHalaman(n);
    tabelRef.current?.scrollTo({ top: 0 });
  };

  // ── Expand baris ─────────────────────────────────────────────────────────
  const [openIds, setOpenIds] = React.useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const noUsulan = usulanList.length === 0;
  const statusNow = usulan?.status ?? null;

  return (
    <div className="space-y-5">
      {noUsulan ? (
        <Card className="p-12 text-center">
          <h1 className="sr-only">{satkerNama}</h1>
          <Inbox className="mx-auto mb-3 size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Belum ada usulan anggaran. Mulai menyusun di menu{" "}
            <span className="font-medium text-primary">Penganggaran</span>.
          </p>
        </Card>
      ) : (
        <>
          {/* ── Ringkasan ──────────────────────────────────────────────── */}
          <div className="grid gap-5 xl:grid-cols-2">
            <TotalCard
              satkerNama={satkerNama}
              sum={sum}
              loading={loading}
              terfilter={anyFilter}
              status={statusNow}
              years={years}
              tahun={tahun}
              onTahun={setTahun}
              tahapList={tahapList}
              tahap={tahap}
              onTahap={setTahap}
            />
            <TahapChart tahun={tahun} list={tahapList} tahap={tahap} />
          </div>
          <div className="grid gap-5 lg:grid-cols-[1fr_1.6fr]">
            <JenisBelanjaCard sum={sum} loading={loading} />
            <KategoriCard sum={sum} loading={loading} />
          </div>

          {/* ── Daftar Usulan Kegiatan ─────────────────────────────────── */}
          <Card className="overflow-hidden">
            <CardHeader icon={<Layers />} title="Daftar Usulan Kegiatan" count={fmtN(filtered.length)}>
              {filtered.length > 0 && (
                <dl className="flex flex-wrap items-center gap-2 text-xs">
                  {/* Warna label = warna SumberChip; angkanya tetap warna teks utama. */}
                  {[
                    { label: "RM", value: sum.rm, cls: "text-brand-600 dark:text-brand-300" },
                    { label: "BLU", value: sum.blu, cls: "text-peach-700 dark:text-peach-300" },
                    { label: "SBSN", value: sum.sbsn, cls: "text-navy-500 dark:text-navy-200" },
                  ]
                    .filter((x) => x.value > 0)
                    .map((x) => (
                      <div key={x.label} className="flex gap-1.5 rounded-full border border-foreground/70 bg-muted px-3 py-1.5">
                        <dt className={`font-bold ${x.cls}`}>{x.label}</dt>
                        <dd className="font-semibold tabular-nums text-foreground">{fmtN(x.value)}</dd>
                      </div>
                    ))}
                  <div className="flex gap-1.5 rounded-full border border-primary bg-accent px-3 py-1.5 text-accent-foreground">
                    <dt>Total</dt>
                    <dd className="font-bold tabular-nums">{fmtN(sum.total)}</dd>
                  </div>
                </dl>
              )}
            </CardHeader>

            {/* Filter strip — grid sejajar:
                Kol1: Program / Komponen · Kol2: KRO / RO ·
                Kol3-4: Akun (atas) di atas Sumber+Kategori · Kol5: Reset / Cari */}
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2.5 px-5 pb-4 pt-1 lg:grid-cols-[2fr_2fr_0.85fr_0.85fr_minmax(250px,1.6fr)]">
              <FilterSelect className="lg:col-start-1 lg:row-start-1" label="Program" value={fProg} onChange={onProg} options={opt(cascade.progM)} />
              <FilterSelect className="lg:col-start-2 lg:row-start-1" label="KRO" value={fKro} onChange={onKro} options={opt(cascade.kroM)} />
              <FilterSelect className="lg:col-start-3 lg:col-span-2 lg:row-start-1" label="Akun" value={fAkun} onChange={setFAkun} options={opt(cascade.akunM)} />

              <FilterSelect className="lg:col-start-1 lg:row-start-2" label="Komponen" value={fKomponen} onChange={onKomponen} options={opt(cascade.kompM)} />
              <FilterSelect className="lg:col-start-2 lg:row-start-2" label="RO" value={fRo} onChange={onRo} options={opt(cascade.roM)} />
              <FilterSelect
                className="lg:col-start-3 lg:row-start-2"
                label="Sumber"
                value={fSumber}
                onChange={setFSumber}
                options={[["RM", "RM"], ["BLU", "BLU"], ["SBSN", "SBSN"]]}
              />
              <FilterSelect
                className="lg:col-start-4 lg:row-start-2"
                label="Kategori"
                value={fKategori}
                onChange={setFKategori}
                options={[["OPS", "Operasional"], ["NON", "Non Operasional"]]}
              />

              {anyFilter && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  className="h-9 self-end border-foreground/70 lg:col-start-5 lg:row-start-1 lg:justify-self-end"
                >
                  <RotateCcw className="size-3.5" />
                  Reset
                </Button>
              )}
              <SearchInput
                className="col-span-2 lg:col-span-1 lg:col-start-5 lg:row-start-2 [&_input]:h-9 [&_input]:border-foreground/70"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari kode, uraian, nilai…"
              />
            </div>

            {/* Tabel */}
            <div ref={tabelRef} className="max-h-[62vh] overflow-auto px-3 pb-3">
              <table className="data-table kepala-warna text-sm">
                <thead>
                  <tr>
                    <th className="px-3">Kode</th>
                    <th className="px-3">Uraian / Akun</th>
                    <th className="px-3">Sumber</th>
                    <th className="px-3">Kategori</th>
                    <th className="whitespace-nowrap px-3 text-right">Pagu Usulan</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-12 text-center">
                        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
                      </td>
                    </tr>
                  ) : loadErr ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-12 text-center text-sm text-destructive">
                        <AlertTriangle className="mx-auto mb-2 size-6" />
                        {loadErr}
                      </td>
                    </tr>
                  ) : !usulan ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-12 text-center text-muted-foreground">
                        <Inbox className="mx-auto mb-2 size-6" />
                        Pilih Tahun &amp; Tahap Pagu untuk menampilkan usulan.
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-12 text-center text-muted-foreground">
                        <Inbox className="mx-auto mb-2 size-6" />
                        {akunRows.length === 0
                          ? "Usulan ini belum memiliki data anggaran."
                          : "Tidak ada data yang cocok dengan filter."}
                      </td>
                    </tr>
                  ) : (
                    hal.isi.map((r) => {
                      const open = openIds.has(r.id);
                      const hasDetails = r.details.length > 0;
                      return (
                        <React.Fragment key={r.id}>
                          <tr
                            onClick={() => hasDetails && toggle(r.id)}
                            className={hasDetails ? "cursor-pointer" : undefined}
                          >
                            <td className="whitespace-nowrap px-3 py-2.5 align-top tabular-nums text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                {hasDetails && (
                                  <ChevronRight
                                    className={`size-3 transition-transform ${open ? "rotate-90" : ""}`}
                                  />
                                )}
                                {r.kode || "—"}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <div className="font-medium leading-snug">
                                {r.akunKode} — {r.akunUraian}
                              </div>
                              {r.context && (
                                <div className="text-[11px] text-muted-foreground">{r.context}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <div className="flex flex-wrap gap-1">
                                {r.sumberSet.length ? (
                                  r.sumberSet.map((s) => <SumberChip key={s} s={s} />)
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <div className="flex flex-wrap gap-1">
                                {r.kategoriSet.length ? (
                                  r.kategoriSet.map((k) => <KategoriChip key={k} k={k} />)
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right align-top text-xs tabular-nums">
                              {fmtN(r.pagu)}
                            </td>
                          </tr>
                          {open &&
                            r.details.map((d) => (
                              <tr key={d.id} className="text-xs [&>td]:!rounded-none [&>td]:bg-muted/50">
                                <td className="px-3 py-1.5"></td>
                                <td className="px-3 py-1.5 pl-6 text-muted-foreground">
                                  <span className="mr-1 text-muted-foreground/60">↳</span>
                                  {d.uraian}
                                  {d.volume != null && (
                                    <span className="ml-1 text-muted-foreground/70">
                                      ({fmtN(d.volume)} {d.satuan ?? ""} × {fmtN(d.harga)})
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-1.5">
                                  {d.sumber !== "-" ? <SumberChip s={d.sumber} /> : "—"}
                                </td>
                                <td className="px-3 py-1.5">
                                  {d.kategori !== "-" ? <KategoriChip k={d.kategori} /> : "—"}
                                </td>
                                <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">
                                  {fmtN(d.pagu)}
                                </td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {!loading && !loadErr && filtered.length > 0 && (
              <Pagination
                info={hal}
                total={filtered.length}
                onChange={keHalaman}
                label="Halaman daftar usulan kegiatan"
              />
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [hi, setHi] = React.useState(0);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const [popW, setPopW] = React.useState<number>(0);

  // Tutup saat klik di luar; fokuskan input saat terbuka.
  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQ("");
      }
    };
    document.addEventListener("mousedown", onDoc);
    setPopW(btnRef.current?.getBoundingClientRect().width ?? 0);
    setTimeout(() => inputRef.current?.focus(), 0);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const all: [string, string][] = React.useMemo(
    () => [[ALL, "Semua"], ...options],
    [options],
  );
  const filtered = React.useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return all;
    return all.filter(([v, lbl]) => v.toLowerCase().includes(t) || lbl.toLowerCase().includes(t));
  }, [all, q]);

  // Reset sorotan tiap kali daftar hasil berubah, dan jaga agar tak melebihi
  // batas.
  React.useEffect(() => {
    setHi((h) => (filtered.length === 0 ? 0 : Math.min(h, filtered.length - 1)));
  }, [filtered.length]);

  // Pastikan opsi tersorot terlihat saat bernavigasi dengan panah.
  React.useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[hi] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [hi, open]);

  const selectedLabel =
    value === ALL ? "Semua" : (options.find(([v]) => v === value)?.[1] ?? value);

  function pick(v: string) {
    onChange(v);
    setOpen(false);
    setQ("");
  }

  return (
    <div className={className}>
      <label className="mb-1 block pl-3.5 text-[11px] font-medium text-muted-foreground">{label}</label>
      <div ref={wrapRef} className="relative">
        <button
          ref={btnRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex h-9 w-full min-w-0 items-center justify-between gap-1 rounded-full border border-foreground/70 bg-muted px-3.5 text-left text-[13px] transition-colors hover:border-primary hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className={`truncate ${value === ALL ? "text-muted-foreground" : ""}`}>
            {selectedLabel}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
        </button>
        {open && (
          <div
            className="absolute left-0 top-full z-50 mt-1.5 animate-pop-in overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl shadow-navy-950/10"
            style={{ width: Math.max(popW, 240) }}
          >
            <div className="flex items-center gap-1.5 border-b border-border bg-card px-3 py-2">
              <Search className="size-3.5 shrink-0 opacity-50" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHi((h) => Math.min(h + 1, filtered.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHi((h) => Math.max(h - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    const it = filtered[hi];
                    if (it) pick(it[0]);
                  } else if (e.key === "Escape") {
                    setOpen(false);
                    setQ("");
                  }
                }}
                placeholder="Cari…"
                className="h-6 w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              />
            </div>
            <ul
              ref={listRef}
              role="listbox"
              className="max-h-64 overflow-y-auto bg-card py-1 text-xs"
            >
              {filtered.length === 0 ? (
                <li className="px-2 py-2 text-muted-foreground">Tidak ditemukan.</li>
              ) : (
                filtered.map(([v, lbl], i) => {
                  const selected = v === value;
                  const active = i === hi;
                  return (
                    <li
                      key={v}
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHi(i)}
                      onClick={() => pick(v)}
                      className={`flex cursor-pointer items-center gap-1.5 px-3 py-2 ${
                        active ? "bg-primary/10" : ""
                      } ${selected ? "font-medium text-primary" : ""}`}
                      title={lbl}
                    >
                      <Check
                        className={`size-3.5 shrink-0 ${selected ? "opacity-100" : "opacity-0"}`}
                      />
                      <span className="truncate">{lbl}</span>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
