import * as React from 'react';
import { cn } from '@/lib/utils';
import { Select } from '@/components/ui';

/** Kepala halaman: kartu gradien teal→navy berisi judul (kiri) dan aksi (kanan). */
export function PageHero({
  eyebrow,
  title,
  description,
  icon,
  children,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'hero-surface flex flex-col gap-5 rounded-2xl p-6 sm:p-7 lg:flex-row lg:items-center lg:justify-between',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-4">
        {icon && (
          <span className="hero-glass grid size-12 shrink-0 place-items-center !rounded-full [&>svg]:size-5">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="text-xs font-medium text-white/90">{eyebrow}</p>}
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-white/90">{description}</p>}
        </div>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-end gap-2.5">{children}</div>}
    </section>
  );
}

/** Pemilih berbentuk pil untuk dipakai di atas kartu hero. */
export function HeroSelect({
  label,
  tone = 'glass',
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  /** `accent` = oranye (pilihan utama), `glass` = transparan. */
  tone?: 'accent' | 'glass';
}) {
  return (
    <Select
      aria-label={label}
      title={label}
      className={cn(
        'w-auto [&>option]:bg-card [&>option]:font-normal [&>option]:text-foreground',
        tone === 'accent'
          ? 'chevron-navy border-transparent bg-peach-400 font-semibold text-navy-800 hover:border-transparent focus-visible:ring-white'
          : 'chevron-putih border-white/50 bg-white/10 font-medium text-white hover:border-white focus-visible:border-white focus-visible:ring-white/60',
        className,
      )}
      {...props}
    />
  );
}
