"use client";
import * as React from "react";
import {
  Inbox,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Minus,
  Building2,
  Wallet,
  CheckCircle2,
  Clock,
  Layers,
} from "lucide-react";
import { Card, Badge, CardHeader, IconChip } from "@/components/ui";
import { PageHero, HeroSelect } from "@/components/ui/page-hero";
import { fmtN, fmtRp, fmtPersen } from "@/lib/constants";
import { STATUS_COLOR, STATUS_COLOR_LAIN, type Status } from "@/lib/constants";
import { TAHAP_LABEL, type TahapPagu } from "@/lib/tahap-pagu";
import {
  buildMonitoringRows,
  summarizeMonitoring,
  tahapDeltas,
  MON_TAHAP,
  type MonRow,
} from "@/lib/monitoring-data";

export interface MonUsulanInput {
  id: string;
  tahun: number;
  tahap: string;
  status: string;
  total: number;
  satkerId: string;
  satkerNama: string;
  satkerKode: string;
}

export function MonitoringClient({ usulan }: { usulan: MonUsulanInput[] }) {
  const years = React.useMemo(
    () =>
      Array.from(new Set(usulan.map((u) => u.tahun))).sort((a, b) => b - a),
    [usulan],
  );
  const [tahun, setTahun] = React.useState<number | null>(years[0] ?? null);

  const rows = React.useMemo(
    () => buildMonitoringRows(usulan.filter((u) => u.tahun === tahun)),
    [usulan, tahun],
  );
  const summary = React.useMemo(() => summarizeMonitoring(rows), [rows]);

  // Total pagu per tahap (lintas satker) untuk baris footer.
  const tahapTotals = React.useMemo(() => {
    const t: Record<string, number> = {};
    for (const tp of MON_TAHAP) {
      t[tp] = rows.reduce((s, r) => s + (r.cells[tp]?.total ?? 0), 0);
    }
    return t;
  }, [rows]);

  const noData = usulan.length === 0;

  return (
    <div className="space-y-5">
      {/* ── Header hero ─────────────────────────────────────────────────── */}
      <PageHero
        eyebrow="Progres Anggaran"
        title="Monitoring"
        description="Progres pagu lintas tahap per satuan kerja."
      >
        <HeroSelect
          label="Tahun Anggaran"
          tone="accent"
          value={tahun ?? ""}
          onChange={(e) => setTahun(Number(e.target.value))}
          disabled={years.length === 0}
        >
          {years.length === 0 && <option value="">—</option>}
          {years.map((y) => (
            <option key={y} value={y}>
              TA {y}
            </option>
          ))}
        </HeroSelect>
      </PageHero>

      {noData ? (
        <Card className="p-10 text-center">
          <Inbox className="mx-auto mb-3 size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Belum ada usulan untuk dipantau.
          </p>
        </Card>
      ) : (
        <>
          {/* ── Kartu ringkasan ────────────────────────────────────────── */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              icon={Building2}
              label="Satuan Kerja"
              value={fmtN(summary.satkerCount)}
            />
            <StatTile
              icon={Wallet}
              label="Total Pagu Terkini"
              value={fmtRp(summary.totalPagu)}
              accent
            />
            <StatTile
              icon={CheckCircle2}
              label="Tahap Final"
              value={fmtN(summary.finalizedTahaps)}
            />
            <StatTile
              icon={Clock}
              label="Tahap Berjalan"
              value={fmtN(summary.inProgressTahaps)}
            />
          </div>

          {/* ── Tabel progres ──────────────────────────────────────────── */}
          <Card className="overflow-hidden">
            <CardHeader icon={<Layers />} title="Progres per Satuan Kerja" count={fmtN(rows.length)} />

            <div className="max-h-[64vh] overflow-auto px-3 pb-3">
              <table className="data-table text-sm">
                <thead>
                  <tr>
                    <th className="px-3">Satuan Kerja</th>
                    {MON_TAHAP.map((t) => (
                      <th key={t} className="px-3 text-right">
                        {TAHAP_LABEL[t as TahapPagu] ?? t}
                      </th>
                    ))}
                    <th className="px-3 text-center">Progres</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <SatkerRow key={r.satkerId} row={r} />
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="px-3 py-2.5">TOTAL</td>
                    {MON_TAHAP.map((t) => (
                      <td
                        key={t}
                        className="px-3 py-2.5 text-right tabular-nums"
                      >
                        {tahapTotals[t] ? fmtN(tahapTotals[t]) : "—"}
                      </td>
                    ))}
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

/* ── Komponen presentasional ─────────────────────────────────────────────── */

function StatTile({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  /** Kartu utama: latar teal penuh. */
  accent?: boolean;
}) {
  return (
    <Card className={`p-5 ${accent ? "!bg-primary !text-primary-foreground" : ""}`}>
      <IconChip className={accent ? "bg-peach-400 text-navy-800" : undefined}>
        <Icon />
      </IconChip>
      <p className={`mt-4 truncate text-sm ${accent ? "opacity-85" : "text-muted-foreground"}`}>
        {label}
      </p>
      <p className="mt-0.5 text-xl font-bold tabular-nums xl:text-2xl">{value}</p>
    </Card>
  );
}

function SatkerRow({ row }: { row: MonRow }) {
  const [open, setOpen] = React.useState(false);
  const deltas = React.useMemo(() => tahapDeltas(row), [row]);

  return (
    <>
      <tr
        className="cursor-pointer"
        onClick={() => setOpen((v) => !v)}
      >
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <ChevronRight
              className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`}
            />
            <div>
              <div className="font-medium">{row.satkerNama}</div>
              {row.satkerKode && (
                <div className="text-xs text-muted-foreground">{row.satkerKode}</div>
              )}
            </div>
          </div>
        </td>
        {MON_TAHAP.map((t) => {
          const c = row.cells[t];
          return (
            <td key={t} className="px-3 py-2.5 text-right">
              {c ? (
                <div className="flex flex-col items-end gap-0.5">
                  <span className="tabular-nums">{fmtN(c.total)}</span>
                  <Badge
                    className={`${STATUS_COLOR[c.status as Status] ?? STATUS_COLOR_LAIN} text-[10px]`}
                  >
                    {c.status}
                  </Badge>
                </div>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </td>
          );
        })}
        <td className="px-3 py-2.5">
          <ProgressDots count={row.finalizedCount} total={MON_TAHAP.length} />
        </td>
      </tr>

      {open && (
        <tr>
          <td colSpan={MON_TAHAP.length + 2} className="!rounded-xl !bg-muted/70 px-5 py-4">
            <div className="space-y-3">
              {/* Bar perbandingan antar tahap */}
              <div className="space-y-1.5">
                {MON_TAHAP.map((t) => {
                  const c = row.cells[t];
                  const pct =
                    c && row.maxTotal > 0 ? (c.total / row.maxTotal) * 100 : 0;
                  return (
                    <div key={t} className="flex items-center gap-2">
                      <div className="w-32 shrink-0 text-xs text-muted-foreground">
                        {TAHAP_LABEL[t as TahapPagu] ?? t}
                      </div>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.12]">
                        <div
                          className={`h-full rounded-full transition-[width] duration-500 ${c ? "bg-peach-400" : ""}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="w-32 shrink-0 text-right text-xs tabular-nums">
                        {c ? fmtN(c.total) : "—"}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selisih antar tahap */}
              {deltas.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {deltas.map((d) => (
                    <div
                      key={`${d.from}-${d.to}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-xs"
                    >
                      <span className="text-muted-foreground">
                        {TAHAP_LABEL[d.from as TahapPagu] ?? d.from} →{" "}
                        {TAHAP_LABEL[d.to as TahapPagu] ?? d.to}:
                      </span>
                      <DeltaTag delta={d.delta} pct={d.pct} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function DeltaTag({ delta, pct }: { delta: number; pct: number | null }) {
  const up = delta > 0;
  const flat = delta === 0;
  const cls = flat
    ? "text-muted-foreground"
    : up
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-red-600 dark:text-red-400";
  const Icon = flat ? Minus : up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${cls}`}>
      <Icon className="size-3.5" />
      {up ? "+" : ""}
      {fmtN(delta)}
      {pct != null && ` (${up ? "+" : ""}${fmtPersen(pct)})`}
    </span>
  );
}

function ProgressDots({ count, total }: { count: number; total: number }) {
  return (
    <div className="flex items-center justify-center gap-1">
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={`size-2.5 rounded-full ${i < count ? "bg-emerald-500" : "bg-muted-foreground/25"}`}
          title={`${count}/${total} tahap final`}
        />
      ))}
      <span className="ml-1 text-xs text-muted-foreground">
        {count}/{total}
      </span>
    </div>
  );
}
