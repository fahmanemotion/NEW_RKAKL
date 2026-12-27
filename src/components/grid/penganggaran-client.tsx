"use client";
import * as React from "react";
import {
  Pencil,
  Plus,
  Trash2,
  CheckCircle2,
  Unlock,
  Save,
  Loader2,
  Copy,
  ClipboardPaste,
  Rows3,
  Ruler,
} from "lucide-react";
import { createClient } from "@/lib/supabase";
import { Button, Card, Select } from "@/components/ui";
import { flattenForGrid, subtreeIds, filterByKros, checkedRootNodes, type GridRow } from "@/lib/tree";
import { toolbarActions, PASTE_TARGETS, type ToolbarAction } from "@/lib/toolbar";
import { fmtN, isKodeOperasional, type Level } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { TAHAP_LABEL, type TahapPagu } from "@/lib/tahap-pagu";
import { volumeKosong } from "@/lib/salin-volume";
import { usePenganggaran } from "@/store/penganggaran";
import { usePresenceSetter } from "@/components/shell/presence";
import {
  addNode,
  addHeader,
  upsertDetail,
  deleteNodes,
  pasteNode,
  editNode,
  setSumberDetail,
  fetchStruktur,
  refQueryFor,
  getAkunMeta,
  resolveKomponenRoIds,
  resolveProgramIds,
  resolveKegiatanIds,
  resolveKroIds,
  setUsulanStatus,
} from "@/lib/penganggaran-api";
import type { UsulanStruktur } from "@/types/database";
import { reopenUsulanAction } from "@/app/(dashboard)/penganggaran/actions";
import {
  listCopySourcesAction,
  copyAnggaranAction,
  type CopySource,
} from "@/app/(dashboard)/penganggaran/actions";
import { TreeGrid } from "./tree-grid";
import { ReferencePicker } from "./reference-picker";
import { SubKomponenForm } from "./subkomponen-form";
import { KomponenVolForm } from "./komponen-vol-form";
import { HeaderForm } from "./header-form";
import { KroFilterModal, type KroOption } from "./kro-filter-modal";
import { KroIzinPanel } from "./kro-izin-panel";
import { SalinVolumeModal } from "./salin-volume-modal";
import { useKroKlaim } from "./use-kro-klaim";
import { DetailForm, type DetailValues } from "./detail-form";
import type { RefRow, RefQuery } from "@/lib/penganggaran-api";

export interface UsulanHeader {
  id: string;
  tahun_anggaran: number;
  status: string;
  tahap_pagu?: string;
  ba: string;
  kementerian: string;
  unit: string;
  satker: string;
  program_kode: string;
  program_nama: string;
  kegiatan_id: string | null;
  kegiatan_kode: string;
  kegiatan_nama: string;
  kppn: string;
  lokus: string;
}

type PickerState = {
  level: Level;
  query: RefQuery;
  parentStrukturId: string | null;
  parentKode: string;
  okGreen?: boolean;
  extraHead?: string;
  editId?: string; // bila mengganti referensi node yang sudah ada (mis. ganti Akun)
} | null;
type DetailState = {
  parentId: string;
  inheritedSumberDana: string;
  akunInfo?: {
    kode: string;
    uraian: string;
    sumberDana: string;
    kategori?: string;
  };
  initial?: Partial<DetailValues>;
} | null;

