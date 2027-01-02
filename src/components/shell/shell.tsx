'use client';
import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, LogOut, Menu, X } from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { cn, initials } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme';
import { Brand } from './brand';
import { KeteranganMenu } from './keterangan-menu';
import { menuAktif, NAV, navForRole, type NavItem } from './nav';
import { PresenceProvider, PresencePanel } from './presence';
import { RouteProgress, LinkPendingIcon } from '@/components/ui/loading';
import type { CurrentUser } from '@/lib/auth';

const LIPAT_KEY = 'sippt:sidebar_lipat';
const GROUPS: NavItem['group'][] = ['Menu', 'Administrasi'];

export function Shell({ user, satkerLogo, children }: { user: CurrentUser; satkerLogo?: string | null; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  // Sidebar dilipat (hanya layar besar). Pilihan diingat di peramban ini.
  const [lipat, setLipat] = React.useState(false);
  const sidebarRef = React.useRef<HTMLElement>(null);
  const items = navForRole(user.role);
  const title = NAV.find((n) => menuAktif(n, pathname))?.label ?? '';

  React.useEffect(() => {
    try { setLipat(localStorage.getItem(LIPAT_KEY) === '1'); } catch { /* abaikan */ }
  }, []);

  function toggleLipat() {
    const next = !lipat;
    setLipat(next);
    try { localStorage.setItem(LIPAT_KEY, next ? '1' : '0'); } catch { /* abaikan */ }
  }

  async function logout() {
    await createClient().auth.signOut({ scope: 'local' }); // perangkat ini saja
    router.replace('/login');
    router.refresh();
  }

  return (
    <PresenceProvider user={user}>
      <RouteProgress />
      <div className="min-h-screen">
        {/* ── Header: menyatu dengan latar ────────────────────────────── */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 bg-background/90 px-4 backdrop-blur-md lg:h-[76px] lg:px-5">
          <button
            className="grid size-10 shrink-0 place-items-center rounded-full border border-foreground/70 bg-card text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Buka menu"
          >
            <Menu className="size-5" />
          </button>

          <div className="hidden w-[15rem] shrink-0 lg:block">
            <Brand caption={user.satker_nama ?? 'Satuan Kerja'} />
          </div>
          <div className="hidden h-9 w-px bg-border lg:block" />
          {satkerLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={satkerLogo}
              alt="Logo satker"
              className="h-9 w-auto max-w-[90px] shrink-0 object-contain sm:max-w-[150px] lg:ml-2"
            />
          )}
          <p
            className={cn(
              'truncate text-lg font-semibold text-heading lg:pl-2 lg:text-2xl lg:font-medium',
              satkerLogo && 'hidden sm:block', // layar sempit: ruangnya untuk logo
            )}
          >
            {title}
          </p>

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <div className="flex items-center gap-2.5">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full border border-foreground/70 bg-card text-sm font-bold text-primary"
                title={user.nama ?? undefined}
                aria-hidden
              >
                {initials(user.nama)}
              </span>
              <div className="hidden max-w-[200px] sm:block">
                <div className="truncate text-sm font-semibold leading-tight">{user.nama}</div>
                {user.role && <div className="truncate text-xs text-muted-foreground">{user.role}</div>}
              </div>
            </div>
            <button
              onClick={logout}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-foreground/70 bg-card px-3 text-sm font-medium text-muted-foreground transition-colors hover:border-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-4"
              title="Keluar dari aplikasi"
            >
              <LogOut className="size-4" />
              <span className="hidden lg:inline">Keluar</span>
              <span className="sr-only lg:hidden">Keluar</span>
            </button>
          </div>
        </header>

        {open && (
          <div
            className="fixed inset-0 z-30 animate-fade-in bg-navy-950/45 backdrop-blur-sm lg:hidden"
            onClick={() => setOpen(false)}
          />
        )}

        {/* ── Sidebar: kartu mengambang ───────────────────────────────── */}
        <aside
          ref={sidebarRef}
          className={cn(
            'fixed bottom-3 left-3 top-3 z-40 flex w-64 -translate-x-[110%] flex-col overflow-y-auto rounded-3xl border border-transparent bg-card card-elevated transition-[transform,width] duration-200 dark:border-border',
            'lg:bottom-5 lg:left-5 lg:top-[76px] lg:z-10 lg:translate-x-0',
            open && 'translate-x-0',
            lipat ? 'lg:w-[72px]' : 'lg:w-60',
          )}
        >
          <div className="flex items-center justify-between gap-2 px-5 pt-5 lg:hidden">
            <Brand caption={user.satker_nama ?? 'Satuan Kerja'} />
            <button
              className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"
              onClick={() => setOpen(false)}
              aria-label="Tutup menu"
            >
              <X className="size-5" />
            </button>
          </div>

          <nav className="shrink-0 px-3 pb-3 pt-4" aria-label="Menu utama">
            {GROUPS.map((g) => {
              const list = items.filter((it) => it.group === g);
              if (list.length === 0) return null;
              return (
                <div key={g} className="[&+&]:mt-3 [&+&]:border-t [&+&]:border-border [&+&]:pt-3">
                  <div className={cn('mb-1.5 flex h-8 items-center justify-between pl-3 pr-1', lipat && (g === 'Menu' ? 'lg:justify-center lg:px-0' : 'lg:hidden'))}>
                    <span className={cn('text-xs font-medium uppercase tracking-wide text-heading', lipat && 'lg:hidden')}>
                      {g}
                    </span>
                    {g === 'Menu' && (
                      <button
                        type="button"
                        onClick={toggleLipat}
                        className="hidden size-7 place-items-center rounded-full border border-foreground/70 text-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:grid"
                        aria-label={lipat ? 'Lebarkan menu' : 'Lipat menu'}
                        data-tip={lipat ? 'Lebarkan menu' : 'Lipat menu'}
                      >
                        <ChevronLeft className={cn('size-4 transition-transform', lipat && 'rotate-180')} />
                      </button>
                    )}
                  </div>
                  <ul className="space-y-1">
                    {list.map((it) => {
                      const active = menuAktif(it, pathname);
                      return (
                        <li key={it.href}>
                          <Link
                            href={it.href}
                            onClick={() => setOpen(false)}
                            aria-current={active ? 'page' : undefined}
                            data-tip={lipat ? it.label : undefined}
                            className={cn(
                              'flex h-11 items-center gap-3 rounded-full px-4 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              lipat && 'lg:justify-center lg:px-0',
                              active
                                ? 'bg-primary font-medium text-primary-foreground'
                                : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
                            )}
                          >
                            <LinkPendingIcon Icon={it.icon} className="size-5 shrink-0" />
                            <span className={cn(lipat && 'lg:sr-only')}>{it.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>

          {/* Panel kolaborasi (hanya di modul Penganggaran). */}
          <PresencePanel ringkas={lipat} />
        </aside>
        <KeteranganMenu wadah={sidebarRef} />

        {/* ── Konten ──────────────────────────────────────────────────── */}
        <main
          className={cn(
            'px-4 pb-6 transition-[padding] duration-200 lg:pr-5',
            lipat ? 'lg:pl-[112px]' : 'lg:pl-[280px]',
          )}
        >
          {children}
        </main>
      </div>
    </PresenceProvider>
  );
}
