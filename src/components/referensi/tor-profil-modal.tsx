"use client";
import * as React from "react";
import { Loader2, Save } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { listProfilSatker, simpanProfilSatker, type SatkerProfil } from "@/lib/tor-isi-api";
import type { ProfilKampus } from "@/lib/tor-profil";

const ISIAN: { k: keyof ProfilKampus; label: string; baris?: number; bantuan?: string }[] = [
  { k: "nama", label: "Nama kampus" },
  { k: "singkat", label: "Nama singkat" },
  { k: "pimpinan", label: "Jabatan pimpinan" },
  { k: "kota", label: "Kota" },
  { k: "unit_diklat", label: "Unit pelaksana diklat" },
  { k: "peraturan_sbm", label: "Peraturan Standar Biaya Masukan", baris: 2, bantuan: "Ganti setiap tahun di sini; semua TOR ikut berubah." },
  { k: "profil", label: "Perkenalan kampus", baris: 6, bantuan: "Paragraf pembuka Gambaran Umum." },
  { k: "lokasi", label: "Lokasi", baris: 3, bantuan: "Satu lokasi per baris." },
  { k: "dasar_hukum", label: "Dasar hukum kampus", baris: 6, bantuan: "Statuta, organisasi, penetapan BLU, dan tarif. Satu peraturan per baris." },
];

export function TorProfilModal({ onClose }: { onClose: () => void }) {
  const [daftar, setDaftar] = React.useState<SatkerProfil[] | null>(null);
  const [id, setId] = React.useState("");
  const [profil, setProfil] = React.useState<ProfilKampus | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    listProfilSatker()
      .then((d) => {
        setDaftar(d);
        setId(d[0]?.id ?? "");
        setProfil(d[0]?.profil ?? null);
      })
      .catch((e) => setErr((e as Error).message));
  }, []);

  async function onSimpan() {
    if (!profil) return;
    setBusy(true);
    setErr(null);
    try {
      await simpanProfilSatker(id, profil);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  const pilih = daftar?.find((d) => d.id === id);

  return (
    <Modal
      open
      onClose={onClose}
      dismissable={!busy}
      title="Profil Kampus untuk TOR"
      footer={
        <>
          {err && <p className="mr-auto self-center text-xs text-destructive">{err}</p>}
          <Button variant="outline" onClick={onClose} disabled={busy}>Batal</Button>
          <Button onClick={onSimpan} disabled={busy || !profil?.nama.trim()}>
            {busy ? <Loader2 className="animate-spin" /> : <Save />} Simpan
          </Button>
        </>
      }
    >
      {!profil ? (
        <div className="grid place-items-center py-10 text-muted-foreground">{err ? null : <Loader2 className="size-5 animate-spin" />}</div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Naskah bank TOR berlaku untuk semua kampus. Isian di bawah menggantikan sebutan kampus di setiap TOR.
            {pilih && !pilih.tersimpan && " Saat ini memakai isian bawaan; periksa lalu Simpan."}
          </p>
          {(daftar?.length ?? 0) > 1 && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Satker</span>
              <Select
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                  setProfil(daftar!.find((d) => d.id === e.target.value)!.profil);
                }}
              >
                {daftar!.map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}
              </Select>
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {ISIAN.map((f) => (
              <label key={f.k} className={f.baris || f.k === "unit_diklat" ? "block sm:col-span-2" : "block"}>
                <span className="mb-1 block text-xs font-medium">{f.label}</span>
                {f.baris ? (
                  <textarea
                    rows={f.baris}
                    className="w-full rounded-2xl border border-input bg-card px-4 py-2.5 text-sm hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    value={profil[f.k]}
                    onChange={(e) => setProfil({ ...profil, [f.k]: e.target.value })}
                  />
                ) : (
                  <Input value={profil[f.k]} onChange={(e) => setProfil({ ...profil, [f.k]: e.target.value })} />
                )}
                {f.bantuan && <span className="mt-1 block text-[11px] text-muted-foreground">{f.bantuan}</span>}
              </label>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
