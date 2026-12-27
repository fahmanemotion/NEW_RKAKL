'use client';
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ── Button ─────────────────────────────────────────────────────────────── */
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        secondary: 'bg-accent text-accent-foreground hover:bg-brand-200 dark:hover:bg-brand-800',
        outline: 'border border-primary/45 bg-card text-foreground hover:border-primary hover:bg-accent hover:text-accent-foreground',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        success: 'bg-emerald-700 text-white hover:bg-emerald-800',
        // Aksen oranye: aksi utama di atas kartu hero.
        accent: 'bg-peach-400 font-semibold text-navy-800 hover:bg-peach-300 focus-visible:ring-white focus-visible:ring-offset-0',
        // Tombol kaca: aksi kedua di atas kartu hero.
        glass: 'border border-white/50 bg-white/10 text-white hover:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-0',
      },
      size: { default: 'h-10 px-5 py-2', sm: 'h-8 px-3.5 text-xs', lg: 'h-11 px-6', icon: 'h-10 w-10' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

/* ── Input ──────────────────────────────────────────────────────────────── */
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-full border border-input bg-card px-4 py-1 text-sm transition-colors placeholder:text-muted-foreground hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

/** Kotak cari: Input dengan ikon kaca pembesar. `className` untuk pembungkusnya. */
export function SearchInput({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={props.placeholder} className="pl-10" {...props} />
    </div>
  );
}

/* ── Select (native) ────────────────────────────────────────────────────── */
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'select-chevron flex h-10 w-full cursor-pointer truncate rounded-full border border-input bg-card px-4 text-sm transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...props}
    />
  ),
);
Select.displayName = 'Select';

/* ── Card ───────────────────────────────────────────────────────────────── */
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl border border-transparent bg-card text-card-foreground card-elevated dark:border-border', className)} {...p} />;
}

/** Lencana sumber dana: RM teal, BLU oranye, SBSN navy. */
export function SumberChip({ s }: { s: string }) {
  const cls =
    s === 'BLU'
      ? 'bg-peach-100 text-peach-800 dark:bg-peach-900/50 dark:text-peach-200'
      : s === 'SBSN'
        ? 'bg-navy-100 text-navy-700 dark:bg-navy-700/50 dark:text-navy-100'
        : 'bg-brand-100 text-brand-800 dark:bg-brand-800/60 dark:text-brand-100';
  return <span className={cn('inline-block rounded-full px-2 py-0.5 text-[10px] font-bold', cls)}>{s}</span>;
}

/** Ikon dalam lingkaran teal muda, dipakai di judul kartu. */
export function IconChip({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground [&>svg]:size-[18px]', className)} {...p} />;
}

/** Judul kartu: ikon + judul + keterangan di kiri, aksi di kanan. */
export function CardHeader({
  icon,
  title,
  description,
  count,
  children,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  count?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon && <IconChip>{icon}</IconChip>}
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold leading-tight">
            {title}
            {count != null && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                {count}
              </span>
            )}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/* ── Badge ──────────────────────────────────────────────────────────────── */
export function Badge({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', className)} {...p} />;
}

/* ── Skeleton ───────────────────────────────────────────────────────────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('relative overflow-hidden rounded-lg bg-muted', className)}>
    <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/30 to-transparent" />
  </div>;
}
