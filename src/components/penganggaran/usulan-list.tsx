"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge, Card, Select } from "@/components/ui";
import { DeleteUsulanButton } from "@/components/penganggaran/delete-usulan-button";
import { siapkanStruktur } from "@/lib/struktur";
import { fmtRp, STATUS_COLOR, type Status } from "@/lib/constants";
import {
  pilihTahun,
  punyaTahapSetelahnya,
  TAHAP_LABEL,
  TAHAP_ORDER,
  type TahapPagu,
} from "@/lib/tahap-pagu";

export interface UsulanListRow {
  id: string;
  satker_id: string | null;
  tahun_anggaran: number;
  tahap_pagu: string | null;
  status: string;
  total_anggaran: number | null;
  program: { nama_program: string | null } | null;
  kegiatan: {
    kode_kegiatan: string | null;
    nama_kegiatan: string | null;
  } | null;
}

/**
 * Daftar usulan untuk SATU tahun anggaran (maks. 4 tahap pagu per satker).
 * Tahun terpilih disimpan di URL (?tahun=2027), sehingga tetap sama setelah
 * halaman dimuat ulang atau setelah kembali dari halaman input.
 */
export function UsulanList({ rows }: { rows: UsulanListRow[] }) {
  const params = useSearchParams();
  const years = React.useMemo(
    () =>
      Array.from(new Set(rows.map((u) => u.tahun_anggaran))).sort(
        (a, b) => b - a,
      ),
    [rows],
  );
  const tahun = pilihTahun(years, params.get("tahun"));

  if (rows.length === 0) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Belum ada usulan. Klik{" "}
        <span className="font-medium text-primary">Buat Usulan</span> untuk
        memulai.
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-4">
        <div>
          <h2 className="text-base font-semibold">Tahap Pagu TA {tahun}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Klik salah satu tahap untuk mengisi rinciannya.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="filter-tahun"
            className="text-sm font-medium text-muted-foreground"
          >
            Tahun Anggaran
          </label>
          <Select
            id="filter-tahun"
            value={tahun ?? ""}
            onChange={(e) =>
              // Data semua tahun sudah ada di klien → cukup ganti URL, tanpa
              // memuat ulang dari server.
              window.history.replaceState(null, "", `?tahun=${e.target.value}`)
            }
            className="w-auto min-w-[120px] font-medium"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                TA {y}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <ul className="space-y-3">
        {rows
          .filter((u) => u.tahun_anggaran === tahun)
          .map((u) => {
            const title = `TA ${u.tahun_anggaran} — ${
              TAHAP_LABEL[u.tahap_pagu as TahapPagu] ?? "Usulan"
            }`;
            // Hanya tahap terakhir pada tahun ini & masih Draft yang bisa
            // dihapus (semua peran).
            const isDraft = u.status === "Draft";
            const canDelete = isDraft && !punyaTahapSetelahnya(u, rows);
            const urutan = TAHAP_ORDER.indexOf(u.tahap_pagu as TahapPagu) + 1;
            return (
              <li
                key={u.id}
                className="group flex items-center rounded-xl bg-muted transition-colors hover:bg-accent"
              >
                <Link
                  href={`/penganggaran/${u.id}`}
                  onPointerDown={() => siapkanStruktur(u.id)}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="hidden size-11 shrink-0 place-items-center rounded-full bg-card text-base font-bold tabular-nums text-primary sm:grid">
                    {urutan || "–"}
                  </span>
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="truncate font-semibold text-heading">{title}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {u.kegiatan?.nama_kegiatan
                        ? `${u.kegiatan.kode_kegiatan ?? ""} ${u.kegiatan.nama_kegiatan}`
                        : (u.program?.nama_program ?? "")}
                    </div>
                  </div>
                  <div className="text-base font-bold tabular-nums">
                    {fmtRp(u.total_anggaran)}
                  </div>
                  <Badge className={STATUS_COLOR[u.status as Status]}>
                    {u.status}
                  </Badge>
                  <ChevronRight className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:block" />
                </Link>
                <div className="pr-3">
                  <DeleteUsulanButton
                    id={u.id}
                    title={title}
                    disabled={!canDelete}
                    disabledReason={
                      !isDraft
                        ? "Tahap Final harus dikembalikan ke Draft sebelum dihapus"
                        : "Hapus dahulu tahap setelahnya — penghapusan harus berurutan dari tahap terakhir"
                    }
                  />
                </div>
              </li>
            );
          })}
      </ul>
    </Card>
  );
}
