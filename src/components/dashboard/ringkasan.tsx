"use client";
import * as React from "react";
import { Card } from "@/components/ui";
import { Skeleton } from "@/components/ui/skeleton";
import { HeroSelect } from "@/components/ui/page-hero";
import { cn } from "@/lib/utils";
import { fmtN, fmtPersen, fmtRp, fmtRpRingkas } from "@/lib/constants";
import { TAHAP_LABEL, TAHAP_ORDER, type TahapPagu } from "@/lib/tahap-pagu";
import type { DashSummary } from "@/lib/dashboard-data";

export interface UsulanRingkas {
  id: string;
  tahun: number;
  tahap: string; // TahapPagu
  status: string;
  total: number;
}

const persen = (part: number, total: number) =>
  total > 0 ? (part / total) * 100 : 0;
const labelTahap = (t: string) => TAHAP_LABEL[t as TahapPagu] ?? t;

/** Batang progres tebal membulat. */
export function ShareBar({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-foreground/[0.12]">
      <div
        className={cn(
          "h-full rounded-full bg-peach-400 transition-[width] duration-500",
          className,
        )}
        style={{ width: `${Math.min(value, 100)}%` }}
      />
    </div>
  );
}

/** Kartu utama: total pagu, pemilih tahun & tahap, serta porsi sumber dana. */
export function TotalCard({
  satkerNama,
  sum,
  loading,
  terfilter,
  status,
  years,
  tahun,
  onTahun,
  tahapList,
  tahap,
  onTahap,
}: {
  satkerNama: string;
  sum: DashSummary;
  loading: boolean;
  terfilter: boolean;
  status: string | null;
  years: number[];
  tahun: number | null;
  onTahun: (t: number) => void;
  tahapList: UsulanRingkas[];
  tahap: string | null;
  onTahap: (t: string) => void;
}) {
  const lainnya = Math.max(0, sum.total - sum.rm - sum.blu - sum.sbsn);
  const sumber = [
    { label: "RM", value: sum.rm, cls: "bg-brand-100" },
    { label: "BLU", value: sum.blu, cls: "bg-peach-400" },
    { label: "SBSN", value: sum.sbsn, cls: "bg-navy-950" },
    // Hanya muncul bila ada akun tanpa sumber dana yang dikenal; pembulatan desimal diabaikan.
    { label: "Lainnya", value: lainnya >= 1 ? lainnya : 0, cls: "bg-white/40" },
  ].filter((s) => s.value > 0);

  return (
    <section className="hero-surface flex flex-col justify-between gap-6 rounded-3xl p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold" title={satkerNama}>
              {satkerNama}
            </h1>
            <p className="text-sm text-white/90">
              Total pagu usulan{terfilter && " (sesuai filter)"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <HeroSelect
              label="Tahun Anggaran"
              tone="accent"
              value={tahun ?? ""}
              onChange={(e) => onTahun(Number(e.target.value))}
              disabled={years.length === 0}
              className="h-9"
            >
              {years.length === 0 && <option value="">—</option>}
              {years.map((y) => (
                <option key={y} value={y}>
                  TA {y}
                </option>
              ))}
            </HeroSelect>
            <HeroSelect
              label="Tahap Pagu"
              value={tahap ?? ""}
              onChange={(e) => onTahap(e.target.value)}
              disabled={tahapList.length === 0}
              className="h-9"
            >
              {tahapList.length === 0 && <option value="">—</option>}
              {tahapList.map((u) => (
                <option key={u.id} value={u.tahap}>
                  {labelTahap(u.tahap)} · {u.status}
                </option>
              ))}
            </HeroSelect>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {loading ? (
            <Skeleton className="h-10 w-64 bg-white/20" />
          ) : (
            <p className="text-3xl font-bold tabular-nums sm:text-4xl">
              {fmtRp(sum.total)}
            </p>
          )}
          {status && (
            <span className="rounded-full border border-peach-300 px-3 py-0.5 text-xs font-semibold text-peach-200">
              {status}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-white/90">
          {loading ? "Memuat rincian…" : `${fmtN(sum.akunCount)} akun belanja`}
        </p>
      </div>

      <div className="hero-glass p-4">
        <h2 className="border-b border-white/30 pb-3 text-sm font-semibold">
          Sumber Dana
        </h2>
        {loading ? (
          <Skeleton className="mt-4 h-14 w-full bg-white/20" />
        ) : sumber.length === 0 ? (
          <p className="pt-3 text-sm text-white/90">Belum ada rincian anggaran.</p>
        ) : (
          <>
            <div className="mt-4 flex h-3 w-full gap-1">
              {sumber.map((s) => (
                <div
                  key={s.label}
                  className={cn("min-w-1.5 rounded-full", s.cls)}
                  style={{ width: `${persen(s.value, sum.total)}%` }}
                  title={`${s.label}: ${fmtRp(s.value)}`}
                />
              ))}
            </div>
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
              {sumber.map((s) => (
                <div key={s.label}>
                  <dt className="flex items-center gap-1.5 text-xs text-white/90">
                    <span className={cn("size-2 rounded-full", s.cls)} />
                    {s.label} · {fmtPersen(persen(s.value, sum.total))}
                  </dt>
                  <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">
                    {fmtRp(s.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </section>
  );
}

/** Grafik kolom: pagu tiap tahap pada satu tahun; tahap terpilih berwarna penuh. */
export function TahapChart({
  tahun,
  list,
  tahap,
}: {
  tahun: number | null;
  list: UsulanRingkas[];
  tahap: string | null;
}) {
  const kolom = TAHAP_ORDER.map((t) => ({
    tahap: t as string,
    usulan: list.find((u) => u.tahap === t) ?? null,
  }));
  const max = Math.max(1, ...kolom.map((k) => k.usulan?.total ?? 0));

  return (
    <section className="flex flex-col rounded-3xl bg-brand-100 p-6 text-navy-800 dark:bg-brand-900/50 dark:text-foreground">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold !text-current">Pagu per Tahap</h2>
        <span className="rounded-full border border-brand-600 px-3 py-1 text-xs font-medium dark:border-brand-400">
          TA {tahun ?? "—"}
        </span>
      </div>
      <ul className="mt-4 grid min-h-[230px] flex-1 grid-cols-4 gap-3">
        {kolom.map(({ tahap: t, usulan }) => {
          const total = usulan?.total ?? 0;
          const aktif = t === tahap;
          return (
            <li key={t} className="flex min-w-0 flex-col">
              <div className="relative flex-1">
                <div
                  className="group absolute inset-x-0 bottom-0 flex flex-col justify-end outline-none"
                  style={{ height: `calc((100% - 2.75rem) * ${total / max} + 2.75rem)` }}
                  tabIndex={0}
                  aria-label={`${labelTahap(t)}: ${usulan ? `${fmtRp(total)}, ${usulan.status}` : "belum dibuat"}`}
                >
                  <p className="pb-1.5 text-center text-[13px] font-bold tabular-nums">
                    {usulan ? fmtRpRingkas(total) : "—"}
                  </p>
                  <div
                    className={cn(
                      "min-h-1.5 w-full flex-1 rounded-t-xl rounded-b-md transition-[filter] group-hover:brightness-110 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                      aktif
                        ? "bg-brand-500"
                        : usulan
                          ? "kolom-arsir"
                          : "border border-dashed border-brand-500/60",
                    )}
                  />
                  {usulan && (
                    <div className="pointer-events-none absolute -top-2 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-navy-800 px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus-visible:block">
                      <div className="font-semibold tabular-nums">{fmtRp(total)}</div>
                      <div className="text-white/75">{usulan.status}</div>
                    </div>
                  )}
                </div>
              </div>
              <p
                className={cn(
                  "mt-2 truncate text-center text-xs",
                  aktif ? "font-semibold" : "opacity-80",
                )}
                title={labelTahap(t)}
              >
                {labelTahap(t).replace(/^Pagu\s+/i, "")}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Porsi Belanja Pegawai / Barang / Modal. */
export function JenisBelanjaCard({
  sum,
  loading,
}: {
  sum: DashSummary;
  loading: boolean;
}) {
  const items = [
    { label: "Belanja Pegawai", value: sum.pegawai },
    { label: "Belanja Barang", value: sum.barang },
    { label: "Belanja Modal", value: sum.modal },
  ];
  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold">Jenis Belanja</h2>
      <ul className="mt-4 space-y-4">
        {items.map((it) => {
          const p = persen(it.value, sum.total);
          return (
            <li key={it.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{it.label}</span>
                <span className="font-semibold tabular-nums" title={fmtRp(it.value)}>
                  {loading ? "…" : fmtN(it.value)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2.5">
                <ShareBar value={loading ? 0 : p} />
                <span className="w-11 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {fmtPersen(loading ? 0 : p)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Perbandingan Operasional vs Non Operasional. */
export function KategoriCard({
  sum,
  loading,
}: {
  sum: DashSummary;
  loading: boolean;
}) {
  const items = [
    { label: "Operasional", value: sum.ops, dot: "bg-brand-500", bar: "bg-brand-500" },
    { label: "Non Operasional", value: sum.non, dot: "bg-peach-400", bar: "bg-peach-400" },
  ];
  return (
    <Card className="flex flex-col p-6">
      <h2 className="text-base font-semibold">Kategori Belanja</h2>
      <div className="mt-4 grid flex-1 gap-4 sm:grid-cols-2">
        {items.map((it) => {
          const p = persen(it.value, sum.total);
          return (
            <div key={it.label} className="flex flex-col justify-between gap-4 rounded-xl bg-muted p-4">
              <p className="flex items-center gap-2 border-b border-foreground/15 pb-3 text-sm font-semibold text-heading">
                <span className={cn("size-2 rounded-full", it.dot)} />
                {it.label}
              </p>
              <div className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="text-xl font-bold tabular-nums xl:text-2xl">
                  {loading ? "…" : fmtRp(it.value)}
                </span>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {fmtPersen(loading ? 0 : p)}
                </span>
              </div>
              <ShareBar value={loading ? 0 : p} className={it.bar} />
            </div>
          );
        })}
      </div>
    </Card>
  );
}
