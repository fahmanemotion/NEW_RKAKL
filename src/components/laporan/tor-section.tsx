"use client";
import * as React from "react";
import { AlertTriangle, FileText, FileUp, FolderDown, Download, Loader2, Inbox, ChevronRight, ChevronsUpDown, Check, Search, Pencil, Eye, Save } from "lucide-react";
import { Button, Card, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import { listTorKomponen, buildTorForKomponen, type TorKomponenItem } from "@/lib/tor-data";
import { saveTorTemplateForUsulan, listIndeksPustaka, type IndeksPustaka } from "@/lib/tor-isi-api";
import { cocokkanBank, statusTor, type StatusTor } from "@/lib/tor-cocok";
import { NAMA_BAGIAN, type BagianTor } from "@/lib/tor-bank";
import { downloadBlob } from "@/lib/unduh-berkas";
import { TorEditor } from "@/components/laporan/tor-editor";
import { TorPreviewModal } from "@/components/laporan/tor-preview";
import { TorBankImport } from "@/components/referensi/tor-bank-import";

interface ComboOpt {
  value: string;
  label: string;
}

/**
 * Dropdown pencari generik (combobox): kotak cari + daftar digulir + centang
 * pilihan + footer jumlah. Baris "Semua" selalu di atas untuk mereset.
 */
function SearchCombo({
  options,
  value,
  onChange,
  allLabel,
}: {
  options: ComboOpt[];
  value: string; // "" = semua
  onChange: (v: string) => void;
  allLabel: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onEsc);
    setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.label.toLowerCase().includes(s));
  }, [options, q]);

  const current = options.find((o) => o.value === value);
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-full border border-input bg-card px-4 text-left text-sm transition-colors hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-ring"
      >
        <span className="truncate">{current ? current.label : allLabel}</span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </button>
      {open && (
        <div className="absolute left-0 z-50 mt-1 w-[min(560px,92vw)] overflow-hidden rounded-lg border bg-card text-card-foreground shadow-lg">
          <div className="flex items-center gap-2 border-b px-2.5 py-1.5">
            <Search className="size-4 shrink-0 opacity-50" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode / uraian…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul className="max-h-64 overflow-y-auto py-1">
            <li>
              <button
                type="button"
                onClick={() => pick("")}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-accent",
                  value === "" && "bg-accent/60 font-medium",
                )}
              >
                <Check className={cn("size-3.5 shrink-0", value === "" ? "opacity-100" : "opacity-0")} />
                <span className="truncate">{allLabel}</span>
              </button>
            </li>
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted-foreground">Tidak ditemukan.</li>
            )}
            {filtered.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  onClick={() => pick(o.value)}
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-accent",
                    o.value === value && "bg-accent/60 font-medium",
                  )}
                >
                  <Check className={cn("size-3.5 shrink-0", o.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{o.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="border-t px-3 py-1 text-[11px] text-muted-foreground">
            {filtered.length} dari {options.length} item
          </div>
        </div>
      )}
    </div>
  );
}

const STATUS: Record<StatusTor, { label: string; warna: string; arti: string }> = {
  sendiri: {
    label: "Diisi sendiri",
    warna: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
    arti: "Narasinya sudah disimpan pada usulan ini.",
  },
  siap: {
    label: "Siap",
    warna: "bg-brand-100 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300",
    arti: "Narasinya diambil otomatis dari pustaka.",
  },
  periksa: {
    label: "Perlu diperiksa",
    warna: "bg-peach-100 text-peach-800 dark:bg-peach-900/40 dark:text-peach-200",
    arti: "Narasinya diambil otomatis, tetapi ada bagian yang perlu Anda baca. Buka Isi, sesuaikan, lalu Simpan.",
  },
  kosong: {
    label: "Belum ada narasi",
    warna: "bg-muted text-muted-foreground",
    arti: "Buka Isi untuk menyalin dari naskah yang mirip atau menulis sendiri.",
  },
};
type Saring = "" | "siap" | "periksa" | "kosong";
const kelompok = (s: StatusTor): Saring => (s === "sendiri" ? "siap" : s);

