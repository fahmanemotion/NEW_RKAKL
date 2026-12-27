"use client";
import React from "react";
import { Button } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { Loader2, Save, DownloadCloud, Info } from "lucide-react";
import { TorIsiFields } from "@/components/tor/tor-isi-fields";
import { DaftarCatatan } from "@/components/referensi/tor-bank-import";
import { ComboBox } from "@/components/ui/combobox";
import {
  ambilNaskah,
  loadProfilUsulan,
  loadTorIsi,
  loadTorTemplate,
  saveTorIsi,
  type IndeksPustaka,
  type TorIsi,
} from "@/lib/tor-isi-api";
import type { SumberDana } from "@/lib/sumber-dana";
import { urutkanMirip, type IsiSendiri } from "@/lib/tor-cocok";
import { isiSendiri, type TorKomponenItem } from "@/lib/tor-data";
import { isiPenanda, isiPenandaNarasi, nilaiProfil, type ProfilKampus } from "@/lib/tor-profil";
import { bagianKosong, gabungNarasi, NAMA_BAGIAN, perluDiperiksa } from "@/lib/tor-bank";

/** Apakah sebuah isi TOR punya narasi terisi (bukan sekadar kerangka kosong)? */
function adaNarasi(isi: TorIsi | null): boolean {
  return !!isi && Object.values(isi.narasi).some((t) => t && t.trim());
}
/** Salinan dalam — agar mengubah isian di sini tak pernah menyentuh objek template. */
function salin(isi: TorIsi): TorIsi {
  return {
    narasi: { ...isi.narasi },
    tahapan: isi.tahapan.map((t) => ({ ...t })),
    sumberDana: isi.sumberDana,
  };
}

/** Isi sebutan kampus agar yang tampil di layar sudah kalimat jadi. {TAHUN}, {VOLUME},
 *  dan {SUMBER_DANA} tetap penanda supaya selalu mengikuti kertas kerja. */
function denganProfil(isi: TorIsi, profil: ProfilKampus): TorIsi {
  const nilai = nilaiProfil(profil);
  return {
    ...isi,
    narasi: isiPenandaNarasi(isi.narasi, nilai),
    tahapan: isi.tahapan.map((t) => ({ ...t, nama: isiPenanda(t.nama, nilai) })),
  };
}

