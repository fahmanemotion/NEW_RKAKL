"use client";
import * as React from "react";
import { olahStatus, type HasilStatus, type StatusKro } from "@/lib/kro-izin";
import { ambilKro, jawabKro, lepasKro, sinkronKro } from "@/lib/kro-klaim-api";

const SINKRON_MS = 4000;
const KOSONG: StatusKro = { klaim: [], masuk: [], ditolak: [] };

/**
 * KRO yang sedang saya buka pada satu usulan, beserta proses minta izinnya.
 *
 * Semua panggilan database dijalankan BERURUTAN lewat satu antrean. Tanpa itu,
 * sinkron berkala yang masih berjalan bisa mengklaim ulang KRO yang baru dilepas.
 */
export function useKroKlaim(usulanId: string, saya: string) {
  const [status, setStatus] = React.useState<StatusKro | null>(null);
  const [dibuka, setDibuka] = React.useState<Set<string>>(new Set());
  const [menunggu, setMenunggu] = React.useState<string[]>([]);
  const [ditolak, setDitolak] = React.useState<HasilStatus["ditolak"]>([]);
  const [hilang, setHilang] = React.useState<HasilStatus["hilang"]>([]);
  // Dipakai modal sebagai centang awal: KRO yang masih saya pegang saat halaman
  // dimuat ulang.
  const [awal, setAwal] = React.useState<Set<string>>(new Set());
  const [selesai, setSelesai] = React.useState(0); // naik tiap pilihan diterapkan
  const [galat, setGalat] = React.useState(false); // sinkron terakhir gagal

  const r = React.useRef({
    dibuka: new Set<string>(),
    pilihan: null as Set<string> | null, // pilihan modal yang sedang diproses
    tahan: false, // ada yang ditolak → tunggu pengguna menekan Ok lagi
    siap: false,
    mati: false,
    sibuk: 0,
    antrean: Promise.resolve() as Promise<unknown>,
  }).current;

  const antre = React.useCallback(
    <T,>(kerja: () => Promise<T>): Promise<T> => {
      r.sibuk++;
      const p = r.antrean.then(kerja).finally(() => r.sibuk--);
      r.antrean = p.catch(() => {});
      return p;
    },
    [r],
  );

  /** Keluarkan KRO yang sudah bukan milik saya dari pilihan yang diproses. */
  const buangPilihan = React.useCallback(
    (ids: Set<string>) => {
      if (r.pilihan) r.pilihan = new Set([...r.pilihan].filter((id) => !ids.has(id)));
    },
    [r],
  );

  const ubahDibuka = React.useCallback(
    (next: Set<string>) => {
      r.dibuka = next;
      setDibuka(next);
    },
    [r],
  );

  /** Satu putaran sinkron (selalu dipanggil dari dalam antrean). */
  const putaran = React.useCallback(async () => {
    if (r.mati) return;
    const minta = [...(r.pilihan ?? [])].filter((id) => !r.dibuka.has(id));
    const s = await sinkronKro(usulanId, [...r.dibuka], minta);
    if (r.mati) return;
    setGalat(false);
    // Hanya render ulang bila memang ada yang berubah (grid bisa ribuan baris).
    setStatus((lama) => (JSON.stringify(lama) === JSON.stringify(s) ? lama : s));
    if (!r.siap) {
      r.siap = true;
      setAwal(new Set(s.klaim.filter((k) => k.user_id === saya).map((k) => k.kro_id)));
    }

    let h = olahStatus(r.dibuka, r.pilihan ?? [], s, saya);
    if (h.hilang.length) {
      const pergi = new Set(h.hilang.map((x) => x.kro_id));
      ubahDibuka(new Set([...r.dibuka].filter((id) => !pergi.has(id))));
      buangPilihan(pergi);
      const baru = h.hilang;
      setHilang((lama) => [...lama.filter((x) => !pergi.has(x.kro_id)), ...baru]);
      h = olahStatus(r.dibuka, r.pilihan ?? [], s, saya);
    }
    if (!r.pilihan || r.tahan) return;
    setMenunggu(h.menunggu);
    if (h.menunggu.length) return; // belum semua pemilik menjawab

    if (h.ditolak.length || h.didapat.length === 0) {
      // Tidak bisa masuk dengan pilihan ini. Yang sudah didapat tetap dipegang
      // sampai pengguna menekan Ok lagi atau membatalkan.
      r.tahan = true;
      r.pilihan = new Set(h.didapat);
      setDitolak(h.ditolak);
      return;
    }
    const didapat = new Set(h.didapat);
    const lepas = [...r.dibuka].filter((id) => !didapat.has(id));
    r.pilihan = null;
    setHilang((lama) => lama.filter((x) => !didapat.has(x.kro_id)));
    ubahDibuka(didapat);
    setAwal(new Set()); // centang awal hanya untuk pilihan pertama
    setSelesai((n) => n + 1);
    if (lepas.length) await lepasKro(usulanId, lepas);
  }, [buangPilihan, r, saya, ubahDibuka, usulanId]);

  /** Terapkan pilihan modal: ambil yang bebas, minta izin untuk sisanya. */
  const pilih = React.useCallback(
    (next: Set<string>) =>
      antre(async () => {
        const buang = [...(r.pilihan ?? [])].filter(
          (id) => !next.has(id) && !r.dibuka.has(id),
        );
        if (buang.length) await lepasKro(usulanId, buang);
        const baru = [...next].filter((id) => !r.dibuka.has(id));
        if (baru.length) await ambilKro(usulanId, baru);
        r.pilihan = new Set(next);
        r.tahan = false;
        setDitolak([]);
        await putaran();
      }),
    [antre, putaran, r, usulanId],
  );

  /** Batalkan pilihan yang sedang diproses / menunggu izin. */
  const batal = React.useCallback(
    () =>
      antre(async () => {
        const buang = [...(r.pilihan ?? [])].filter((id) => !r.dibuka.has(id));
        r.pilihan = null;
        r.tahan = false;
        setMenunggu([]);
        setDitolak([]);
        if (buang.length) await lepasKro(usulanId, buang);
        await putaran();
      }),
    [antre, putaran, r, usulanId],
  );

  /** Jawab permintaan masuk. Bila disetujui, KRO tertutup lewat `hilang`. */
  const jawab = React.useCallback(
    (peminta: string, kro: string[], setuju: boolean) =>
      antre(async () => {
        await jawabKro(usulanId, peminta, kro, setuju);
        if (setuju) buangPilihan(new Set(kro.filter((id) => !r.dibuka.has(id))));
        await putaran();
      }),
    [antre, buangPilihan, putaran, r, usulanId],
  );

  /** KRO yang baru saya tambahkan ke usulan → langsung dibuka & diklaim. */
  const tambah = React.useCallback(
    (id: string) => {
      ubahDibuka(new Set(r.dibuka).add(id));
      void antre(putaran).catch(() => {});
    },
    [antre, putaran, r, ubahDibuka],
  );

  /** Buang KRO yang sudah tidak ada di usulan (mis. dihapus). */
  const sisakan = React.useCallback(
    (ada: Set<string>) => {
      const next = [...r.dibuka].filter((id) => ada.has(id));
      if (next.length !== r.dibuka.size) ubahDibuka(new Set(next));
    },
    [r, ubahDibuka],
  );

  React.useEffect(() => {
    r.mati = false;
    // Gangguan jaringan sesaat diabaikan: dicoba lagi pada putaran berikutnya.
    const jalan = () => {
      if (r.sibuk === 0) void antre(putaran).catch(() => setGalat(true));
    };
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") jalan();
    };
    jalan();
    const iv = window.setInterval(jalan, SINKRON_MS);
    document.addEventListener("visibilitychange", saatTerlihat);
    return () => {
      window.clearInterval(iv);
      document.removeEventListener("visibilitychange", saatTerlihat);
      r.mati = true;
      // Keluar dari halaman → bebaskan semua KRO & batalkan permintaan. (Bila tab
      // ditutup, klaim kedaluwarsa sendiri di database.)
      void antre(async () => {
        const semua = [...new Set([...r.dibuka, ...(r.pilihan ?? [])])];
        if (r.mati && semua.length) await lepasKro(usulanId, semua);
      }).catch(() => {});
    };
  }, [antre, putaran, r, usulanId]);

  const { klaim, masuk } = status ?? KOSONG;
  /** KRO yang dibuka pengguna LAIN: id → nama. */
  const dipakai = React.useMemo(
    () => new Map(klaim.filter((k) => k.user_id !== saya).map((k) => [k.kro_id, k.nama])),
    [klaim, saya],
  );
  const tutupHilang = React.useCallback(() => setHilang([]), []);

  return {
    siap: status !== null,
    awal, dibuka, dipakai, masuk, menunggu, ditolak, hilang, selesai, galat,
    pilih, batal, jawab, tambah, sisakan, tutupHilang,
  };
}
