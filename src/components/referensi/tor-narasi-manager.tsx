"use client";
import * as React from "react";
import { Loader2, Plus, Pencil, Trash2, Inbox, AlertTriangle, Save, FileText, FileUp, School } from "lucide-react";
import { Badge, Button, Input, Card, SearchInput, Select } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ComboBox } from "@/components/ui/combobox";
import { Pagination } from "@/components/ui/pagination";
import { DaftarCatatan, TorBankImport } from "@/components/referensi/tor-bank-import";
import { TorProfilModal } from "@/components/referensi/tor-profil-modal";
import { ambilHalaman } from "@/lib/paginasi";
import { TorIsiFields } from "@/components/tor/tor-isi-fields";
import { TOR_SECTIONS } from "@/lib/tor-ai-sections";
import {
  listTorTemplates,
  saveTorTemplate,
  deleteTorTemplate,
  DEFAULT_TAHAPAN,
  type TorTemplateRow,
  type TorIsi,
} from "@/lib/tor-isi-api";
import { listKodePaths } from "@/lib/referensi-api";

type EditState = { mode: "add" } | { mode: "edit"; row: TorTemplateRow } | null;

const BARIS_PER_HALAMAN = 25;
const EMPTY_ISI: TorIsi = { narasi: {}, tahapan: [], sumberDana: "RM" };

/** Berapa bagian narasi yang sudah terisi (dari total bagian TOR). */
function filledCount(isi: TorIsi): number {
  return TOR_SECTIONS.filter((s) => (isi.narasi[s.id] ?? "").trim().length > 0).length;
}

