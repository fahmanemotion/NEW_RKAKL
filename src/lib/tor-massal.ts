// SIPPT — buat banyak dokumen TOR sekaligus dalam satu ZIP, seluruhnya di peramban.
import PizZip from "pizzip";
import { siapkanTor } from "./tor-data";
import { generateTorBytes } from "./tor-generate";

export interface PilihanTor {
  id: string;
  /** Dimasukkan ke folder "Perlu diperiksa" agar tidak tercampur dengan yang siap. */
  periksa: boolean;
}

export async function buatZipTor(
  usulanId: string,
  daftar: PilihanTor[],
  onMaju?: (selesai: number) => void,
): Promise<Blob> {
  const bangun = await siapkanTor(usulanId, daftar.map((d) => d.id));
  const zip = new PizZip();
  for (let i = 0; i < daftar.length; i++) {
    const t = bangun(daftar[i].id);
    const dasar = (daftar[i].periksa ? "Perlu diperiksa/" : "") + t.filename.replace(/\.docx$/, "");
    let nama = `${dasar}.docx`;
    for (let n = 2; zip.file(nama); n++) nama = `${dasar}_${n}.docx`;
    zip.file(nama, generateTorBytes(t.tokens, t.logo, t.rab, t.narasi, t.tahapan));
    onMaju?.(i + 1);
    if (i % 3 === 2) await new Promise<void>((r) => setTimeout(r, 0)); // layar tetap merespons
  }
  // Tanpa kompresi ulang: isi .docx sudah terkompresi.
  return zip.generate({ type: "blob", compression: "STORE", mimeType: "application/zip" });
}
