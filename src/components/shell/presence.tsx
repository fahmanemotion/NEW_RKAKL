'use client';
import * as React from 'react';
import { usePathname } from 'next/navigation';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase';
import type { CurrentUser } from '@/lib/auth';

export interface PresenceKro { id: string; kode: string; uraian: string }
export interface PresenceUser {
  userId: string;
  name: string;
  kros: PresenceKro[];
  /** true bila pengguna sedang berada di modul Penganggaran. */
  inPenganggaran: boolean;
  self: boolean;
}

type SetMyKros = (kros: PresenceKro[]) => void;

const SetterCtx = React.createContext<SetMyKros>(() => {});
const UsersCtx = React.createContext<{ users: PresenceUser[]; active: boolean }>({
  users: [],
  active: false,
});

/** Ambil usulanId dari path /penganggaran/{id} (daftar /penganggaran → null). */
function usulanIdFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/penganggaran\/([^/]+)/);
  return m ? m[1] : null;
}

/** Panel presence hanya relevan di modul Penganggaran. */
function isPenganggaran(pathname: string): boolean {
  return pathname === '/penganggaran' || pathname.startsWith('/penganggaran/');
}

type Ping = { id: string; name: string; kros: PresenceKro[]; ing: boolean };

const PRESENCE_CHANNEL = 'app-presence';
const PING_MS = 4000;    // umumkan kehadiran tiap 4 detik
const STALE_MS = 12000;  // anggap offline jika tak terdengar selama 12 detik

export function PresenceProvider({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const usulanId = usulanIdFromPath(pathname);
  const [users, setUsers] = React.useState<PresenceUser[]>([]);
  const myKrosRef = React.useRef<PresenceKro[]>([]);
  const channelRef = React.useRef<RealtimeChannel | null>(null);
  const pingRef = React.useRef<() => void>(() => {});

  const meId = user.id;
  const meName = user.nama ?? user.email ?? 'Pengguna';
  const meNameRef = React.useRef(meName);
  meNameRef.current = meName;
  const inPengRef = React.useRef(isPenganggaran(pathname));
  inPengRef.current = isPenganggaran(pathname);

  // Saat keluar dari halaman usulan, reset KRO. Setiap perpindahan halaman juga
  // diumumkan agar status "di modul lain" milik pengguna lain selalu mutakhir.
  React.useEffect(() => {
    if (!usulanId) myKrosRef.current = [];
    pingRef.current();
  }, [usulanId, pathname]);

  React.useEffect(() => {
    const supabase = createClient();
    // Pendekatan BROADCAST (bukan presence-state) supaya simetris & andal:
    // tiap klien mengumumkan dirinya berkala; klien lain menyimpan "last seen".
    const channel = supabase.channel(PRESENCE_CHANNEL, {
      // Privat: hanya akun yang sudah login & punya peran (RLS realtime.messages).
      config: { private: true, broadcast: { self: false } },
    });
    channelRef.current = channel;

    const seen = new Map<string, { name: string; kros: PresenceKro[]; ing: boolean; lastSeen: number }>();

    const rebuild = () => {
      const now = Date.now();
      const list: PresenceUser[] = [
        {
          userId: meId,
          name: meNameRef.current,
          kros: myKrosRef.current,
          inPenganggaran: inPengRef.current,
          self: true,
        },
      ];
      for (const [id, v] of Array.from(seen.entries())) {
        if (id === meId) continue;
        if (now - v.lastSeen > STALE_MS) {
          seen.delete(id);
          continue;
        }
        list.push({
          userId: id,
          name: v.name,
          kros: v.kros,
          inPenganggaran: v.ing,
          self: false,
        });
      }
      list.sort((a, b) =>
        a.self === b.self ? a.name.localeCompare(b.name, 'id') : a.self ? -1 : 1,
      );
      setUsers(list);
    };

    const ping = () => {
      void channel
        .send({
          type: 'broadcast',
          event: 'ping',
          payload: {
            id: meId,
            name: meNameRef.current,
            kros: myKrosRef.current,
            ing: inPengRef.current,
          } satisfies Ping,
        })
        .catch(() => {});
    };
    pingRef.current = ping;

    channel.on('broadcast', { event: 'ping' }, ({ payload }) => {
      const p = payload as Ping;
      if (!p?.id || p.id === meId) return;
      const isNew = !seen.has(p.id);
      seen.set(p.id, {
        name: p.name ?? 'Pengguna',
        kros: p.kros ?? [],
        ing: p.ing ?? false,
        lastSeen: Date.now(),
      });
      rebuild();
      // Balas agar pendatang (dan yang lain) langsung menemukan kita — dua arah.
      if (isNew) ping();
    });
    channel.on('broadcast', { event: 'bye' }, ({ payload }) => {
      const p = payload as { id?: string };
      if (p?.id && seen.delete(p.id)) rebuild();
    });

    let aktif = true;
    void supabase.realtime.setAuth().catch(() => {}).then(() => {
      if (!aktif) return;
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ping();
          rebuild();
        }
      });
    });

    const pingInterval = setInterval(ping, PING_MS);
    const pruneInterval = setInterval(rebuild, PING_MS);

    const bye = () => {
      void channel
        .send({ type: 'broadcast', event: 'bye', payload: { id: meId } })
        .catch(() => {});
    };
    window.addEventListener('pagehide', bye);

    return () => {
      aktif = false;
      clearInterval(pingInterval);
      clearInterval(pruneInterval);
      window.removeEventListener('pagehide', bye);
      bye();
      void supabase.removeChannel(channel);
      channelRef.current = null;
      pingRef.current = () => {};
      setUsers([]);
    };
  }, [meId]);

  // Stabil: identitasnya tidak berubah → grid tak re-render saat presence berubah.
  const setMyKros = React.useCallback<SetMyKros>((kros) => {
    myKrosRef.current = kros;
    pingRef.current();
  }, []);

  // Panel hanya ditampilkan di modul Penganggaran agar sidebar modul lain bersih.
  // Pelacakan tetap berjalan global supaya kehadiran tidak "hilang" saat
  // pengguna berpindah modul lalu kembali.
  const active = isPenganggaran(pathname);
  const usersValue = React.useMemo(() => ({ users, active }), [users, active]);

  return (
    <SetterCtx.Provider value={setMyKros}>
      <UsersCtx.Provider value={usersValue}>{children}</UsersCtx.Provider>
    </SetterCtx.Provider>
  );
}

