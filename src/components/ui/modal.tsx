'use client';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** Jika false: sembunyikan tombol X, nonaktifkan ESC & klik-luar untuk tutup. */
  dismissable?: boolean;
}

const tanpaLangganan = () => () => {};
/** false saat dirender di server & hidrasi (belum ada <body>), lalu true. */
const useDiPeramban = () => React.useSyncExternalStore(tanpaLangganan, () => true, () => false);

/** Modal ringan tanpa dependensi Radix: overlay + ESC + klik luar untuk tutup. */
export function Modal({ open, onClose, title, children, footer, className, dismissable = true }: ModalProps) {
  const diPeramban = useDiPeramban();
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && dismissable) onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose, dismissable]);

  if (!open || !diPeramban) return null;
  // Dirender langsung di <body> supaya selalu tampil di atas header & kartu,
  // di mana pun tombol pembukanya berada.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center overflow-y-auto bg-navy-950/45 p-2 backdrop-blur-sm sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && dismissable) onClose(); }}
    >
      <div role="dialog" aria-modal="true" className={cn('my-[3vh] flex max-h-[94vh] w-full max-w-2xl flex-col animate-pop-in rounded-3xl border border-transparent bg-card shadow-2xl shadow-navy-950/20 dark:border-border sm:my-[6vh] sm:max-h-[88vh]', className)}>
        <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-5 sm:px-6">
          <h2 className="text-lg font-semibold">{title}</h2>
          {dismissable && (
            <button onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Tutup">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="min-h-0 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 px-5 pb-5 pt-3 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