export interface TorUsulanOpt {
  id: string;
  tahun: number;
  tahap: string;
  satkerNama: string;
}

export function TorSection({ usulanList }: { usulanList: TorUsulanOpt[] }) {
  const [usulanId, setUsulanId] = React.useState<string>(usulanList[0]?.id ?? "");
  const [items, setItems] = React.useState<TorKomponenItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [kroFilter, setKroFilter] = React.useState<string>(""); // "" = semua
  const [kompFilter, setKompFilter] = React.useState<string>(""); // "" = semua
  const [editKomp, setEditKomp] = React.useState<TorKomponenItem | null>(null);
  const [preview, setPreview] = React.useState<{ blob: Blob; filename: string } | null>(null);
  const [previewBusy, setPreviewBusy] = React.useState<string | null>(null);
  // Template isi TOR (reusable lintas usulan): status simpan + kunci yang sudah punya template.
  const [savingTmpl, setSavingTmpl] = React.useState(false);
  const [tmplMsg, setTmplMsg] = React.useState<string | null>(null);
  const [pustaka, setPustaka] = React.useState<IndeksPustaka[] | null>(null); // null = belum termuat
  const [impor, setImpor] = React.useState(false);
  const [peringatan, setPeringatan] = React.useState<string | null>(null);
  const [saring, setSaring] = React.useState<Saring>("");
  const [massal, setMassal] = React.useState<{ n: number; total: number } | null>(null);

  const refreshTmplKeys = React.useCallback(() => {
    listIndeksPustaka().then(setPustaka).catch(() => {});
  }, []);
  React.useEffect(() => {
    refreshTmplKeys();
  }, [refreshTmplKeys]);

  async function onSaveTemplate() {
    if (!usulanId || items.length === 0) return;
    // Menulis BALIK ke pustaka Referensi → NARASI TOR. Ini satu-satunya jalur
    // dari Laporan yang mengubah pustaka, jadi harus disengaja: penyimpanan
    // narasi biasa (tombol Simpan di form Isi TOR) tidak pernah menyentuhnya.
    if (
      !confirm(
        "Naikkan narasi usulan ini menjadi acuan di Referensi → NARASI TOR?\n\n" +
          "Narasi pustaka untuk komponen berkode sama akan DITIMPA, dan itu menjadi " +
          "isian otomatis bagi usulan/tahun berikutnya.\n\n" +
          "Narasi usulan tahun lain tidak terpengaruh. Lanjutkan?",
      )
    )
      return;
    setSavingTmpl(true);
    setTmplMsg(null);
    setErr(null);
    try {
      const { saved } = await saveTorTemplateForUsulan(
        usulanId,
        items.map((i) => ({ id: i.id, uraian: i.uraian, kodeLengkap: i.kodeLengkap })),
      );
      setTmplMsg(
        saved > 0
          ? `${saved} narasi tersimpan sebagai acuan di Referensi → NARASI TOR.`
          : "Belum ada narasi terisi untuk disimpan. Klik “Isi” pada komponen dan simpan narasinya dulu.",
      );
      refreshTmplKeys();
    } catch (e) {
      setErr("Gagal menyimpan acuan: " + (e as Error).message);
    } finally {
      setSavingTmpl(false);
    }
  }

  React.useEffect(() => {
    if (!usulanId) {
      setItems([]);
      return;
    }
    let alive = true;
    setLoading(true);
    setErr(null);
    setKroFilter("");
    setKompFilter("");
    setSaring("");
    setPeringatan(null);
    setTmplMsg(null);
    listTorKomponen(usulanId)
      .then((rows) => {
        if (alive) setItems(rows);
      })
      .catch((e) => alive && setErr((e as Error).message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [usulanId]);

  /** Bagian yang kosong tidak boleh lolos diam-diam ke dokumen jadi. */
  function ingatkanKosong(k: TorKomponenItem, kosong: BagianTor[]) {
    setPeringatan(
      kosong.length
        ? `TOR ${k.uraian} masih kosong di bagian ${kosong.map((b) => NAMA_BAGIAN[b]).join(", ")}. Klik Isi pada komponen itu untuk melengkapinya.`
        : null,
    );
  }

  async function onPreview(k: TorKomponenItem) {
    setPreviewBusy(k.id);
    setErr(null);
    try {
      const { tokens, logo, filename, rab, narasi, tahapan, kosong } = await buildTorForKomponen(usulanId, k.id);
      const { generateTorDocx } = await import("@/lib/tor-generate");
      const blob = generateTorDocx(tokens, logo, rab, narasi, tahapan);
      setPreview({ blob, filename });
      ingatkanKosong(k, kosong);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPreviewBusy(null);
    }
  }

  async function onDownload(k: TorKomponenItem) {
    setBusyId(k.id);
    setErr(null);
    try {
      const { tokens, logo, filename, rab, narasi, tahapan, kosong } = await buildTorForKomponen(usulanId, k.id);
      const { generateTorDocx } = await import("@/lib/tor-generate");
      const blob = generateTorDocx(tokens, logo, rab, narasi, tahapan);
      downloadBlob(blob, filename);
      ingatkanKosong(k, kosong);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  // Keadaan tiap komponen: narasi milik usulan ini, atau naskah pustaka yang cocok.
  const status = React.useMemo(
    () =>
      new Map(
        items.map((it) => [it.id, statusTor(it.sendiri, cocokkanBank(pustaka ?? [], { kode: it.kodeLengkap, nama: it.uraian }))]),
      ),
    [items, pustaka],
  );

  // Opsi KRO unik (induk filter).
  const kroOptions = React.useMemo(() => {
    const seen = new Map<string, { id: string; kode: string; uraian: string }>();
    for (const it of items) {
      if (it.kroId && !seen.has(it.kroId))
        seen.set(it.kroId, { id: it.kroId, kode: it.kroKode, uraian: it.kroUraian });
    }
    return [...seen.values()].sort((a, b) =>
      a.kode.localeCompare(b.kode, "id", { numeric: true, sensitivity: "base" }),
    );
  }, [items]);

  // Opsi Komponen mengikuti KRO terpilih.
  const kompOptions = React.useMemo(
    () => items.filter((it) => !kroFilter || it.kroId === kroFilter),
    [items, kroFilter],
  );

  // Tersaring oleh KRO + Komponen; jumlah per status dihitung dari sini.
  const terpilih = React.useMemo(
    () =>
      items.filter(
        (it) => (!kroFilter || it.kroId === kroFilter) && (!kompFilter || it.id === kompFilter),
      ),
    [items, kroFilter, kompFilter],
  );
  const jumlah = { "": terpilih.length, siap: 0, periksa: 0, kosong: 0 };
  for (const it of terpilih) jumlah[kelompok(status.get(it.id)!)]++;
  const filtered = terpilih.filter((it) => !saring || kelompok(status.get(it.id)!) === saring);
  const bisaDibuat = filtered.filter((it) => status.get(it.id) !== "kosong");

  async function onUnduhSemua() {
    const u = usulanList.find((x) => x.id === usulanId);
    setMassal({ n: 0, total: bisaDibuat.length });
    setErr(null);
    setPeringatan(null);
    try {
      const { buatZipTor } = await import("@/lib/tor-massal");
      const { zip, belumLengkap } = await buatZipTor(
        usulanId,
        bisaDibuat.map((it) => ({ id: it.id, periksa: status.get(it.id) === "periksa" })),
        (n) => setMassal({ n, total: bisaDibuat.length }),
      );
      downloadBlob(zip, `TOR_${u?.tahun ?? ""}_${u?.tahap ?? ""}.zip`);
      if (belumLengkap.length)
        setPeringatan(`${belumLengkap.length} TOR masih punya bagian kosong dan ditaruh di folder “Perlu diperiksa”: ${belumLengkap.join(", ")}.`);
    } catch (e) {
      setErr("Gagal membuat TOR: " + (e as Error).message);
    } finally {
      setMassal(null);
    }
  }

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <FileText className="size-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold">Cetak TOR / KAK per Komponen</h2>
          <p className="text-xs text-muted-foreground">
            Dokumen Word lengkap: narasi dari pustaka, angka dan sumber dana dari kertas kerja.
          </p>
        </div>
      </div>

      <label className="mb-3 block">
        <span className="mb-1 block text-xs font-medium text-muted-foreground">Pilih Usulan</span>
        <Select value={usulanId} onChange={(e) => setUsulanId(e.target.value)} className="w-full max-w-lg">
          <option value="">— pilih usulan —</option>
          {usulanList.map((u) => (
            <option key={u.id} value={u.id}>
              {u.satkerNama} · TA {u.tahun} · {u.tahap}
            </option>
          ))}
        </Select>
      </label>

      {pustaka && !pustaka.some((p) => p.sumber) && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-peach-300 bg-peach-50 px-4 py-3 dark:border-peach-800 dark:bg-peach-950/30">
          <AlertTriangle className="size-5 shrink-0 text-peach-600" />
          <p className="min-w-0 flex-1 basis-60 text-sm">
            <strong>Narasi TOR masih kosong karena Bank TOR belum diimpor.</strong> Impor sekali saja, lalu TOR semua
            tahun dan tahap terisi otomatis.
          </p>
          <Button onClick={() => setImpor(true)}>
            <FileUp /> Impor Bank TOR
          </Button>
        </div>
      )}

      {items.length > 0 && (
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Filter KRO</span>
            <SearchCombo
              options={kroOptions.map((k) => ({ value: k.id, label: `${k.kode} — ${k.uraian}` }))}
              value={kroFilter}
              onChange={(v) => {
                setKroFilter(v);
                setKompFilter(""); // reset komponen saat KRO berubah
              }}
              allLabel="Semua KRO"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Filter Komponen</span>
            <SearchCombo
              options={kompOptions.map((k) => ({
                value: k.id,
                label: `${k.roKode} · ${k.kode} — ${k.uraian}`,
              }))}
              value={kompFilter}
              onChange={setKompFilter}
              allLabel="Semua Komponen"
            />
          </label>
        </div>
      )}

      {items.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              ["", "Semua"],
              ["siap", "Siap"],
              ["periksa", "Perlu diperiksa"],
              ["kosong", "Belum ada narasi"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={saring === id}
              onClick={() => setSaring(id)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                saring === id
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              {label} <span className="tabular-nums">{jumlah[id]}</span>
            </button>
          ))}
          <Button className="w-full sm:ml-auto sm:w-auto" onClick={onUnduhSemua} disabled={!!massal || bisaDibuat.length === 0}>
            {massal ? <Loader2 className="animate-spin" /> : <FolderDown />}
            <span className="tabular-nums" aria-live="polite">
              {massal ? `Membuat ${massal.n} / ${massal.total}` : bisaDibuat.length ? `Unduh ${bisaDibuat.length} TOR (ZIP)` : "Unduh TOR (ZIP)"}
            </span>
          </Button>
        </div>
      )}

      {err && <p className="mb-2 text-xs text-destructive">{err}</p>}
      {peringatan && (
        <p role="status" className="mb-3 flex items-start gap-2 rounded-xl border border-peach-300 bg-peach-50 px-3 py-2 text-xs dark:border-peach-800 dark:bg-peach-950/30">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-peach-600" /> {peringatan}
        </p>
      )}

      <div className="rounded-xl border border-border">
        {loading ? (
          <div className="grid place-items-center py-10 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="grid place-items-center gap-2 py-10 text-center text-sm text-muted-foreground">
            <Inbox className="size-6" />
            {usulanId ? "Tidak ada komponen sesuai filter." : "Pilih usulan untuk menampilkan komponen."}
          </div>
        ) : (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {filtered.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-2 px-3 py-2 sm:flex-nowrap sm:py-1.5">
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] sm:flex-nowrap">
                    <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">{k.kode}</span>
                    <span className="min-w-0 font-medium sm:truncate">{k.uraian}</span>
                    <span
                      className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none", STATUS[status.get(k.id)!].warna)}
                      title={STATUS[status.get(k.id)!].arti}
                    >
                      {STATUS[status.get(k.id)!].label}
                    </span>
                    {!k.volume && (
                      <span
                        className="shrink-0 text-[10px] font-medium text-peach-700 dark:text-peach-300"
                        title="Isi volume komponen di Penganggaran. Selama kosong, volume pada TOR tampil sebagai ……"
                      >
                        volume kosong
                      </span>
                    )}
                  </div>
                  {(k.kroUraian || k.roUraian) && (
                    <div className="flex items-center gap-1 truncate text-[10px] leading-tight text-muted-foreground">
                      <span className="truncate">{k.kroUraian}</span>
                      {k.roUraian && <ChevronRight className="size-2.5 shrink-0" />}
                      <span className="truncate">{k.roUraian}</span>
                    </div>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 px-2"
                  onClick={() => setEditKomp(k)}
                >
                  <Pencil className="size-3.5" /> Isi
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 px-2"
                  onClick={() => onPreview(k)}
                  disabled={previewBusy === k.id}
                >
                  {previewBusy === k.id ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />}
                  Pratinjau
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 px-2"
                  onClick={() => onDownload(k)}
                  disabled={busyId === k.id}
                >
                  {busyId === k.id ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                  TOR
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {filtered.length > 0 && (
        <p className="mt-1.5 text-[11px] text-muted-foreground">{filtered.length} komponen ditampilkan.</p>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        TOR berstatus Siap bisa langsung diunduh. Klik <span className="font-medium">Isi</span> hanya bila ingin mengubah
        narasi, jadwal, atau sumber dananya untuk usulan ini.
      </p>
      {items.some((it) => it.sendiri !== "belum") && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button size="sm" variant="outline" className="shrink-0" onClick={onSaveTemplate} disabled={savingTmpl}>
            {savingTmpl ? <Loader2 className="animate-spin" /> : <Save />}
            Jadikan acuan tahun berikutnya
          </Button>
          <span className="w-full text-xs text-muted-foreground sm:w-auto sm:min-w-0 sm:flex-1">
            {tmplMsg ?? "Menyalin narasi yang Anda isi sendiri ke Referensi → NARASI TOR dan menimpa naskah lamanya."}
          </span>
        </div>
      )}
      <TorEditor
        open={!!editKomp}
        onClose={() => setEditKomp(null)}
        usulanId={usulanId}
        komponen={editKomp}
        pustaka={pustaka ?? []}
        onSaved={(id, sendiri, sumberDana) =>
          setItems((s) => s.map((it) => (it.id === id ? { ...it, sendiri, sumberDana } : it)))
        }
      />
      {impor && (
        <TorBankImport
          kunciAda={new Set((pustaka ?? []).map((p) => p.komponen_key))}
          onClose={() => { setImpor(false); refreshTmplKeys(); }}
          onSelesai={() => { setImpor(false); refreshTmplKeys(); }}
        />
      )}
      <TorPreviewModal
        open={!!preview}
        onClose={() => setPreview(null)}
        blob={preview?.blob ?? null}
        filename={preview?.filename ?? "TOR.docx"}
      />
    </Card>
  );
}
