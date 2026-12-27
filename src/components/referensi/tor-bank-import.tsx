"use client";
import * as React from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, FileUp, Loader2, Save, XCircle } from "lucide-react";
import { Badge, Button, SearchInput } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { BAGIAN_TOR, NAMA_BAGIAN, perluDiperiksa, type CatatanTor } from "@/lib/tor-bank";
import { bacaBankTor, type BerkasGagal, type BerkasTerurai } from "@/lib/tor-bank-berkas";
import { kunciBank } from "@/lib/tor-cocok";
import { simpanBankTor } from "@/lib/tor-isi-api";

type Saring = "semua" | "siap" | "periksa" | "gagal";
interface Baris extends BerkasTerurai {
  kunci: string;
  periksa: boolean;
  sudahAda: boolean;
}

/** Daftar catatan pembersihan naskah; dipakai juga di editor TOR. */
export function DaftarCatatan({ catatan }: { catatan: CatatanTor[] }) {
  if (!catatan.length) return null;
  return (
    <ul className="space-y-1.5 text-xs">
      {catatan.map((c, i) => (
        <li key={i} className="flex items-start gap-1.5">
          {c.tingkat === "periksa" ? (
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-peach-600" aria-label="Perlu diperiksa" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label="Info" />
          )}
          <span className="min-w-0">
            {c.bagian && <strong className="font-medium">{NAMA_BAGIAN[c.bagian]}: </strong>}
            {c.pesan}
            {c.kutipan && <span className="block break-words text-muted-foreground">“{c.kutipan}”</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Teks naskah dengan penanda ({KAMPUS}, …) disorot. */
function TeksPenanda({ teks }: { teks: string }) {
  return (
    <div className="space-y-1 text-xs leading-relaxed">
      {teks.split("\n").map((b, i) => {
        const sub = b.startsWith("## ");
        return (
          <p key={i} className={cn(sub && "pt-1 font-semibold", b.startsWith("- ") && "pl-3")}>
            {(sub ? b.slice(3) : b).split(/(\{[A-Z_]+\})/).map((s, j) =>
              /^\{[A-Z_]+\}$/.test(s) ? (
                <mark key={j} className="rounded bg-brand-100 px-1 text-brand-800 dark:bg-brand-900 dark:text-brand-200">{s}</mark>
              ) : (
                s
              ),
            )}
          </p>
        );
      })}
    </div>
  );
}

export function TorBankImport({
  kunciAda,
  onClose,
  onSelesai,
}: {
  /** Kunci naskah yang sudah ada di pustaka → tidak dicentang agar tak tertimpa. */
  kunciAda: Set<string>;
  onClose: () => void;
  onSelesai: () => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [maju, setMaju] = React.useState<{ n: number; total: number } | null>(null);
  const [baris, setBaris] = React.useState<Baris[] | null>(null);
  const [gagal, setGagal] = React.useState<BerkasGagal[]>([]);
  const [pilih, setPilih] = React.useState<Set<string>>(new Set());
  const [saring, setSaring] = React.useState<Saring>("semua");
  const [q, setQ] = React.useState("");
  const [buka, setBuka] = React.useState<string | null>(null);
  const [simpan, setSimpan] = React.useState<number | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const sibuk = maju !== null || simpan !== null;

  async function baca(files: File[]) {
    if (!files.length) return;
    setErr(null);
    setMaju({ n: 0, total: 0 });
    try {
      const r = await bacaBankTor(files, (n, total) => setMaju({ n, total }));
      const b = r.terurai.map((t) => {
        const kunci = kunciBank(t.hasil.kode, t.hasil.nama);
        return { ...t, kunci, periksa: perluDiperiksa(t.hasil.catatan), sudahAda: kunciAda.has(kunci) };
      });
      setBaris(b);
      setGagal(r.gagal);
      setPilih(new Set(b.filter((x) => !x.sudahAda).map((x) => x.kunci)));
      if (!b.length) setErr("Tidak ada naskah TOR yang bisa dibaca dari berkas tersebut.");
    } catch (e) {
      setErr("Gagal membaca berkas: " + (e as Error).message);
    } finally {
      setMaju(null);
    }
  }

  async function onSimpan() {
    const daftar = (baris ?? []).filter((b) => pilih.has(b.kunci));
    setSimpan(0);
    setErr(null);
    try {
      await simpanBankTor(daftar, setSimpan);
      onSelesai();
    } catch (e) {
      setErr("Gagal menyimpan: " + (e as Error).message + ". Naskah yang sudah tersimpan aman; ulangi untuk melanjutkan.");
      setSimpan(null);
    }
  }

  const nPeriksa = baris?.filter((b) => b.periksa).length ?? 0;
  const nAda = baris?.filter((b) => b.sudahAda).length ?? 0;
  const s = q.trim().toLowerCase();
  const tampil = (baris ?? []).filter(
    (b) =>
      (saring === "semua" || (saring === "periksa") === b.periksa) &&
      (!s || `${b.hasil.kode} ${b.hasil.nama} ${b.hasil.asal}`.toLowerCase().includes(s)),
  );
  const semuaTercentang = tampil.length > 0 && tampil.every((b) => pilih.has(b.kunci));

  function centang(kunci: string[], on: boolean) {
    setPilih((p) => {
      const x = new Set(p);
      for (const k of kunci) if (on) x.add(k); else x.delete(k);
      return x;
    });
  }

  const tab = (id: Saring, label: string, n: number) => (
    <button
      type="button"
      onClick={() => setSaring(id)}
      aria-pressed={saring === id}
      className={cn(
        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        saring === id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {label} <span className="tabular-nums">{n}</span>
    </button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      dismissable={!sibuk}
      className="max-w-4xl"
      title="Impor Bank TOR"
      footer={
        <>
          {err && <p className="mr-auto self-center text-xs text-destructive">{err}</p>}
          <Button variant="outline" onClick={onClose} disabled={sibuk}>Batal</Button>
          {!!baris?.length && (
            <Button onClick={onSimpan} disabled={sibuk || pilih.size === 0}>
              {simpan !== null ? <Loader2 className="animate-spin" /> : <Save />}
              {simpan !== null ? `Menyimpan ${simpan} / ${pilih.size}` : `Simpan ${pilih.size} naskah`}
            </Button>
          )}
        </>
      }
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".docx,.doc,.zip"
        className="hidden"
        onChange={(e) => {
          const f = [...(e.target.files ?? [])];
          e.target.value = "";
          void baca(f);
        }}
      />
      {maju ? (
        <div className="grid place-items-center gap-3 py-14 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-6 animate-spin text-primary" />
          {maju.total ? `Membaca ${maju.n} dari ${maju.total} naskah…` : "Membuka berkas…"}
        </div>
      ) : !baris?.length ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void baca([...e.dataTransfer.files]);
          }}
          className="grid w-full place-items-center gap-2 rounded-2xl border-2 border-dashed border-input px-4 py-12 text-center transition-colors hover:border-primary hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FileUp className="size-8 text-primary" />
          <span className="text-sm font-medium">Pilih atau seret berkas TOR ke sini</span>
          <span className="max-w-md text-xs text-muted-foreground">
            Bisa banyak berkas .docx sekaligus, atau satu berkas .zip hasil unduhan folder Google Drive.
            Hasilnya ditampilkan dulu; tidak ada yang tersimpan sebelum Anda menekan Simpan.
          </span>
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {tab("semua", "Semua", baris.length)}
            {tab("siap", "Siap", baris.length - nPeriksa)}
            {tab("periksa", "Perlu diperiksa", nPeriksa)}
            {gagal.length > 0 && tab("gagal", "Tidak diimpor", gagal.length)}
            <SearchInput className="min-w-[180px] flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode, nama, atau asal…" />
          </div>
          {nAda > 0 && (
            <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
              {nAda} naskah sudah ada di pustaka dan tidak dicentang. Centang bila ingin menimpanya dengan versi baru.
            </p>
          )}
          {saring === "gagal" ? (
            <ul className="divide-y divide-border rounded-xl border border-border text-xs">
              {gagal.map((g, i) => (
                <li key={i} className="flex items-start gap-2 px-3 py-2">
                  <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                  <span className="min-w-0"><span className="break-words font-medium">{g.sumber}</span><span className="block text-muted-foreground">{g.alasan}</span></span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-border">
              <label className="flex items-center gap-3 border-b border-border px-3 py-2 text-xs text-muted-foreground">
                <input type="checkbox" className="size-4 accent-primary" checked={semuaTercentang} onChange={(e) => centang(tampil.map((b) => b.kunci), e.target.checked)} />
                Pilih semua yang tampil ({tampil.length})
              </label>
              <ul className="max-h-[48vh] divide-y divide-border overflow-y-auto">
                {tampil.map((b) => (
                  <li key={b.kunci}>
                    <div className="flex items-center gap-3 px-3 py-2">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-primary"
                        aria-label={`Impor ${b.hasil.nama}`}
                        checked={pilih.has(b.kunci)}
                        onChange={(e) => centang([b.kunci], e.target.checked)}
                      />
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-expanded={buka === b.kunci}
                        onClick={() => setBuka(buka === b.kunci ? null : b.kunci)}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-[13px] font-medium">{b.hasil.nama}</span>
                          <span className="block text-[11px] tabular-nums text-muted-foreground">
                            {b.hasil.kode || "tanpa kode"} · {BAGIAN_TOR.filter((x) => b.hasil.narasi[x]).length}/{BAGIAN_TOR.length} bagian
                          </span>
                        </span>
                        {b.sudahAda && <Badge className="shrink-0 bg-muted text-muted-foreground">sudah ada</Badge>}
                        <Badge className={cn("shrink-0", b.periksa ? "bg-peach-100 text-peach-800 dark:bg-peach-900/40 dark:text-peach-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200")}>
                          {b.periksa ? "Perlu diperiksa" : "Siap"}
                        </Badge>
                        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", buka === b.kunci && "rotate-180")} />
                      </button>
                    </div>
                    {buka === b.kunci && (
                      <div className="space-y-3 border-t border-border bg-muted/40 px-4 py-3">
                        <DaftarCatatan catatan={b.hasil.catatan} />
                        {BAGIAN_TOR.map((x) => (
                          <section key={x}>
                            <h3 className="mb-1 text-xs font-semibold text-primary">{NAMA_BAGIAN[x]}</h3>
                            {b.hasil.narasi[x] ? <TeksPenanda teks={b.hasil.narasi[x]!} /> : <p className="text-xs text-muted-foreground">Kosong.</p>}
                          </section>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
                {tampil.length === 0 && <li className="px-3 py-8 text-center text-xs text-muted-foreground">Tidak ada yang cocok.</li>}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