export function PenganggaranClient({
  header,
  initialRows,
  me,
}: {
  header: UsulanHeader;
  initialRows: UsulanStruktur[];
  /** bolehUbah = Administrator/Operator; peran lain hanya melihat (sama dengan aturan database). */
  me: { id: string; nama: string | null; bolehUbah: boolean };
}) {
  const [rows, setRows] = React.useState<UsulanStruktur[]>(initialRows);
  const [status, setStatus] = React.useState<string>(header.status);
  const [finalizing, setFinalizing] = React.useState(false);
  const [reopening, setReopening] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  // Menyala saat grid sedang menarik ulang data dari database (usai tambah/ubah/
  // hapus/tempel). Memberi umpan-balik "Menyinkronkan…" agar aksi tidak terasa
  // "diam" pada usulan besar yang butuh beberapa ratus ms untuk memuat ulang.
  const [syncing, setSyncing] = React.useState(false);
  const { selectedId, selectedRow, select } = usePenganggaran();
  const [picker, setPicker] = React.useState<PickerState>(null);
  const [subkompParent, setSubkompParent] = React.useState<{
    parentId?: string;
    editId?: string;
    initial?: { kode: string; uraian: string };
  } | null>(null);
  const [headerModal, setHeaderModal] = React.useState<{
    parentId?: string; // id AKUN (saat membuat header baru)
    editId?: string; // id HEADER (saat mengubah uraian)
    initial?: string;
  } | null>(null);
  const [detail, setDetail] = React.useState<DetailState>(null);
  // Edit volume/satuan pada node terukur: KOMPONEN (volume+satuan), RO & KRO
  // (satuan saja; volume dihitung otomatis berjenjang).
  const [measureEdit, setMeasureEdit] = React.useState<{
    id: string;
    level: "KOMPONEN" | "RO" | "KRO";
    kode: string;
    uraian: string;
    volume: number;
    satuan: string;
  } | null>(null);

  // Salin Anggaran (mulai cepat saat usulan masih Draft & kosong).
  const [copySources, setCopySources] = React.useState<CopySource[]>([]);
  const [copySourceId, setCopySourceId] = React.useState<string>("");
  const [copying, setCopying] = React.useState(false);

  // Setiap penyegaran = data sudah tersinkron dengan database. `syncing` dinyala-
  // kan selama pemuatan agar SEMUA aksi (bukan hanya Simpan manual) menampilkan
  // indikator sinkronisasi.
  const refresh = React.useCallback(async () => {
    setSyncing(true);
    try {
      const data = await fetchStruktur(header.id);
      setRows(data);
    } finally {
      setSyncing(false);
    }
  }, [header.id]);

  // ── Update lokal (inkremental) ─────────────────────────────────────────────
  // Untuk aksi yang memengaruhi SATU baris (tambah/ubah node) atau menghapus
  // subtree, state grid diperbarui langsung dari baris hasil server (RETURNING)
  // tanpa menarik ulang SELURUH struktur. Agregasi (jumlah induk & Pagu) dihitung
  // ulang di klien oleh flattenForGrid — yang memang selalu mengagregasi dari
  // DETAIL, bukan dari `jumlah` induk tersimpan — sehingga hasilnya SAMA PERSIS
  // dengan refetch penuh namun terasa seketika. Operasi massal (tempel subtree,
  // salin anggaran, klaim/lepas KRO) tetap memakai refresh() penuh.
  const upsertRowLocal = React.useCallback((row: UsulanStruktur) => {
    setRows((prev) => {
      const i = prev.findIndex((r) => r.id === row.id);
      if (i === -1) return [...prev, row];
      const next = prev.slice();
      next[i] = row;
      return next;
    });
  }, []);
  const patchSumberDetailLocal = React.useCallback(
    (akunId: string, sumber: string | null) => {
      setRows((prev) => {
        const anak = new Set(subtreeIds(prev, akunId));
        return prev.map((r) =>
          r.level === "DETAIL" && anak.has(r.id) ? { ...r, sumber_dana: sumber } : r,
        );
      });
    },
    [],
  );

  // Simpan manual: paksa sinkron dari database & perbarui indikator "tersimpan".
  async function onSave() {
    setSaving(true);
    try {
      await refresh();
    } catch (e) {
      alert("Gagal menyinkronkan: " + (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Revalidate-on-open (#4): saat editor dibuka — termasuk ketika halaman
  // DISAJIKAN DARI ROUTER CACHE yang mungkin basi (mis. kembali ke usulan dalam
  // 30 dtk) — tarik sekali kondisi DB terkini. `initialRows` dipakai untuk paint
  // pertama (INSTAN), lalu diselaraskan agar grid tak pernah menampilkan data
  // tertinggal (mis. suntingan sendiri yang belum tercermin di cache). Guard ref
  // mencegah pemanggilan ganda di React StrictMode (dev).
  const didOpenSync = React.useRef(false);
  React.useEffect(() => {
    if (didOpenSync.current) return;
    didOpenSync.current = true;
    void refresh();
  }, [refresh]);

  // Realtime: segarkan grid saat struktur usulan ini berubah.
  // Ditunda sebentar agar perubahan beruntun (mis. mengisi puluhan volume) cukup
  // satu kali muat ulang.
  React.useEffect(() => {
    let tunda: ReturnType<typeof setTimeout> | undefined;
    const ch = createClient()
      .channel("struktur:" + header.id)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "usulan_struktur",
          filter: `usulan_id=eq.${header.id}`,
        },
        () => {
          clearTimeout(tunda);
          tunda = setTimeout(() => void refresh().catch(() => {}), 400);
        },
      )
      .subscribe();
    return () => {
      clearTimeout(tunda);
      createClient().removeChannel(ch);
    };
  }, [header.id, refresh]);

  const { gridRows: allGridRows, total } = React.useMemo(
    () => flattenForGrid(rows, { kppn: header.kppn, lokus: header.lokus }),
    [rows, header.kppn, header.lokus],
  );

  // ── Filter tampilan: pilih satu / beberapa KRO via modal ───────────────────
  // Daftar KRO + konteks Program/Kegiatan (untuk ditampilkan di modal).
  const kroOptions = React.useMemo<KroOption[]>(() => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    const anc = (id: string, level: string) => {
      let cur = byId.get(id);
      while (cur) {
        if (cur.level === level) return cur;
        cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
      }
      return undefined;
    };
    const lbl = (n?: { kode?: string | null; uraian?: string | null }) =>
      n ? `${n.kode ?? ""} ${n.uraian ?? ""}`.trim() : "";
    const cmp = (a: string, b: string) =>
      a.localeCompare(b, "id", { numeric: true, sensitivity: "base" });
    return rows
      .filter((r) => r.level === "KRO")
      .map((r) => ({
        id: r.id,
        kode: r.kode ?? "",
        uraian: r.uraian ?? "",
        programLabel: lbl(anc(r.id, "PROGRAM")),
        kegiatanLabel: lbl(anc(r.id, "KEGIATAN")),
      }))
      // Urutkan hirarkis: Program → Kegiatan → kode KRO (numeric-aware).
      .sort(
        (a, b) =>
          cmp(a.programLabel, b.programLabel) ||
          cmp(a.kegiatanLabel, b.kegiatanLabel) ||
          cmp(a.kode, b.kode),
      );
  }, [rows]);

  // KRO yang sedang saya buka. Satu KRO hanya boleh dibuka satu pengguna; klaim
  // dan permintaan izinnya diurus useKroKlaim. Selama belum ada KRO yang dibuka
  // (baru masuk, izin ditolak, atau semua KRO dialihkan) modal WAJIB tampil,
  // sehingga halaman input tidak bisa dipakai.
  const kro = useKroKlaim(header.id, me.id);
  const visibleKros = kro.dibuka;
  const kroWajib = kroOptions.length > 0 && visibleKros.size === 0;
  const [kroModalOpen, setKroModalOpen] = React.useState(false);
  const kroModalTampil = kroWajib || kroModalOpen;
  React.useEffect(() => setKroModalOpen(false), [kro.selesai]);
  const labelKro = React.useCallback(
    (id: string) => {
      const o = kroOptions.find((k) => k.id === id);
      return o ? `${o.kode}${o.uraian ? ` — ${o.uraian}` : ""}` : "KRO";
    },
    [kroOptions],
  );

  // Komponen yang sedang di-expand (klik 2x). Saat KRO difilter, tampilan
  // menciut sampai level Komponen; expand untuk melihat sub/akun/detail.
  const [expandedKomp, setExpandedKomp] = React.useState<Set<string>>(new Set());
  // Reset expand setiap pilihan KRO berubah (default: semua menciut).
  React.useEffect(() => setExpandedKomp(new Set()), [visibleKros]);
  // Komponen yang punya anak (layak diberi penanda expand).
  const komponenWithChildren = React.useMemo(() => {
    const parents = new Set(rows.map((r) => r.parent_id).filter(Boolean) as string[]);
    return new Set(
      rows.filter((r) => r.level === "KOMPONEN" && parents.has(r.id)).map((r) => r.id),
    );
  }, [rows]);

  // Buang id KRO yang tak ada lagi (mis. setelah refresh data).
  const { sisakan: sisakanKro } = kro;
  React.useEffect(() => {
    sisakanKro(new Set(kroOptions.map((o) => o.id)));
  }, [kroOptions, sisakanKro]);

  // ── Presence: siarkan KRO yang sedang dibuka/dikerjakan ke panel sidebar ───
  const setMyKros = usePresenceSetter();
  React.useEffect(() => {
    const sel =
      visibleKros.size === 0
        ? []
        : kroOptions.filter((o) => visibleKros.has(o.id));
    setMyKros(sel.map((o) => ({ id: o.id, kode: o.kode, uraian: o.uraian })));
  }, [visibleKros, kroOptions, setMyKros]);

  // Selesai memilih → tarik data terkini: KRO yang baru dialihkan mungkin baru
  // saja diubah oleh pemilik sebelumnya.
  React.useEffect(() => {
    if (kro.selesai > 0) void refresh().catch(() => {});
  }, [kro.selesai, refresh]);

  const gridRows = React.useMemo(() => {
    if (kroOptions.length === 0) return allGridRows; // belum ada KRO sama sekali
    if (visibleKros.size === 0) return []; // belum memilih → jangan tampilkan apa pun
    const sub = filterByKros(rows, visibleKros);
    // Saat KRO dipilih → menciut sampai level Komponen (expand via klik 2x).
    return flattenForGrid(sub, {
      kppn: header.kppn,
      lokus: header.lokus,
      collapse: expandedKomp,
    }).gridRows;
  }, [visibleKros, expandedKomp, rows, allGridRows, kroOptions, header.kppn, header.lokus]);

  // Muat kandidat sumber salinan saat usulan masih Draft & belum berisi rincian.
  const isEmptyDraft = header.status !== "Final" && rows.length === 0;
  React.useEffect(() => {
    if (!isEmptyDraft) {
      setCopySources([]);
      return;
    }
    let alive = true;
    listCopySourcesAction(header.id).then((res) => {
      if (!alive) return;
      if (res.ok) setCopySources(res.sources);
    });
    return () => {
      alive = false;
    };
  }, [header.id, isEmptyDraft]);

  async function onCopyAnggaran() {
    if (!copySourceId) return;
    const src = copySources.find((s) => s.id === copySourceId);
    if (
      !confirm(
        `Salin seluruh kegiatan & rincian dari ${src ? labelSource(src) : "usulan terpilih"} ` +
          `ke usulan ini sebagai Draft?\n\nSeluruh struktur dan nilainya akan disalin sehingga Anda tinggal menyesuaikan.`,
      )
    )
      return;
    setCopying(true);
    try {
      let res = await copyAnggaranAction(header.id, copySourceId);
      // Sisa dari percobaan sebelumnya: tawarkan kosongkan lalu salin ulang.
      if (!res.ok && res.code === "TARGET_NOT_EMPTY") {
        if (
          confirm(
            "Usulan ini masih menyimpan sisa rincian (kemungkinan dari percobaan salin sebelumnya).\n\n" +
              "Kosongkan sisa tersebut lalu salin ulang sekarang?",
          )
        ) {
          res = await copyAnggaranAction(header.id, copySourceId, {
            replace: true,
          });
        } else {
          return;
        }
      }
      if (!res.ok) {
        alert("Gagal menyalin: " + res.error);
        return;
      }
      await refresh();
    } catch (e) {
      alert("Gagal menyalin: " + (e as Error).message);
    } finally {
      setCopying(false);
    }
  }

  // Komponen tanpa volume di KRO yang sedang saya buka → tawarkan salin volume.
  const [salinVolume, setSalinVolume] = React.useState(false);
  const [pesanVolume, setPesanVolume] = React.useState<string | null>(null);
  React.useEffect(() => setPesanVolume(null), [visibleKros]);
  const jumlahVolumeKosong = React.useMemo(
    () => (visibleKros.size ? filterByKros(rows, visibleKros).filter(volumeKosong).length : 0),
    [rows, visibleKros],
  );
  async function onVolumeTersalin(terisi: number) {
    setSalinVolume(false);
    setPesanVolume(`${terisi} volume komponen terisi.`);
    await refresh().catch(() => {});
  }

  // Program & Kegiatan kini node nyata di pohon. Untuk usulan LAMA (belum punya
  // node PROGRAM), tampilkan baris Program/Kegiatan dari header sebagai fallback.
  const hasProgramNode = gridRows.some((r) => r.type === "PROGRAM");
  const display: GridRow[] = React.useMemo(() => {
    if (hasProgramNode) return gridRows;
    if (!header.program_kode) return gridRows;
    return [
      {
        id: "prog",
        type: "PROGRAM",
        depth: 0,
        kode: header.program_kode,
        uraian: header.program_nama,
        jumlah: total,
        selectable: false,
      },
      {
        id: "keg",
        type: "KEGIATAN",
        depth: 1,
        kode: header.kegiatan_kode,
        uraian: header.kegiatan_nama,
        jumlah: total,
        selectable: false,
      },
      ...gridRows,
    ];
  }, [gridRows, header, total, hasProgramNode]);

  const selType = selectedRow?.type ?? null;
  // Volume RO = Σ volume komponen di bawah RO (komponen = anak langsung RO).
  const roVolume = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const n of rows) {
      if (n.level === "KOMPONEN" && n.parent_id && n.volume) {
        m.set(n.parent_id, (m.get(n.parent_id) ?? 0) + Number(n.volume));
      }
    }
    return m;
  }, [rows]);
  // Volume KRO = Σ Volume RO anaknya (berjenjang dari komponen → RO → KRO).
  const kroVolume = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const n of rows) {
      if (n.level === "RO" && n.parent_id) {
        const rv = roVolume.get(n.id) ?? 0;
        if (rv) m.set(n.parent_id, (m.get(n.parent_id) ?? 0) + rv);
      }
    }
    return m;
  }, [rows, roVolume]);
  type ClipItem = { id: string; level: Level; label: string };
  const [clip, setClip] = React.useState<{ items: ClipItem[] } | null>(null);
  const [pasting, setPasting] = React.useState(false);
  const clipLevels = React.useMemo(
    () => new Set((clip?.items ?? []).map((i) => i.level)),
    [clip],
  );
  const actions = toolbarActions(selType, clipLevels.size ? clipLevels : null);

  // Centang massal untuk salin > 1 item (Sub Komponen / Akun / Detail).
  // Mencentang sebuah node otomatis mencentang SELURUH anak-cucunya, sehingga
  // satu klik pada Sub Komponen / Akun memilih seluruh subtree-nya untuk disalin.
  const byId = React.useMemo(
    () => new Map(rows.map((r) => [r.id, r])),
    [rows],
  );
  const [checkedIds, setCheckedIds] = React.useState<Set<string>>(new Set());

  function toggleCheck(row: GridRow) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      const sub = subtreeIds(rows, row.id); // termasuk dirinya
      if (next.has(row.id)) {
        // Lepas centang: buang subtree + para leluhur (agar tak ada induk
        // tercentang dengan anak yang sudah tidak lengkap).
        sub.forEach((x) => next.delete(x));
        let cur = byId.get(row.id);
        while (cur?.parent_id) {
          next.delete(cur.parent_id);
          cur = byId.get(cur.parent_id);
        }
      } else {
        // Centang: tandai seluruh subtree (anak-cucu ikut tercentang).
        sub.forEach((x) => next.add(x));
      }
      return next;
    });
  }
  // Buang id tercentang yang sudah tak ada (mis. setelah refresh).
  React.useEffect(() => {
    setCheckedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(rows.map((r) => r.id));
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [rows]);

  // Induk yang valid untuk menempel tiap level clipboard (boleh lebih dari satu
  // level per induk, mis. Akun menerima Header maupun Detail).
  const pasteTargetsFor = (lv: Level | null): Level[] =>
    lv ? (PASTE_TARGETS[lv] ?? []) : [];
  // Boleh tempel bila baris terpilih adalah induk yang cocok untuk isi clipboard.
  const canPaste =
    !!clip &&
    !!selType &&
    pasteTargetsFor(selType as Level).some((t) => clipLevels.has(t));

  // "Akar" terpilih (induk tak ikut tercentang); hanya akar yang disalin.
  const checkedRoots = React.useMemo(
    () => checkedRootNodes(rows, checkedIds),
    [rows, checkedIds],
  );

  // Salin akar-akar terpilih ke clipboard. Centang DIBIARKAN tetap aktif
  // sebagai penanda "sedang disalin"; dibersihkan otomatis setelah ditempel.
  function copyChecked() {
    const items: ClipItem[] = checkedRoots.map((n) => ({
      id: n.id,
      level: n.level as Level,
      label: `${n.kode ? n.kode + " — " : ""}${n.uraian ?? ""}`,
    }));
    if (items.length === 0) return;
    setClip({ items });
  }

  // Hapus MASSAL item-item yang DICENTANG (beserta seluruh turunannya). Sama
  // seperti hapus tunggal: rekonsiliasi dari DB agar tampilan akurat & beri tahu
  // bila ada yang gagal terhapus (DELETE 0-baris tidak menghasilkan error).
  async function deleteChecked() {
    if (checkedRoots.length === 0 || terkunci) return;
    if (
      !confirm(
        `Hapus ${checkedRoots.length} item terpilih beserta SELURUH turunannya (sampai detail)?`,
      )
    )
      return;
    const toDelete = new Set<string>();
    for (const n of checkedRoots)
      for (const id of subtreeIds(rows, n.id)) toDelete.add(id);
    setSyncing(true);
    try {
      await deleteNodes(checkedRoots.map((n) => n.id));
      setCheckedIds(new Set());
      setClip(null);
      select(null);
      const fresh = await fetchStruktur(header.id);
      setRows(fresh);
      const gagal = fresh.filter((r) => toDelete.has(r.id)).length;
      if (gagal > 0)
        alert(
          `${gagal} item TIDAK dapat dihapus (kemungkinan izin akses atau koneksi). ` +
            `Tampilan sudah disegarkan sesuai database.`,
        );
    } catch (e) {
      alert("Gagal menghapus: " + (e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  // ESC membatalkan proses salin: kosongkan clipboard & pilihan centang,
  // sehingga user bisa membatalkan ketika salah memilih item yang akan disalin.
  // Tidak aktif saat ada modal terbuka agar ESC tetap menutup modal lebih dulu.
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (picker || subkompParent || headerModal || detail || kroModalTampil) return;
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (clip || checkedIds.size > 0) {
        e.preventDefault();
        setClip(null);
        setCheckedIds(new Set());
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clip, checkedIds, picker, subkompParent, headerModal, detail, kroModalTampil]);

  // ── Kunci KRO (input paralel) ──────────────────────────────────────────────
  function kroAncestor(id: string | null | undefined): UsulanStruktur | null {
    let cur = id ? byId.get(id) ?? null : null;
    while (cur) {
      if (cur.level === "KRO") return cur;
      cur = cur.parent_id ? byId.get(cur.parent_id) ?? null : null;
    }
    return null;
  }
  const selKro = kroAncestor(selectedRow?.ref?.id ?? null);

  // Belanja Operasional bila node berada di bawah output "Layanan Perkantoran"
  // (kode RO berakhiran .994). Telusuri ke atas dari node awal.
  function isUnderOperasional(startId: string | null | undefined): boolean {
    let cur = startId ? byId.get(startId) ?? null : null;
    while (cur) {
      if (isKodeOperasional(cur.kode)) return true;
      cur = cur.parent_id ? byId.get(cur.parent_id) ?? null : null;
    }
    return false;
  }
  const kroOwnerNama = selKro ? kro.dipakai.get(selKro.id) : undefined;
  const lockedByOther = kroOwnerNama !== undefined;
  // Catatan: tombol "Kerjakan KRO"/"Lepas KRO" manual telah dihapus. Penguncian
  // input tetap berlaku melalui `lockedByOther`; klaim/lepas KRO kini dilakukan
  // lewat modal "Pilih KRO" (useKroKlaim).

  // KRO yang baru tertutup (dialihkan / tak lagi dipilih): buang centang, baris
  // terpilih, dan form yang masih terbuka di dalamnya, agar tidak ada yang
  // tersimpan ke KRO milik orang lain.
  React.useEffect(() => {
    const tertutup = (id: string) => {
      const k = kroAncestor(id);
      return !!k && !visibleKros.has(k.id);
    };
    setCheckedIds((prev) => {
      const next = new Set([...prev].filter((id) => !tertutup(id)));
      return next.size === prev.size ? prev : next;
    });
    if (selKro && !visibleKros.has(selKro.id)) {
      select(null);
      setPicker(null);
      setSubkompParent(null);
      setHeaderModal(null);
      setDetail(null);
      setMeasureEdit(null);
    }
    // Hanya saat daftar KRO yang dibuka berubah.
  }, [visibleKros]);

  async function onPaste() {
    if (!clip || !selectedRow?.ref) return;
    const targetLevel = selType as Level;
    const targetId = selectedRow.ref.id;
    const allowed = pasteTargetsFor(targetLevel);
    const toPaste = clip.items.filter((it) => allowed.includes(it.level));
    if (toPaste.length === 0) return;
    setPasting(true);
    try {
      for (const it of toPaste) {
        await pasteNode(header.id, it.id, targetId);
      }
      await refresh();
      // Semua tertempel → bersihkan clipboard & centang (penanda hilang,
      // tombol Tempel kembali ke keadaan awal).
      setClip(null);
      setCheckedIds(new Set());
    } catch (e) {
      alert(
        (e as Error).message?.includes("DUPLIKAT")
          ? "Tidak bisa menempel: sudah ada item dengan kode yang sama pada induk tujuan."
          : (e as Error).message?.includes("TERKUNCI")
            ? "KRO tujuan sedang dikerjakan pengguna lain."
            : `Gagal menempel: ${(e as Error).message}`,
      );
    } finally {
      setPasting(false);
    }
  }

  function handleAction(a: ToolbarAction) {
    // Blokir input bila KRO induk dikerjakan pengguna lain.
    if (lockedByOther && (a.kind === "add" || a.kind === "edit" || a.kind === "delete" || a.kind === "paste" || a.kind === "header")) {
      alert(`KRO ini sedang dikerjakan oleh ${kroOwnerNama || "pengguna lain"}. Anda tidak dapat menginput di sini.`);
      return;
    }
    if (a.kind === "delete") return onDelete();
    if (a.kind === "copy") {
      if (selectedRow?.ref && selType && selType !== "INFO") {
        const label = `${selectedRow.kode ? selectedRow.kode + " — " : ""}${selectedRow.uraian ?? ""}`;
        setClip({ items: [{ id: selectedRow.ref.id, level: selType as Level, label }] });
      }
      return;
    }
    if (a.kind === "paste") return onPaste();
    if (a.kind === "header") return openHeaderModal();
    if (a.kind === "edit") {
      if (selType === "DETAIL") return onEditDetail();
      if (selType === "SUB_KOMPONEN") return onEditSubkomp();
      if (selType === "AKUN") return onEditAkun();
      if (selType === "KOMPONEN") return onEditKomponen();
      if (selType === "RO") return onEditRo();
      if (selType === "KRO") return onEditKro();
      if (selType === "HEADER") return openHeaderModal(selectedRow?.ref?.id);
      return;
    }
    if (a.kind !== "add" || !a.addLevel) return;
    // "Tambah Header" (sejajar di bawah akun) memakai modal header, bukan picker.
    if (a.addLevel === "HEADER") return openHeaderModal();
    openAdd(a.addLevel, a.as === "sibling");
  }

  // Akun terdekat di atas sebuah node (untuk menautkan header & mewarisi meta).
  function akunAncestorId(id: string | null): string | null {
    let cur = id ? byId.get(id) ?? null : null;
    while (cur) {
      if (cur.level === "AKUN") return cur.id;
      cur = cur.parent_id ? byId.get(cur.parent_id) ?? null : null;
    }
    return null;
  }

  function openHeaderModal(editId?: string) {
    if (editId) {
      const r = byId.get(editId);
      return setHeaderModal({ editId, initial: r?.uraian ?? "" });
    }
    const akunId = akunAncestorId(selectedId);
    if (!akunId)
      return alert("Header dibuat di bawah Akun. Pilih baris Akun atau Detail dulu.");
    setHeaderModal({ parentId: akunId });
  }

  async function onSaveHeader(uraian: string) {
    const u = uraian.trim();
    if (!headerModal || !u) return setHeaderModal(null);
    if (headerModal.editId) {
      upsertRowLocal(await editNode(headerModal.editId, { uraian: u }));
    } else if (headerModal.parentId) {
      upsertRowLocal(
        await addHeader({
          usulan_id: header.id,
          parent_id: headerModal.parentId,
          uraian: u,
        }),
      );
    }
    setHeaderModal(null);
  }

  // Peta level anak → tipe parent yang harus dipilih + judul modal.
  const PARENT_OF: Record<string, GridRow["type"]> = {
    KEGIATAN: "PROGRAM",
    KRO: "KEGIATAN",
    RO: "KRO",
    KOMPONEN: "RO",
    SUB_KOMPONEN: "KOMPONEN",
    AKUN: "SUB_KOMPONEN",
    DETAIL: "AKUN",
  };

  async function openAdd(level: Level, asSibling = false) {
    // Tentukan node INDUK tempat node baru dilekatkan.
    let parentId: string | null;
    let parentRef: string | null = null;
    let parentKode: string;
    let parentSumber: string | null = null;

    if (level === "PROGRAM") {
      // Program selalu di akar (Tambah Program = saudara antar program).
      parentId = null;
      parentKode = "022";
    } else if (asSibling) {
      // Tambah saudara: level sama, induk = induk node terpilih.
      const sel = selectedRow?.ref;
      if (selectedRow?.type !== level || !sel) {
        return alert(`Pilih baris ${level} dulu untuk menambah ${level} sejajar.`);
      }
      const p = sel.parent_id ? byId.get(sel.parent_id) ?? null : null;
      if (!p) return alert(`Induk untuk ${level} tidak ditemukan.`);
      parentId = p.id;
      parentRef = p.referensi_id ?? null;
      parentKode = p.kode ?? "";
      parentSumber = p.sumber_dana ?? null;
    } else {
      // Tambah anak: induk = node terpilih (harus level induk yang tepat).
      // DETAIL khusus: boleh di bawah AKUN ATAU HEADER.
      if (level === "DETAIL") {
        if (
          (selectedRow?.type !== "AKUN" && selectedRow?.type !== "HEADER") ||
          !selectedRow.ref
        ) {
          return alert("Pilih baris Akun atau Header untuk menambahkan Detail.");
        }
      } else {
        const needType = PARENT_OF[level];
        if (selectedRow?.type !== needType || !selectedRow.ref) {
          return alert(`Pilih baris ${needType} dulu untuk menambahkan ${level}.`);
        }
      }
      parentId = selectedRow.ref.id;
      parentRef = selectedRow.ref.referensi_id ?? null;
      parentKode = selectedRow.kode;
      parentSumber = selectedRow.sumber_dana ?? null;
    }

    if (level === "SUB_KOMPONEN") return setSubkompParent({ parentId: parentId ?? undefined });
    if (level === "DETAIL") {
      // Sumber dana & kategori SELALU diwarisi dari AKUN, walau induk langsung
      // berupa HEADER (telusuri ke atas sampai akun).
      const akunId = akunAncestorId(parentId);
      const akunNode = akunId ? byId.get(akunId) ?? null : null;
      const akunSumber = (akunNode?.sumber_dana ?? parentSumber) ?? "RM";
      const akunRef = akunNode?.referensi_id ?? parentRef;
      let kategori: string | undefined;
      if (akunRef) {
        const meta = await getAkunMeta(akunRef);
        if (meta) kategori = meta.kategori_belanja;
      }
      return setDetail({
        parentId: parentId!,
        inheritedSumberDana: akunSumber,
        akunInfo: {
          kode: akunNode?.kode ?? "",
          uraian: akunNode?.uraian ?? "",
          sumberDana: akunSumber,
          kategori,
        },
      });
    }

    const q = refQueryFor(level, parentRef);
    if (!q) return;
    // Perluas filter induk ke SEMUA id master berkode sama (tahan duplikat master
    // & referensi_id basi) agar kode hasil impor tetap muncul di picker walau
    // induknya (mis. program "12.DL") kebetulan terduplikasi dengan id berbeda.
    if (level === "KEGIATAN" && parentRef) {
      const ids = await resolveProgramIds(parentRef);
      if (ids.length) q.parentIds = ids;
    } else if (level === "KRO") {
      const kegNode = byId.get(parentId!);
      const progNode = kegNode?.parent_id ? byId.get(kegNode.parent_id) : undefined;
      const ids = await resolveKegiatanIds(progNode?.referensi_id ?? null, parentRef);
      if (ids.length) q.parentIds = ids;
    } else if (level === "RO") {
      const kroNode = byId.get(parentId!);
      const kegNode = kroNode?.parent_id ? byId.get(kroNode.parent_id) : undefined;
      const progNode = kegNode?.parent_id ? byId.get(kegNode.parent_id) : undefined;
      const ids = await resolveKroIds(
        progNode?.referensi_id ?? null,
        kegNode?.referensi_id ?? null,
        parentRef,
      );
      if (ids.length) q.parentIds = ids;
    }
    if (level === "KOMPONEN") {
      // Baca komponen dari REFERENSI via jalur kode (kode_kro + kode_ro), bukan
      // hanya referensi_id node yang bisa basi/keliru. RO generik seperti 994
      // (Layanan Perkantoran) tetap terbaca komponennya dari referensi.
      const lastSeg = (k?: string | null) => (k ?? "").split(".").pop() || "";
      const roNode = byId.get(parentId!);
      if (roNode?.level === "RO") {
        const kroNode = roNode.parent_id ? byId.get(roNode.parent_id) : undefined;
        const kegNode = kroNode?.parent_id ? byId.get(kroNode.parent_id) : undefined;
        const roIds = await resolveKomponenRoIds(
          lastSeg(kegNode?.kode) || null,
          lastSeg(kroNode?.kode) || null,
          lastSeg(roNode.kode) || null,
          parentRef,
        );
        if (roIds.length) q.parentIds = roIds;
      }
    }
    setPicker({
      level,
      query: q,
      parentStrukturId: parentId,
      parentKode,
      okGreen: level === "KRO",
      extraHead:
        level === "KOMPONEN"
          ? "Jenis"
          : level === "AKUN"
            ? "Kategori"
            : undefined,
    });
  }

  async function onPickRef(row: RefRow) {
    if (!picker) return;
    const { level, parentStrukturId, parentKode } = picker;
    let kode = row.kode;
    if (level === "PROGRAM")
      kode = `${parentKode}.${row.kode}`; // 022.12.DL
    else if (level === "KRO" || level === "RO")
      kode = `${parentKode}.${row.kode}`; // 3996.SAB / 3996.SAB.005
    let sumber_dana: string | null = null;
    if (level === "AKUN") {
      const meta = await getAkunMeta(row.id);
      sumber_dana =
        meta?.sumber_dana ?? (row.kode.startsWith("525") ? "BLU" : "RM");
    }

    // Mode GANTI (mis. ganti Akun): ubah node yang ada, jangan tambah baru.
    if (picker.editId) {
      try {
        const updated = await editNode(picker.editId, {
          referensi_id: row.id,
          kode,
          uraian: row.nama,
          sumber_dana,
        });
        upsertRowLocal(updated);
        // Sumber dana detail anak ikut akun yang baru.
        if (level === "AKUN") {
          await setSumberDetail(picker.editId, sumber_dana);
          patchSumberDetailLocal(picker.editId, sumber_dana);
        }
      } catch (e) {
        alert((e as Error).message);
        return;
      }
      setPicker(null);
      return;
    }

    try {
      const created = await addNode({
        usulan_id: header.id,
        parent_id: parentStrukturId,
        level,
        referensi_id: row.id,
        kode,
        uraian: row.nama,
        sumber_dana,
      });
      upsertRowLocal(created);
      // KRO baru langsung ditampilkan di daftar & diklaim untuk saya.
      if (level === "KRO") kro.tambah(created.id);
    } catch (e) {
      // Mis. duplikat — beri tahu & biarkan picker tetap terbuka.
      alert((e as Error).message);
      return;
    }
    setPicker(null);
  }

  async function onSubmitSubkomp(v: { kode: string; uraian: string }) {
    if (!subkompParent) return;
    if (subkompParent.editId) {
      upsertRowLocal(
        await editNode(subkompParent.editId, {
          kode: v.kode === "-" ? "-" : v.kode,
          uraian: v.uraian,
        }),
      );
    } else if (subkompParent.parentId) {
      upsertRowLocal(
        await addNode({
          usulan_id: header.id,
          parent_id: subkompParent.parentId,
          level: "SUB_KOMPONEN",
          kode: v.kode === "-" ? "-" : v.kode,
          uraian: v.uraian,
        }),
      );
    }
    setSubkompParent(null);
  }

  function onEditSubkomp() {
    if (selectedRow?.type !== "SUB_KOMPONEN" || !selectedRow.ref) return;
    const r = selectedRow.ref;
    setSubkompParent({
      editId: r.id,
      initial: { kode: r.kode ?? "", uraian: r.uraian ?? "" },
    });
  }

  async function onEditKomponen() {
    if (selectedRow?.type !== "KOMPONEN" || !selectedRow.ref) return;
    const r = selectedRow.ref;
    setMeasureEdit({
      id: r.id,
      level: "KOMPONEN",
      kode: r.kode ?? "",
      uraian: r.uraian ?? "",
      volume: r.volume ?? 0,
      satuan: r.satuan ?? "",
    });
  }

  async function onEditRo() {
    if (selectedRow?.type !== "RO" || !selectedRow.ref) return;
    const r = selectedRow.ref;
    setMeasureEdit({
      id: r.id,
      level: "RO",
      kode: r.kode ?? "",
      uraian: r.uraian ?? "",
      volume: roVolume.get(r.id) ?? 0, // otomatis (Σ volume komponen)
      satuan: r.satuan ?? "",
    });
  }

  async function onEditKro() {
    if (selectedRow?.type !== "KRO" || !selectedRow.ref) return;
    const r = selectedRow.ref;
    setMeasureEdit({
      id: r.id,
      level: "KRO",
      kode: r.kode ?? "",
      uraian: r.uraian ?? "",
      volume: kroVolume.get(r.id) ?? 0, // otomatis (Σ volume RO)
      satuan: r.satuan ?? "",
    });
  }

  async function onSubmitMeasure(v: { volume: number; satuan: string }) {
    if (!measureEdit) return;
    const satuan = v.satuan.trim() || null;
    // KOMPONEN: simpan volume + satuan. RO/KRO: volume otomatis → simpan satuan saja.
    const updated =
      measureEdit.level === "KOMPONEN"
        ? await editNode(measureEdit.id, { volume: v.volume, satuan })
        : await editNode(measureEdit.id, { satuan });
    upsertRowLocal(updated);
    setMeasureEdit(null);
  }

  async function onEditAkun() {
    if (selectedRow?.type !== "AKUN" || !selectedRow.ref) return;
    const r = selectedRow.ref;
    const parent = rows.find((x) => x.id === r.parent_id);
    const q = refQueryFor("AKUN", parent?.referensi_id ?? null);
    if (!q) return;
    setPicker({
      level: "AKUN",
      query: q,
      parentStrukturId: r.parent_id,
      parentKode: parent?.kode ?? "",
      extraHead: "Kategori",
      editId: r.id,
    });
  }

  async function onSubmitDetail(v: DetailValues) {
    if (!detail) return;
    // Jenis belanja OTOMATIS: OPS bila berada di bawah output Layanan Perkantoran
    // (kode RO .994), selain itu NON_OPS.
    const row = await upsertDetail({
      id: v.id,
      usulan_id: header.id,
      parent_id: detail.parentId,
      uraian: v.uraian,
      volume: v.volume,
      satuan: v.satuan,
      harga: v.harga,
      sumber_dana: detail.inheritedSumberDana, // ikut akun
      jenis_belanja: isUnderOperasional(detail.parentId) ? "OPS" : "NON_OPS",
      segments: v.segments,
    });
    upsertRowLocal(row); // `jumlah` sudah dihitung trigger; Pagu diagregasi ulang di klien
    setDetail(null);
  }

  function onEditDetail() {
    if (selectedRow?.type !== "DETAIL" || !selectedRow.ref) return;
    const r = selectedRow.ref;
    // Sumber dana & info diwarisi dari AKUN, juga bila detail ada di bawah HEADER.
    const akunId = akunAncestorId(r.id);
    const akun = akunId ? byId.get(akunId) : undefined;
    const akunSumber = akun?.sumber_dana ?? r.sumber_dana ?? "RM";
    setDetail({
      parentId: r.parent_id!,
      inheritedSumberDana: akunSumber,
      akunInfo: akun
        ? {
            kode: akun.kode ?? "",
            uraian: akun.uraian ?? "",
            sumberDana: akunSumber,
          }
        : undefined,
      initial: {
        id: r.id,
        uraian: r.uraian ?? "",
        volume: r.volume ?? 0,
        satuan: r.satuan ?? "",
        harga: r.harga ?? 0,
        segments:
          (r as { volume_rincian?: { qty: number; sat: string }[] | null })
            .volume_rincian ?? null,
      },
    });
  }

  async function onDelete() {
    if (!selectedRow?.ref) return;
    const t = selectedRow.type;
    // Menghapus Program/Kegiatan ikut menghapus KRO di dalamnya, termasuk yang
    // sedang dikerjakan orang lain (dan karena itu tidak tampak di layar ini).
    const dipakaiLain = subtreeIds(rows, selectedRow.ref.id).filter((id) => kro.dipakai.has(id));
    if (dipakaiLain.length) {
      alert(
        "Tidak bisa dihapus karena berisi KRO yang sedang digunakan pengguna lain:\n\n" +
          dipakaiLain.map((id) => `• ${labelKro(id)} (${kro.dipakai.get(id)})`).join("\n"),
      );
      return;
    }
    const hasChildren = t !== "DETAIL";
    const msg = hasChildren
      ? `Hapus ${t} "${selectedRow.uraian}" beserta SELURUH turunannya (sampai detail)?`
      : `Hapus detail "${selectedRow.uraian}"?`;
    if (!confirm(msg)) return;
    // Hapus node ini beserta seluruh turunannya (anak terdalam dulu).
    const ids = subtreeIds(rows, selectedRow.ref.id);
    const toDelete = ids.length ? ids : [selectedRow.ref.id];
    const target = new Set(toDelete);
    setSyncing(true);
    try {
      await deleteNodes([selectedRow.ref.id]);
      select(null);
      // REKONSILIASI dari database (bukan sekadar buang lokal). Penting: DELETE
      // yang mengenai 0 baris (mis. ditolak diam-diam oleh izin/koneksi) TIDAK
      // menghasilkan error, sehingga penghapusan lokal saja bisa membuat item
      // "hilang di layar padahal masih ada di database" lalu muncul lagi saat
      // disegarkan. Dengan menarik ulang kondisi nyata DB, tampilan SELALU akurat.
      const fresh = await fetchStruktur(header.id);
      setRows(fresh);
      const gagal = fresh.filter((r) => target.has(r.id)).length;
      if (gagal > 0)
        alert(
          `${gagal} item TIDAK dapat dihapus (kemungkinan izin akses atau gangguan koneksi). ` +
            `Tampilan sudah disegarkan sesuai kondisi database — silakan coba lagi.`,
        );
    } catch (e) {
      alert("Gagal menghapus: " + (e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  const isFinal = status === "Final";
  const terkunci = isFinal || !me.bolehUbah;

  async function onFinalize() {
    if (isFinal) return;
    if (total <= 0) {
      alert(
        "Tidak bisa difinalkan: pagu masih 0. Lengkapi rincian terlebih dahulu.",
      );
      return;
    }
    if (
      !confirm(
        "Finalkan tahap ini?\n\nSetelah Final, tahap dianggap SELESAI dan tahap pagu berikutnya bisa dibuat. " +
          "Pastikan seluruh rincian sudah benar.",
      )
    )
      return;
    setFinalizing(true);
    try {
      await setUsulanStatus(header.id, "Final");
      setStatus("Final");
    } catch (e) {
      alert("Gagal memfinalkan: " + (e as Error).message);
    } finally {
      setFinalizing(false);
    }
  }

  // Buka kembali finalisasi: Final → Draft agar rincian bisa diubah lagi.
  async function onReopen() {
    if (!isFinal) return;
    if (
      !confirm(
        "Buka kembali finalisasi tahap ini?\n\n" +
          "Status akan kembali menjadi Draft sehingga seluruh rincian dapat diubah lagi. " +
          "Lakukan ini hanya bila memang ada perubahan yang diperlukan.",
      )
    )
      return;
    setReopening(true);
    try {
      await reopenUsulanAction(header.id);
      setStatus("Draft");
    } catch (e) {
      alert("Gagal membuka finalisasi: " + (e as Error).message);
    } finally {
      setReopening(false);
    }
  }

  const iconFor = (a: ToolbarAction) =>
    a.kind === "edit" ? (
      <Pencil className="size-4" />
    ) : a.kind === "delete" ? (
      <Trash2 className="size-4" />
    ) : a.kind === "copy" ? (
      <Copy className="size-4" />
    ) : a.kind === "paste" ? (
      <ClipboardPaste className="size-4" />
    ) : a.kind === "header" ? (
      <Rows3 className="size-4" />
    ) : (
      <Plus className="size-4" />
    );

  return (
    <div className="space-y-2">
      {/* Mulai cepat: Salin Anggaran dari usulan lain (Draft & kosong) */}
      {isEmptyDraft && copySources.length > 0 && (
        <Card className="border-primary/30 bg-primary/5 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-primary/15 p-2 text-primary">
              <Copy className="size-5" />
            </div>
            <div className="flex-1">
              <h2 className="text-base font-semibold">Mulai cepat — Salin Anggaran</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Usulan ini masih kosong. Salin seluruh kegiatan & rincian dari
                tahap/tahun sebelumnya agar Anda tinggal menyesuaikan, tanpa
                input ulang dari nol.
              </p>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Sumber salinan
                  </label>
                  <Select
                    value={copySourceId}
                    onChange={(e) => setCopySourceId(e.target.value)}
                    disabled={copying}
                    className="w-full sm:w-auto sm:min-w-[280px]"
                  >
                    <option value="">— Pilih usulan sumber —</option>
                    {copySources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {labelSource(s)}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  onClick={onCopyAnggaran}
                  disabled={!copySourceId || copying}
                  size="sm"
                >
                  {copying ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> Menyalin…
                    </>
                  ) : (
                    <>
                      <Copy className="size-4" /> Salin ke Draft ini
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Toolbar ringkas (sticky) + pagu + simpan + finalisasi */}
      <div className="sticky top-16 z-[15] flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-2xl border border-transparent bg-card px-3 py-2 card-elevated dark:border-border lg:top-[76px]">
        <div className="flex flex-wrap items-center gap-1">
          {/* Aksi per-baris (tambah/edit/hapus tunggal) HANYA saat TIDAK sedang
              mencentang. Saat ada item dicentang → mode massal: cukup tampilkan
              Salin/Hapus agar tak ada dua tombol hapus yang membingungkan. */}
          {checkedIds.size === 0 &&
            actions
            .filter((a) => a.kind !== "copy" && a.kind !== "paste")
            .map((a) => {
            const iconOnly = a.kind === "edit" || a.kind === "delete";
            const variant =
              a.kind === "delete"
                ? "destructive"
                : a.kind === "edit" || a.kind === "header"
                  ? "secondary"
                  : "default";
            const disabled =
              terkunci ||
              (lockedByOther &&
                (a.kind === "add" ||
                  a.kind === "edit" ||
                  a.kind === "delete" ||
                  a.kind === "header"));
            return (
              <Button
                key={a.key}
                variant={variant}
                size="sm"
                className={iconOnly ? "h-8 w-8 p-0" : "h-8"}
                title={a.label}
                disabled={disabled}
                onClick={() => handleAction(a)}
              >
                {iconFor(a)}
                {!iconOnly && <span>{a.label}</span>}
              </Button>
            );
          })}

          {/* Salin: aktif saat ada item dicentang (penanda = centang tetap aktif) */}
          {checkedIds.size > 0 && (
            <Button
              size="sm"
              className="h-8"
              title={`Salin ${checkedRoots.length} item terpilih (subtree ikut)`}
              disabled={terkunci}
              onClick={copyChecked}
            >
              <Copy className="size-4" /> Salin{clip ? " ulang" : ""} ({checkedRoots.length})
            </Button>
          )}
          {/* Hapus massal: aktif saat ada item dicentang (hapus semua yang dicentang) */}
          {checkedIds.size > 0 && (
            <Button
              size="sm"
              variant="destructive"
              className="h-8"
              title={`Hapus ${checkedRoots.length} item terpilih (subtree ikut)`}
              disabled={terkunci}
              onClick={deleteChecked}
            >
              <Trash2 className="size-4" /> Hapus ({checkedRoots.length})
            </Button>
          )}
          {/* Tempel: muncul setelah Salin; aktif bila induk tujuan yang cocok dipilih */}
          {clip && (
            <Button
              size="sm"
              variant="success"
              className="h-8"
              title={
                canPaste
                  ? "Tempel ke induk yang dipilih"
                  : "Pilih dulu induk tujuan yang sesuai (Komponen ← Sub, Sub ← Akun, Akun ← Detail)"
              }
              disabled={terkunci || pasting || !canPaste}
              onClick={onPaste}
            >
              <ClipboardPaste className="size-4" />{" "}
              {pasting ? "Menempel…" : `Tempel (${clip.items.length})`}
            </Button>
          )}
          {clip && (
            <button
              className="h-8 rounded-full px-3 text-xs text-muted-foreground hover:bg-accent"
              title="Batalkan salinan & hapus centang (atau tekan Esc)"
              onClick={() => { setClip(null); setCheckedIds(new Set()); }}
            >
              Batal (Esc)
            </button>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="rounded-full bg-peach-100 px-3.5 py-1.5 text-sm font-semibold tabular-nums text-peach-800 dark:bg-peach-900/50 dark:text-peach-200">
            Pagu {fmtN(total)}
          </span>
          <span className="hidden items-center gap-1 text-xs text-muted-foreground md:flex">
            {saving || syncing ? (
              <><Loader2 className="size-3.5 animate-spin" /> Menyinkronkan…</>
            ) : (
              <><CheckCircle2 className="size-3.5 text-emerald-600" /> Tersimpan</>
            )}
          </span>
          <Button
            variant="secondary"
            size="sm"
            className="h-8 w-8 p-0"
            title="Simpan / sinkron sekarang"
            onClick={onSave}
            disabled={saving}
          >
            <Save className="size-4" />
          </Button>
          {!me.bolehUbah ? null : isFinal ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              disabled={reopening}
              onClick={onReopen}
              title="Kembalikan ke Draft agar rincian dapat diubah lagi"
            >
              <Unlock className="size-4" /> {reopening ? "…" : "Buka Final"}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="success"
              className="h-8"
              disabled={finalizing}
              onClick={onFinalize}
              title="Finalkan tahap ini"
            >
              <CheckCircle2 className="size-4" /> {finalizing ? "…" : "Finalkan"}
            </Button>
          )}
        </div>
      </div>

      {!me.bolehUbah && (
        <p className="rounded-xl bg-muted px-4 py-2.5 text-xs text-muted-foreground">
          Peran Anda hanya dapat melihat rincian ini. Perubahan dilakukan oleh Operator atau Administrator.
        </p>
      )}
      {isFinal && me.bolehUbah && (
        <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300">
          Tahap ini sudah <strong>Final</strong> dan terkunci dari perubahan.
          Tahap pagu berikutnya kini dapat dibuat dari halaman Penganggaran. Bila
          masih perlu mengubah rincian, gunakan tombol{" "}
          <strong>Buka Final</strong> di atas.
        </p>
      )}

      {/* Filter tampilan: tombol → modal pilih KRO (boleh lebih dari satu) */}
      {kroOptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-1 py-1 text-xs">
          <span className="font-medium text-muted-foreground">Filter tampilan:</span>
          <Button variant="outline" size="sm" className="h-8" onClick={() => setKroModalOpen(true)}>
            <Rows3 className="size-4" />
            {visibleKros.size} KRO dipilih
          </Button>
          {me.bolehUbah && jumlahVolumeKosong > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              disabled={isFinal}
              title={isFinal ? "Usulan sudah Final. Klik Buka Final dulu." : "Isi volume yang masih kosong dari tahap atau tahun lain"}
              onClick={() => setSalinVolume(true)}
            >
              <Ruler className="size-4" /> Salin volume ({jumlahVolumeKosong} kosong)
            </Button>
          )}
          {pesanVolume && (
            <span role="status" className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" /> {pesanVolume}
            </span>
          )}
          <span className="ml-auto text-muted-foreground">
            {visibleKros.size > 0 && (
              <span className="mr-3 italic">Klik 2× Komponen untuk buka rincian</span>
            )}
            {display.length} baris ditampilkan
          </span>
        </div>
      )}

      <TreeGrid
        rows={display}
        selectedId={selectedId}
        onSelect={select}
        meId={me.id}
        roVolume={roVolume}
        kroVolume={kroVolume}
        collapseActive={visibleKros.size > 0}
        expandedKomp={expandedKomp}
        expandableKomp={komponenWithChildren}
        onToggleKomponen={(row) => {
          setExpandedKomp((prev) => {
            const next = new Set(prev);
            if (next.has(row.id)) next.delete(row.id);
            else next.add(row.id);
            return next;
          });
        }}
        checkedIds={checkedIds}
        onToggleCheck={toggleCheck}
      />

      <p className="text-xs text-muted-foreground">
        Klik baris untuk memilih; tombol menyesuaikan level otomatis. Jumlah &
        pagu dihitung otomatis oleh sistem.
      </p>

      {/* Modals */}
      {picker && (
        <ReferencePicker
          open
          title={
            picker.level === "PROGRAM"
              ? "Pilih Program"
              : picker.level === "KEGIATAN"
                ? "Pilih Kegiatan"
                : picker.level === "KRO"
                  ? "Pilih KRO"
                  : picker.level === "RO"
                    ? "Pilih RO"
                    : picker.level === "KOMPONEN"
                      ? "Form Pencarian Komponen"
                      : picker.editId
                        ? "Ganti Akun"
                        : "Form Pencarian Akun"
          }
          query={picker.query}
          extraHead={picker.extraHead}
          okGreen={picker.okGreen}
          onPick={onPickRef}
          onClose={() => setPicker(null)}
        />
      )}
      <SubKomponenForm
        open={!!subkompParent}
        initial={subkompParent?.initial}
        onSubmit={onSubmitSubkomp}
        onClose={() => setSubkompParent(null)}
      />
      <KomponenVolForm
        open={!!measureEdit}
        initial={measureEdit ?? undefined}
        satuanOnly={!!measureEdit && measureEdit.level !== "KOMPONEN"}
        title={
          measureEdit?.level === "RO"
            ? "Satuan Volume RO"
            : measureEdit?.level === "KRO"
              ? "Satuan Volume KRO"
              : "Volume & Satuan Komponen"
        }
        volumeLabel={
          measureEdit?.level === "RO"
            ? "Volume RO"
            : measureEdit?.level === "KRO"
              ? "Volume KRO"
              : "Volume"
        }
        onSubmit={onSubmitMeasure}
        onClose={() => setMeasureEdit(null)}
      />
      <HeaderForm
        open={!!headerModal}
        initial={headerModal?.editId ? (headerModal?.initial ?? "") : undefined}
        onSubmit={onSaveHeader}
        onClose={() => setHeaderModal(null)}
      />
      <KroFilterModal
        open={kroModalTampil}
        options={kroOptions}
        value={kroWajib ? kro.awal : visibleKros}
        siap={kro.siap}
        galat={kro.galat}
        dipakai={kro.dipakai}
        menunggu={kro.menunggu}
        ditolak={kro.ditolak}
        hrefKembali={`/penganggaran?tahun=${header.tahun_anggaran}`}
        dismissable={!kroWajib}
        onApply={kro.pilih}
        onBatal={kro.batal}
        onClose={() => setKroModalOpen(false)}
      />
      {salinVolume && !kroModalTampil && (
        <SalinVolumeModal
          usulanId={header.id}
          rows={rows}
          kros={visibleKros}
          onClose={() => setSalinVolume(false)}
          onSelesai={onVolumeTersalin}
        />
      )}
      <KroIzinPanel
        masuk={kro.masuk}
        hilang={kro.hilang}
        label={labelKro}
        onJawab={kro.jawab}
        onTutupHilang={kro.tutupHilang}
      />
      <DetailForm
        open={!!detail}
        initial={detail?.initial}
        akunInfo={detail?.akunInfo}
        onSubmit={onSubmitDetail}
        onClose={() => setDetail(null)}
      />
    </div>
  );
}

function labelSource(s: CopySource): string {
  const tahap = TAHAP_LABEL[s.tahap as TahapPagu] ?? s.tahap;
  return `TA ${s.tahun} · ${tahap} · ${s.status} — Pagu ${fmtN(s.total)}`;
}
