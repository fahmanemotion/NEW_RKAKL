"use server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase-admin";
import { BACKUP_TABLES, CONFLICT_KEY, stripAuthFields } from "@/lib/backup";

// Backup & pemulihan berjalan PER POTONGAN: satu permintaan ke server dibatasi
// ±4,5 MB oleh Vercel, sedangkan seluruh data sudah melebihi itu.

type Row = Record<string, unknown>;

/** Klien service-role, hanya setelah dipastikan Administrator & tabelnya terdaftar. */
async function akses(table: string) {
  const user = await requireUser();
  if (user.role !== "Administrator") throw new Error("Hanya Administrator yang dapat membuat atau memulihkan backup.");
  if (!BACKUP_TABLES.includes(table)) throw new Error("Tabel tidak dikenal.");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createAdminClient() as unknown as { from: (t: string) => any };
}

export type HasilBaca = { ok: true; rows: Row[]; lagi: boolean } | { ok: false; error: string };

/** Baca satu halaman sebuah tabel. `lagi` = masih ada halaman berikutnya. */
export async function bacaBackupAction(table: string, halaman: number): Promise<HasilBaca> {
  try {
    const sb = await akses(table);
    const n = table === "tor_isi_template" ? 200 : 1000; // naskah TOR besar per barisnya
    let q = sb.from(table).select("*");
    // Urutan tetap wajib agar tidak ada baris terlewat/ganda antar-halaman.
    for (const k of (CONFLICT_KEY[table] ?? "id").split(",")) q = q.order(k);
    const { data, error } = await q.range(halaman * n, halaman * n + n - 1);
    // Tabel belum dibuat di server ini → dilewati. Galat lain TIDAK boleh diam-diam.
    if (error?.code === "42P01" || error?.code === "PGRST205") return { ok: true, rows: [], lagi: false };
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = (data ?? []) as Row[];
    return { ok: true, rows: stripAuthFields(table, rows), lagi: rows.length === n };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Pulihkan satu potongan baris (upsert per kunci: aman diulang). */
export async function pulihkanBackupAction(table: string, rows: Row[]): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await akses(table);
    const { error } = await sb.from(table).upsert(stripAuthFields(table, rows), { onConflict: CONFLICT_KEY[table] ?? "id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
