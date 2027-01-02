import type { RoleName } from '@/lib/constants';
import {
  LayoutDashboard, FileSpreadsheet, ClipboardCheck, LineChart,
  Database, Users, FileText, History, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  /** Awalan alamat untuk menandai menu aktif, bila berbeda dari href. */
  awalan?: string;
  icon: LucideIcon;
  roles: RoleName[]; // peran yang boleh melihat
  group: 'Menu' | 'Administrasi'; // pengelompokan di sidebar
}

export const NAV: NavItem[] = [
  { label: 'Dashboard',    href: '/dashboard',    icon: LayoutDashboard, group: 'Menu', roles: ['Administrator', 'Operator', 'Reviewer', 'Pimpinan'] },
  { label: 'Penganggaran', href: '/penganggaran', icon: FileSpreadsheet, group: 'Menu', roles: ['Administrator', 'Operator'] },
  { label: 'Review',       href: '/review',       icon: ClipboardCheck,  group: 'Menu', roles: ['Administrator', 'Operator', 'Reviewer'] },
  { label: 'Monitoring',   href: '/monitoring',   icon: LineChart,       group: 'Menu', roles: ['Administrator', 'Pimpinan'] },
  // Operator menyusun TOR & RAB serta mengimpor kertas kerja dari menu Laporan.
  { label: 'Laporan',      href: '/laporan',      icon: FileText,        group: 'Menu', roles: ['Administrator', 'Operator', 'Pimpinan'] },
  { label: 'Aktivitas',    href: '/aktivitas',    icon: History,         group: 'Menu', roles: ['Administrator'] },
  { label: 'Referensi',    href: '/referensi/kode', awalan: '/referensi', icon: Database,        group: 'Administrasi', roles: ['Administrator'] },
  { label: 'Pengguna',     href: '/pengguna',     icon: Users,           group: 'Administrasi', roles: ['Administrator'] },
];

export const menuAktif = (n: NavItem, pathname: string) => pathname.startsWith(n.awalan ?? n.href);

export function navForRole(role: RoleName | null): NavItem[] {
  if (!role) return NAV.filter((n) => n.href === '/dashboard');
  return NAV.filter((n) => n.roles.includes(role));
}
