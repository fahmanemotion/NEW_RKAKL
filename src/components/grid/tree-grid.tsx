"use client";
import * as React from "react";
import type { GridRow } from "@/lib/tree";
import { fmtN } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { ChevronRight, ChevronDown, Check, Lock } from "lucide-react";

const SD_KODE: Record<string, string> = { RM: "A00", BLU: "F00", SBSN: "SBSN" };

// Level yang boleh dicentang untuk salin massal.
// HEADER ikut dicentang: mencentangnya otomatis mencentang seluruh Detail di
// bawahnya (lihat toggleCheck pada penganggaran-client).
const CHECKABLE = new Set(["SUB_KOMPONEN", "AKUN", "HEADER", "DETAIL"]);

export function TreeGrid({
  rows,
  selectedId,
  onSelect,
  meId,
  collapseActive = false,
  expandedKomp,
  expandableKomp,
  onToggleKomponen,
  checkedIds,
  onToggleCheck,
  roVolume,
  kroVolume,
}: {
  rows: GridRow[];
  selectedId: string | null;
  onSelect: (row: GridRow) => void;
  meId?: string;
  collapseActive?: boolean;
  expandedKomp?: Set<string>;
  expandableKomp?: Set<string>;
  onToggleKomponen?: (row: GridRow) => void;
  checkedIds?: Set<string>;
  onToggleCheck?: (row: GridRow) => void;
  /** Volume RO = Σ volume komponen di bawah RO (peta id RO → total). */
  roVolume?: Map<string, number>;
  /** Volume KRO = Σ Volume RO di bawah KRO (peta id KRO → total). */
  kroVolume?: Map<string, number>;
}) {
  const showCheck = !!onToggleCheck;
  return (
    <div
      className="overflow-auto rounded-2xl border border-border bg-card"
      style={{ maxHeight: "62vh" }}
    >
      <table className="saktigrid">
        <thead>
          <tr>
            {showCheck && <th style={{ width: 34 }} title="Pilih untuk salin"></th>}
            <th style={{ width: 130 }}>KODE</th>
            <th>URAIAN</th>
            <th style={{ width: 70 }}>VOL</th>
            <th style={{ width: 64 }}>SAT</th>
            <th style={{ width: 110 }}>HARGA</th>
            <th style={{ width: 130 }}>JUMLAH</th>
            <th style={{ width: 44 }}>JNS</th>
            <th style={{ width: 52 }}>SD</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={showCheck ? 9 : 8}
                className="py-10 text-center text-muted-foreground"
              >
                Belum ada data. Mulai dengan <strong>Tambah KRO</strong>.
              </td>
            </tr>
          ) : (
            rows.map((r) => {
              const lockedOther =
                r.type === "KRO" &&
                !!r.ref?.dikerjakan_oleh &&
                r.ref.dikerjakan_oleh !== meId;
              const ownedMine =
                r.type === "KRO" && r.ref?.dikerjakan_oleh === meId && !!meId;
              const cls = cn(
                "row-" + r.type.toLowerCase(),
                r.selectable && "selectable",
                r.id === selectedId && "is-selected",
                (checkedIds?.has(r.id) ?? false) &&
                  "bg-primary/10 outline outline-1 -outline-offset-1 outline-primary/20",
                lockedOther && "bg-peach-200/50 dark:bg-peach-900/30",
                ownedMine && "bg-emerald-100/50 dark:bg-emerald-900/20",
              );
              const sd =
                r.type === "AKUN" && r.sumber_dana
                  ? (SD_KODE[r.sumber_dana] ?? r.sumber_dana)
                  : "";
              const showNum = r.type === "DETAIL";
              const jns =
                r.type === "DETAIL" && r.jenis_belanja
                  ? r.jenis_belanja === "NON_OPS"
                    ? "NON"
                    : "OPS"
                  : "";
              const isKomp = r.type === "KOMPONEN";
              const canExpand =
                collapseActive && isKomp && (expandableKomp?.has(r.id) ?? false);
              const expanded = expandedKomp?.has(r.id) ?? false;
              const canCheck = showCheck && r.selectable && CHECKABLE.has(r.type);
              const checked = checkedIds?.has(r.id) ?? false;
              return (
                <tr
                  key={r.id}
                  className={cls}
                  onClick={() => r.selectable && onSelect(r)}
                  onDoubleClick={() => canExpand && onToggleKomponen?.(r)}
                  style={canExpand ? { cursor: "pointer" } : undefined}
                  title={canExpand ? "Klik 2x untuk buka/tutup rincian" : undefined}
                >
                  {showCheck && (
                    <td className="ctr">
                      {canCheck && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleCheck?.(r);
                          }}
                          aria-label={checked ? "Batal pilih" : "Pilih"}
                          className={cn(
                            "inline-flex size-4 items-center justify-center rounded-[5px] border align-middle",
                            checked
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-input bg-background hover:border-primary",
                          )}
                        >
                          {checked && <Check className="size-3" strokeWidth={3} />}
                        </button>
                      )}
                    </td>
                  )}
                  <td className="code-cell">{r.kode}</td>
                  <td className="ur" style={{ paddingLeft: 10 + r.depth * 16 }}>
                    {canExpand && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleKomponen?.(r);
                        }}
                        className={cn(
                          "mr-1.5 inline-flex size-5 -translate-y-px items-center justify-center rounded-full border align-middle transition-colors",
                          expanded
                            ? "border-peach-300 bg-peach-100 text-peach-700 hover:bg-peach-200 dark:border-peach-700 dark:bg-peach-900/40 dark:text-peach-300"
                            : "border-brand-300 bg-brand-100 text-brand-700 hover:bg-brand-200 dark:border-brand-700 dark:bg-brand-900/40 dark:text-brand-300",
                        )}
                        aria-label={expanded ? "Tutup" : "Buka"}
                        title={expanded ? "Tutup rincian" : "Buka rincian"}
                      >
                        {expanded ? (
                          <ChevronDown className="size-4" strokeWidth={2.5} />
                        ) : (
                          <ChevronRight className="size-4" strokeWidth={2.5} />
                        )}
                      </button>
                    )}
                    {r.uraian}
                    {r.type === "KRO" && r.ref?.dikerjakan_oleh_nama ? (
                      <span
                        className={cn(
                          "ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] not-italic font-medium",
                          r.ref.dikerjakan_oleh === meId
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : "bg-peach-200/80 text-peach-800 dark:bg-peach-900/50 dark:text-peach-200",
                        )}
                        title={`Dikerjakan oleh ${r.ref.dikerjakan_oleh_nama}`}
                      >
                        <Lock className="size-3" /> {r.ref.dikerjakan_oleh === meId ? "Anda" : r.ref.dikerjakan_oleh_nama}
                      </span>
                    ) : null}
                  </td>
                  <td className="num">
                    {(() => {
                      // RO: Σ volume komponen. KRO: Σ Volume RO. (fallback volume sendiri)
                      if (r.type === "RO") {
                        const v = roVolume?.get(r.id) || r.volume || 0;
                        return v ? fmtN(v) : "";
                      }
                      if (r.type === "KRO") {
                        const v = kroVolume?.get(r.id) || r.volume || 0;
                        return v ? fmtN(v) : "";
                      }
                      // KOMPONEN: tampilkan volume yang diinput.
                      if (r.type === "KOMPONEN") return r.volume ? fmtN(r.volume) : "";
                      // DETAIL: volume sendiri.
                      if (showNum && r.volume) return fmtN(r.volume);
                      return "";
                    })()}
                  </td>
                  <td className="ctr">{r.satuan ?? ""}</td>
                  <td className="num">
                    {showNum && r.harga ? fmtN(r.harga) : ""}
                  </td>
                  <td className="num font-semibold">
                    {r.jumlah ? fmtN(r.jumlah) : ""}
                  </td>
                  <td className="ctr">{jns}</td>
                  <td className="ctr">{sd}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