function fmtTgl(s: string): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export function TorNarasiManager() {
  const [rows, setRows] = React.useState<TorTemplateRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState<string | null>(null);
  const [q, setQ] = React.useState("");
  const [edit, setEdit] = React.useState<EditState>(null);
  const [busy, setBusy] = React.useState(false);
  const [impor, setImpor] = React.useState(false);
  const [profil, setProfil] = React.useState(false);
  const [saring, setSaring] = React.useState<"" | "siap" | "periksa">("");
  const [halaman, setHalaman] = React.useState(1);
  // Saran nama komponen dari master KODE KK — template dicocokkan lewat nama,
  // jadi mengetik nama yang persis sangat menentukan.
  const [namaKomponen, setNamaKomponen] = React.useState<string[]>([]);

  const load = React.useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setRows(await listTorTemplates());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    listKodePaths()
      .then((p) => setNamaKomponen([...new Set(p.map((r) => r.komponenNama).filter(Boolean))].sort()))
      .catch(() => setNamaKomponen([]));
  }, []);

  async function onDelete(r: TorTemplateRow) {
    if (!confirm(`Hapus naskah TOR untuk komponen "${r.komponen_nama}"${r.kode ? ` (${r.kode})` : ""}?\n\nNarasi yang sudah tersimpan pada usulan tidak ikut terhapus.`)) return;
    try {
      await deleteTorTemplate(r.komponen_key);
      await load();
    } catch (e) {
      alert("Gagal menghapus: " + (e as Error).message);
    }
  }

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!saring || r.status === saring) &&
        (!s ||
          r.komponen_nama.toLowerCase().includes(s) ||
          (r.kode ?? "").toLowerCase().includes(s) ||
          TOR_SECTIONS.some((sec) => (r.isi.narasi[sec.id] ?? "").toLowerCase().includes(s))),
    );
  }, [rows, q, saring]);
  const hal = ambilHalaman(filtered, halaman, BARIS_PER_HALAMAN);
  const kunciAda = React.useMemo(() => new Set(rows.map((r) => r.komponen_key)), [rows]);
  const nPeriksa = rows.filter((r) => r.status === "periksa").length;

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <FileText className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold">Pustaka Narasi TOR</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Naskah TOR yang <strong>dipakai ulang setiap tahun</strong>. Saat menyusun TOR di modul Laporan,
                komponen dengan <strong>kode</strong> yang sama (atau nama yang sama) otomatis terisi dari sini.
                Sebutan kampus diambil dari <strong>Profil Kampus</strong>; tahun dan volume dari kertas kerja.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setProfil(true)}>
              <School /> Profil Kampus
            </Button>
            <Button onClick={() => setImpor(true)} disabled={loading}>
              <FileUp /> Impor Bank TOR
            </Button>
          </div>
        </div>
        {err && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {err}
          </p>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
              className="min-w-[240px] flex-1"
              value={q}
            onChange={(e) => { setQ(e.target.value); setHalaman(1); }}
            placeholder="Cari kode / komponen / isi narasi…"
            />
        <Select
          aria-label="Saring status"
          className="w-52"
          value={saring}
          onChange={(e) => { setSaring(e.target.value as typeof saring); setHalaman(1); }}
        >
          <option value="">Semua status</option>
          <option value="siap">Siap ({rows.length - nPeriksa})</option>
          <option value="periksa">Perlu diperiksa ({nPeriksa})</option>
        </Select>
        <Button variant="outline" onClick={() => setEdit({ mode: "add" })}>
          <Plus className="size-4" /> Tambah Manual
        </Button>
      </div>

      <div className="overflow-auto rounded-2xl bg-card card-elevated px-3 pb-3">
        <table className="data-table zebra text-xs">
          <thead>
            <tr>
              <th className="px-3">Kode</th>
              <th className="px-3">Komponen</th>
              <th className="px-3">Status</th>
              <th className="px-3">Bagian Terisi</th>
              <th className="px-3">Sumber Dana</th>
              <th className="px-3">Tahapan</th>
              <th className="px-3">Diperbarui</th>
              <th className="px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                  <Loader2 className="mx-auto size-5 animate-spin" />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                  <Inbox className="mx-auto mb-2 size-6" />
                  {rows.length === 0 ? (
                    <>
                      Belum ada narasi tersimpan. Klik <strong>Impor Bank TOR</strong> untuk memasukkan naskah
                      Word yang sudah ada, atau <strong>Tambah Manual</strong> untuk menulis sendiri.
                    </>
                  ) : (
                    "Tidak ada yang cocok dengan pencarian."
                  )}
                </td>
              </tr>
            ) : (
              hal.isi.map((r) => {
                const n = filledCount(r.isi);
                return (
                  <tr key={r.komponen_key} className="border-t border-border align-top">
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted-foreground">{r.kode ?? "—"}</td>
                    <td className="px-3 py-2 font-medium">{r.komponen_nama}</td>
                    <td className="px-3 py-2">
                      <Badge
                        className={
                          r.status === "periksa"
                            ? "whitespace-nowrap bg-peach-100 text-peach-800 dark:bg-peach-900/40 dark:text-peach-200"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                        }
                      >
                        {r.status === "periksa" ? "Perlu diperiksa" : "Siap"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          n === 0
                            ? "text-muted-foreground"
                            : n < TOR_SECTIONS.length
                              ? "text-peach-600"
                              : "text-emerald-600"
                        }
                      >
                        {n} / {TOR_SECTIONS.length}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{r.isi.sumberDana}</td>
                    <td className="px-3 py-2 text-muted-foreground">{r.isi.tahapan.length}</td>
                    <td className="px-3 py-2 text-muted-foreground">{fmtTgl(r.updated_at)}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button
                          className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                          onClick={() => setEdit({ mode: "edit", row: r })}
                          title="Edit narasi"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => onDelete(r)}
                          title="Hapus"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        {!loading && filtered.length > 0 && (
          <Pagination info={hal} total={filtered.length} onChange={setHalaman} label="Halaman pustaka narasi TOR" />
        )}
      </div>

      {impor && (
        <TorBankImport
          kunciAda={kunciAda}
          onClose={() => { setImpor(false); void load(); }}
          onSelesai={() => { setImpor(false); void load(); }}
        />
      )}
      {profil && <TorProfilModal onClose={() => setProfil(false)} />}

      {edit && (
        <TorNarasiEditModal
          state={edit}
          busy={busy}
          namaKomponen={namaKomponen}
          onClose={() => setEdit(null)}
          onSave={async (t) => {
            setBusy(true);
            try {
              await saveTorTemplate(t);
              setEdit(null);
              await load();
            } catch (e) {
              alert((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}

function TorNarasiEditModal({
  state,
  busy,
  namaKomponen,
  onClose,
  onSave,
}: {
  state: Exclude<EditState, null>;
  busy: boolean;
  namaKomponen: string[];
  onClose: () => void;
  onSave: (t: Parameters<typeof saveTorTemplate>[0]) => void;
}) {
  const init = state.mode === "edit" ? state.row : null;
  const [nama, setNama] = React.useState(init?.komponen_nama ?? "");
  const [kode, setKode] = React.useState(init?.kode ?? "");
  const [sudahDiperiksa, setSudahDiperiksa] = React.useState(false);
  const kodeSalah = !!kode.trim() && !/^\d{4}\.[A-Z]{3}\.\d{3}\.\d{3}$/.test(kode.trim());
  const [isi, setIsi] = React.useState<TorIsi>(
    init ? init.isi : { ...EMPTY_ISI, tahapan: DEFAULT_TAHAPAN.map((x) => ({ ...x })) },
  );
  const isEdit = state.mode === "edit";

  return (
    <Modal
      open
      onClose={onClose}
      className="max-w-3xl"
      title={
        isEdit ? (
          <span>
            Edit Narasi TOR — <span className="font-normal text-muted-foreground">{init?.komponen_nama}</span>
          </span>
        ) : (
          "Tambah Narasi TOR"
        )
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          {init?.status === "periksa" && (
            <label className="mr-auto flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={sudahDiperiksa}
                onChange={(e) => setSudahDiperiksa(e.target.checked)}
              />
              Sudah saya periksa
            </label>
          )}
          <Button
            onClick={() =>
              onSave({
                kunci: init?.komponen_key,
                kode,
                nama,
                isi,
                identitas: init?.identitas,
                status: init?.status === "periksa" && !sudahDiperiksa ? "periksa" : "siap",
              })
            }
            disabled={busy || !nama.trim() || kodeSalah}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Simpan
          </Button>
        </>
      }
    >
      <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
        {init && init.catatan.length > 0 && (
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2">
            <p className="mb-1.5 text-xs font-semibold">Catatan dari impor{init.sumber ? ` — ${init.sumber}` : ""}</p>
            <DaftarCatatan catatan={init.catatan} />
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted-foreground">
            Kode Komponen (kegiatan.KRO.RO.komponen)
          </span>
          <Input value={kode} onChange={(e) => setKode(e.target.value.toUpperCase())} placeholder="3996.DCB.011.051" aria-invalid={kodeSalah} />
          <span className={`mt-1 block text-xs ${kodeSalah ? "text-destructive" : "text-muted-foreground"}`}>
            {kodeSalah ? "Tulis lengkap, contoh 3996.DCB.011.051." : "Dicocokkan lebih dulu daripada nama. Boleh dikosongkan bila belum tahu."}
          </span>
        </label>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Nama Komponen</label>
          {isEdit ? (
            <Input value={nama} disabled className="text-muted-foreground" />
          ) : (
            <>
              <ComboBox
                options={namaKomponen}
                value={nama}
                onChange={setNama}
                placeholder="Pilih komponen…"
                searchPlaceholder="Ketik untuk mencari komponen…"
                emptyText="Komponen tidak ditemukan di master KODE KK."
                allowCustom
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Pilih dari daftar komponen yang ada agar narasi ini otomatis termuat saat menyusun TOR.
              </p>
            </>
          )}
          {isEdit && (
            <p className="mt-1 text-xs text-muted-foreground">
              Nama dikunci. Untuk mengganti nama, hapus lalu buat baru.
            </p>
          )}
        </div>

        <TorIsiFields isi={isi} setIsi={setIsi} />
      </div>
    </Modal>
  );
}
