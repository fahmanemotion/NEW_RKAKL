"use client";
import * as React from "react";
import { TAHAP_ORDER, type TahapPagu } from "@/lib/tahap-pagu";
import { KertasKerjaImport } from "./kertas-kerja-import";
import { LaporanClient, type LaporanUsulan } from "./laporan-client";
import { TorSection } from "./tor-section";

const urutTahap = (u: LaporanUsulan) => TAHAP_ORDER.indexOf(u.tahap as TahapPagu);

/** Isi halaman Laporan. Tahun Anggaran di header juga menentukan usulan tujuan impor. */
export function LaporanHalaman({ usulanList }: { usulanList: LaporanUsulan[] }) {
  // Daftar dari server terurut tahun menurun → bawaan = tahun terbaru.
  const [tahun, setTahun] = React.useState<number | null>(usulanList[0]?.tahun ?? null);
  const usulanTahunIni = React.useMemo(
    () => usulanList.filter((u) => u.tahun === tahun).sort((a, b) => urutTahap(b) - urutTahap(a)),
    [usulanList, tahun],
  );

  return (
    <div className="space-y-5">
      <LaporanClient usulanList={usulanList} tahun={tahun} onTahun={setTahun} />
      <TorSection usulanList={usulanList} />
      <KertasKerjaImport usulanList={usulanTahunIni} tahun={tahun} />
    </div>
  );
}
