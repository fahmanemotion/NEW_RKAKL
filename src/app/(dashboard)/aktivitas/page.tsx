import { requireUser } from "@/lib/auth";
import { AktivitasClient } from "@/components/aktivitas/aktivitas-client";
import { Card } from "@/components/ui";

export default async function AktivitasPage() {
  const user = await requireUser();
  // Datanya sendiri dijaga di database: aktivitas_anggaran() menolak selain Administrator.
  if (user.role !== "Administrator") {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Hanya Administrator yang dapat melihat aktivitas pengguna.
      </Card>
    );
  }
  return <AktivitasClient />;
}
