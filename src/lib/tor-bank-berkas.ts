// SIPPT — baca berkas bank TOR di peramban: .docx satuan maupun .zip hasil unduhan
// folder Google Drive. Tidak ada berkas yang dikirim ke server.
import PizZip from "pizzip";
import { uraiTorBank, type HasilBankTor } from "./tor-bank";
import { kunciBank } from "./tor-cocok";

export interface BerkasTerurai {
  sumber: string; // nama berkas asal
  hasil: HasilBankTor;
}
export interface BerkasGagal {
  sumber: string;
  alasan: string;
}
interface Bahan {
  nama: string;
  isi: () => Promise<ArrayBuffer | Uint8Array>;
}

const MAKS_DOCX = 40 * 1024 * 1024;
const namaPendek = (p: string) => p.split(/[\\/]/).pop() ?? p;
/** Beri kesempatan layar menggambar kemajuan di antara berkas. */
const jeda = () => new Promise<void>((r) => setTimeout(r, 0));

async function kumpulkan(files: File[], gagal: BerkasGagal[]): Promise<Bahan[]> {
  const bahan: Bahan[] = [];
  const terima = (nama: string, ukuran: number, isi: Bahan["isi"]) => {
    if (/^~\$|^\._/.test(namaPendek(nama))) return; // berkas sementara Word / macOS
    if (/\.doc$/i.test(nama)) gagal.push({ sumber: namaPendek(nama), alasan: "Format .doc lama. Buka di Word, simpan sebagai .docx, lalu impor lagi." });
    else if (!/\.docx$/i.test(nama)) return;
    else if (ukuran > MAKS_DOCX) gagal.push({ sumber: namaPendek(nama), alasan: "Berkas terlalu besar (lebih dari 40 MB)." });
    else bahan.push({ nama: namaPendek(nama), isi });
  };
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) { terima(f.name, f.size, () => f.arrayBuffer()); continue; }
    try {
      const zip = new PizZip(await f.arrayBuffer());
      for (const [nama, e] of Object.entries(zip.files)) if (!e.dir) terima(nama, 0, async () => e.asUint8Array());
    } catch {
      gagal.push({ sumber: f.name, alasan: "Berkas ZIP rusak atau tidak bisa dibuka." });
    }
  }
  return bahan;
}

export async function bacaBankTor(
  files: File[],
  onMaju?: (selesai: number, total: number) => void,
): Promise<{ terurai: BerkasTerurai[]; gagal: BerkasGagal[] }> {
  const gagal: BerkasGagal[] = [];
  const bahan = await kumpulkan(files, gagal);
  const terurai: BerkasTerurai[] = [];
  for (let i = 0; i < bahan.length; i++) {
    const b = bahan[i];
    try {
      const xml = new PizZip(await b.isi()).file("word/document.xml")?.asText();
      if (!xml) throw new Error("bukan dokumen Word");
      const hasil = uraiTorBank(b.nama, xml);
      if (Object.keys(hasil.narasi).length < 3) gagal.push({ sumber: b.nama, alasan: "Susunannya bukan TOR/KAK yang dikenali." });
      else terurai.push({ sumber: b.nama, hasil });
    } catch {
      gagal.push({ sumber: b.nama, alasan: "Berkas rusak atau bukan dokumen Word." });
    }
    onMaju?.(i + 1, bahan.length);
    if (i % 4 === 3) await jeda();
  }
  return { ...gabungGanda(terurai, gagal), gagal };
}

/** Dua berkas untuk komponen yang sama → pakai yang bertanda "Rev". */
function gabungGanda(terurai: BerkasTerurai[], gagal: BerkasGagal[]): { terurai: BerkasTerurai[] } {
  const peta = new Map<string, BerkasTerurai>();
  for (const t of terurai) {
    const k = kunciBank(t.hasil.kode, t.hasil.nama);
    const ada = peta.get(k);
    if (!ada) { peta.set(k, t); continue; }
    const [pakai, lewat] = t.hasil.revisi && !ada.hasil.revisi ? [t, ada] : [ada, t];
    peta.set(k, pakai);
    gagal.push({ sumber: lewat.sumber, alasan: `Komponen yang sama sudah diwakili ${pakai.sumber}.` });
  }
  return { terurai: [...peta.values()].sort((a, b) => a.hasil.kode.localeCompare(b.hasil.kode)) };
}

