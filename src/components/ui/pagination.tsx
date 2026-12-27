"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtN } from "@/lib/constants";
import { nomorHalaman, type Halaman } from "@/lib/paginasi";

const TOMBOL =
  "grid h-8 min-w-8 place-items-center rounded-full px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

/** Kaki tabel: "1–25 dari 312" di kiri, nomor halaman di kanan. */
export function Pagination({
  info,
  total,
  onChange,
  label,
}: {
  info: Halaman<unknown>;
  total: number;
  onChange: (halaman: number) => void;
  label: string;
}) {
  const { halaman, jumlah, dari, sampai } = info;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-5 py-3">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Menampilkan{" "}
        <span className="font-semibold tabular-nums text-foreground">
          {fmtN(dari)}–{fmtN(sampai)}
        </span>{" "}
        dari <span className="font-semibold tabular-nums text-foreground">{fmtN(total)}</span> data
      </p>
      {jumlah > 1 && (
        <nav aria-label={label} className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            className={cn(TOMBOL, "hover:bg-accent hover:text-accent-foreground")}
            onClick={() => onChange(halaman - 1)}
            disabled={halaman === 1}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="size-4" />
          </button>
          {nomorHalaman(halaman, jumlah).map((n, i) =>
            n === null ? (
              <span key={`jeda-${i}`} className="w-8 text-center text-xs text-muted-foreground" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                className={cn(
                  TOMBOL,
                  n === halaman
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-accent hover:text-accent-foreground",
                )}
                onClick={() => onChange(n)}
                aria-label={`Halaman ${n}`}
                aria-current={n === halaman ? "page" : undefined}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            className={cn(TOMBOL, "hover:bg-accent hover:text-accent-foreground")}
            onClick={() => onChange(halaman + 1)}
            disabled={halaman === jumlah}
            aria-label="Halaman berikutnya"
          >
            <ChevronRight className="size-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
