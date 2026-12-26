"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge, Card, Select } from "@/components/ui";
import { DeleteUsulanButton } from "@/components/penganggaran/delete-usulan-button";
import { fmtRp, STATUS_COLOR, type Status } from "@/lib/constants";
import {
  pilihTahun,
  punyaTahapSetelahnya,
  TAHAP_LABEL,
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
    <div className="space-y-3">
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
          className="w-auto min-w-[130px]"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              TA {y}
            </option>
          ))}
        </Select>
      </div>

      <Card className="divide-y divide-border">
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
            return (
              <div key={u.id} className="flex items-center hover:bg-accent">
                <Link
                  href={`/penganggaran/${u.id}`}
                  className="flex flex-1 items-center gap-4 p-4"
                >
                  <div className="flex-1">
                    <div className="font-medium">{title}</div>
                    <div className="text-xs text-muted-foreground">
                      {u.kegiatan?.nama_kegiatan
                        ? `${u.kegiatan.kode_kegiatan ?? ""} ${u.kegiatan.nama_kegiatan}`
                        : (u.program?.nama_program ?? "")}
                    </div>
                    <div className="text-sm text-muted-foreground tabular-nums">
                      {fmtRp(u.total_anggaran)}
                    </div>
                  </div>
                  <Badge className={STATUS_COLOR[u.status as Status]}>
                    {u.status}
                  </Badge>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
                <div className="px-3">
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
              </div>
            );
          })}
      </Card>
    </div>
  );
}