/** Untuk grid: hanya setter KRO (stabil). */
export function usePresenceSetter(): SetMyKros {
  return React.useContext(SetterCtx);
}
/** Untuk panel: daftar pengguna + status aktif. */
export function usePresenceUsers() {
  return React.useContext(UsersCtx);
}

/** Panel sidebar: daftar pengguna LAIN yang sedang mengakses + KRO mereka.
 *  `ringkas` (sidebar dilipat, layar besar) → cukup titik + jumlah pengguna. */
export function PresencePanel({ ringkas = false }: { ringkas?: boolean }) {
  const { users, active } = usePresenceUsers();
  if (!active) return null;
  const others = users.filter((u) => !u.self);
  const titik = (
    <span className="relative flex size-2">
      <span className="absolute inline-flex size-2 animate-ping rounded-full bg-emerald-500/60" />
      <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
    </span>
  );

  return (
    <>
      {ringkas && (
        <div
          className="mx-auto mt-1 hidden items-center gap-1.5 rounded-full bg-muted px-2.5 py-1.5 text-xs font-semibold tabular-nums lg:flex"
          title={
            others.length
              ? `Sedang mengakses: ${others.map((u) => u.name).join(', ')}`
              : 'Belum ada pengguna lain yang mengakses'
          }
        >
          {titik}
          {others.length}
        </div>
      )}
      <div
        className={`mx-3 min-h-[130px] flex-1 flex-col border-t border-border pt-3 ${ringkas ? 'flex lg:hidden' : 'flex'}`}
      >
        <div className="flex items-center gap-2 px-3 pb-2 text-xs font-medium text-heading">
          {titik}
          Sedang mengakses
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-3">
          {others.length === 0 ? (
            <p className="px-3 text-xs text-muted-foreground">
              Belum ada pengguna lain yang mengakses.
            </p>
          ) : (
            others.map((u) => (
              <div key={u.userId} className="rounded-xl bg-muted px-3 py-2.5">
                <div className="truncate text-sm font-semibold">{u.name}</div>
                {u.kros.length === 0 ? (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {u.inPenganggaran ? 'belum memilih KRO' : 'di modul lain'}
                  </p>
                ) : (
                  <ol className="mt-1 space-y-0.5">
                    {u.kros.map((k, i) => (
                      <li key={`${k.id}-${i}`} className="flex gap-1.5 text-[11px] text-muted-foreground">
                        <span>{i + 1}.</span>
                        <span className="truncate tabular-nums text-foreground/80" title={k.uraian || k.kode}>{k.kode}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