export function TorEditor({
  open,
  onClose,
  usulanId,
  komponen,
  pustaka: indeks,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  usulanId: string;
  komponen: TorKomponenItem | null;
  /** Daftar ringkas pustaka, untuk menyalin naskah komponen lain. */
  pustaka: IndeksPustaka[];
  onSaved: (komponenId: string, sendiri: IsiSendiri, sumberDana: SumberDana) => void;
}) {
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [isi, setIsi] = React.useState<TorIsi>({ narasi: {}, tahapan: [], sumberDana: "RM" });
  // true = isian saat ini berasal dari pustaka Referensi (belum disimpan ke usulan ini).
  const [fromTemplate, setFromTemplate] = React.useState(false);
  // Narasi pustaka (Referensi → NARASI TOR) untuk komponen ini; null bila belum ada.
  // Selalu diambil — bukan hanya saat isian kosong — agar tombol "Ambil dari
  // Referensi" tetap tersedia walau usulan ini sudah pernah diisi.
  const [tmpl, setTmpl] = React.useState<NonNullable<Awaited<ReturnType<typeof loadTorTemplate>>> | null>(null);

  // Naskah komponen lain yang disalin (kegiatan baru yang belum punya naskah sendiri).
  const [salinan, setSalinan] = React.useState<string>("");
  // Bagian yang kosong pada usulan ini dan baru saja dilengkapi dari pustaka.
  const [dilengkapi, setDilengkapi] = React.useState<string[]>([]);
  const pilihanSalin = React.useMemo(
    () =>
      open && komponen
        ? new Map(
            urutkanMirip(indeks, { kode: komponen.kodeLengkap, nama: komponen.uraian }).map((b) => [
              `${b.komponen_nama}${b.kode ? ` (${b.kode})` : ""}`,
              b.komponen_key,
            ]),
          )
        : new Map<string, string>(),
    [open, komponen, indeks],
  );

  React.useEffect(() => {
    if (!open || !komponen) return;
    setSalinan("");
    setDilengkapi([]);
    setLoading(true);
    setErr(null);
    setFromTemplate(false);
    setTmpl(null);
    Promise.all([
      loadTorIsi(usulanId, komponen.id),
      loadTorTemplate({ kode: komponen.kodeLengkap, nama: komponen.uraian }).catch(() => null),
      loadProfilUsulan(usulanId),
    ])
      .then(([tersimpan, pustaka, profil]) => {
        // Sumber dana menurut kertas kerja, bukan menurut naskah asal.
        const sumberDana = komponen.sumberDana ?? pustaka?.isi.sumberDana ?? "RM";
        if (pustaka) pustaka.isi = { ...denganProfil(pustaka.isi, profil), sumberDana };
        const adaPustaka = !!pustaka && adaNarasi(pustaka.isi);
        setTmpl(adaPustaka ? pustaka : null);
        // Usulan ini belum ada narasinya → langsung isi otomatis dari pustaka.
        if (!adaNarasi(tersimpan) && adaPustaka) {
          setIsi(salin(pustaka.isi));
          setFromTemplate(true);
          return;
        }
        if (!adaNarasi(tersimpan)) return setIsi({ ...tersimpan, sumberDana });
        const narasi = gabungNarasi(tersimpan.narasi, pustaka?.isi.narasi);
        setDilengkapi(bagianKosong(tersimpan.narasi).filter((b) => narasi[b]).map((b) => NAMA_BAGIAN[b]));
        setIsi({ ...tersimpan, narasi });
      })
      .catch((e) => setErr((e as Error).message))
      .finally(() => setLoading(false));
  }, [open, komponen, usulanId]);

  /** Tarik ulang narasi dari pustaka Referensi (menimpa isian di layar, bukan DB). */
  function ambilDariReferensi() {
    if (!tmpl) return;
    if (
      adaNarasi(isi) &&
      !confirm(
        "Isian di layar akan DIGANTI dengan narasi dari Referensi → NARASI TOR.\n\n" +
          "Yang tersimpan di usulan ini baru berubah setelah Anda menekan Simpan. " +
          "Pustaka di Referensi tidak akan ikut berubah.\n\nLanjutkan?",
      )
    )
      return;
    setIsi(salin(tmpl.isi));
    setFromTemplate(true);
    setSalinan("");
    setDilengkapi([]);
  }

  /** Salin naskah komponen lain sebagai bahan awal kegiatan baru. */
  async function salinDari(label: string) {
    const kunci = pilihanSalin.get(label);
    if (!kunci) return;
    if (adaNarasi(isi) && !confirm("Isian di layar akan diganti dengan naskah yang dipilih. Lanjutkan?")) return;
    setLoading(true);
    setErr(null);
    try {
      const [peta, profil] = await Promise.all([ambilNaskah([kunci]), loadProfilUsulan(usulanId)]);
      const naskah = peta.get(kunci);
      if (!naskah) throw new Error("Naskah tidak ditemukan. Muat ulang halaman lalu coba lagi.");
      setIsi({ ...denganProfil(naskah.isi, profil), sumberDana: isi.sumberDana });
      setFromTemplate(false);
      setSalinan(label);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function onSave() {
    if (!komponen) return;
    setBusy(true);
    setErr(null);
    try {
      await saveTorIsi(usulanId, komponen.id, isi);
      onSaved(komponen.id, isiSendiri(isi.narasi), isi.sumberDana);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="max-w-3xl"
      title={
        komponen ? (
          <span>
            Isi TOR — <span className="font-normal text-muted-foreground">{komponen.kode} {komponen.uraian}</span>
          </span>
        ) : (
          "Isi TOR"
        )
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          {err ? (
            <span className="text-sm text-destructive">{err}</span>
          ) : tmpl ? (
            <Button variant="outline" onClick={ambilDariReferensi} disabled={busy || loading}>
              <DownloadCloud className="size-4" /> Ambil dari Referensi
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Batal
            </Button>
            <Button onClick={onSave} disabled={busy || loading}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Simpan
            </Button>
          </div>
        </div>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" /> Memuat…
        </div>
      ) : (
        <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
          {fromTemplate ? (
            <div className="rounded-lg border border-brand-300 bg-brand-50 px-3 py-2 text-xs text-brand-800 dark:border-brand-900 dark:bg-brand-950/30 dark:text-brand-300">
              Terisi otomatis dari <strong>Referensi → NARASI TOR</strong>. Sesuaikan seperlunya, lalu{" "}
              <strong>Simpan</strong> untuk menyimpannya pada usulan ini. Perubahan di sini{" "}
              <strong>tidak mengubah</strong> pustaka di Referensi.
            </div>
          ) : tmpl ? (
            <div className="flex items-start gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {dilengkapi.length > 0 && (
                  <span className="mb-1 block text-foreground">
                    Bagian yang tadinya kosong dilengkapi dari pustaka: <strong>{dilengkapi.join(", ")}</strong>.
                  </span>
                )}
                Komponen ini punya narasi di <strong>Referensi → NARASI TOR</strong>. Isian di bawah
                adalah milik usulan ini. Tekan <strong>Ambil dari Referensi</strong> untuk menggantinya
                dengan narasi pustaka.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Belum ada naskah untuk komponen ini. Salin dari komponen yang mirip di bawah, atau tulis sendiri.
              </span>
            </div>
          )}
          {fromTemplate && tmpl && tmpl.cara === "mirip" && (
            <p className="rounded-lg border border-peach-300 bg-peach-50 px-3 py-2 text-xs text-peach-900 dark:border-peach-800 dark:bg-peach-950/30 dark:text-peach-200">
              Naskah ini milik komponen berjudul mirip: <strong>{tmpl.komponen_nama}</strong> ({tmpl.kode}). Pastikan
              isinya sesuai.
            </p>
          )}
          {fromTemplate && tmpl && perluDiperiksa(tmpl.catatan) && (
            <div className="rounded-lg border border-peach-300 bg-peach-50 px-3 py-2 dark:border-peach-800 dark:bg-peach-950/30">
              <p className="mb-1.5 text-xs font-semibold">Periksa bagian berikut sebelum disimpan</p>
              <DaftarCatatan catatan={tmpl.catatan.filter((c) => c.tingkat === "periksa")} />
            </div>
          )}
          {pilihanSalin.size > 0 && (
            <div className="block">
              <span className="mb-1 block text-xs font-medium">Salin dari komponen lain</span>
              <ComboBox
                options={[...pilihanSalin.keys()]}
                value={salinan}
                onChange={(v) => void salinDari(v)}
                placeholder="Pilih naskah; yang paling mirip ada di urutan atas"
                searchPlaceholder="Cari nama atau kode komponen…"
              />
              {salinan && (
                <p className="mt-1.5 text-xs text-peach-800 dark:text-peach-200">
                  Teksnya masih menyebut kegiatan asalnya. Ganti dengan <strong>{komponen?.uraian}</strong> sebelum
                  menyimpan.
                </p>
              )}
            </div>
          )}
          <TorIsiFields isi={isi} setIsi={setIsi} />
        </div>
      )}
    </Modal>
  );
}
