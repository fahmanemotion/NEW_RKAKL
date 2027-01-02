'use client';
import * as React from 'react';
import { createPortal } from 'react-dom';

interface Tampil { label: string; top: number; left: number }

/**
 * Balon keterangan di kanan sidebar untuk elemen ber-atribut `data-tip` saat
 * kursor di atasnya atau difokus lewat keyboard (bentuk sama dengan Belanjaku).
 * Dirender ke <body>: sidebar bisa digulir, jadi balon di dalamnya akan terpotong.
 */
export function KeteranganMenu({ wadah }: { wadah: React.RefObject<HTMLElement | null> }) {
  const [tip, setTip] = React.useState<Tampil | null>(null);

  React.useEffect(() => {
    const el = wadah.current;
    if (!el) return;

    const tutup = () => setTip(null);
    const buka = (target: EventTarget | null) => {
      const item = (target as Element | null)?.closest<HTMLElement>('[data-tip]');
      if (!item?.dataset.tip) return tutup();
      const r = item.getBoundingClientRect();
      setTip({
        label: item.dataset.tip,
        top: r.top + r.height / 2,
        left: el.getBoundingClientRect().right,
      });
    };
    // Layar sentuh tidak punya hover; balonnya akan tertinggal setelah disentuh.
    const onOver = (e: PointerEvent) => { if (e.pointerType !== 'touch') buka(e.target); };
    const onFocus = (e: FocusEvent) => { if ((e.target as Element).matches(':focus-visible')) buka(e.target); };

    el.addEventListener('pointerover', onOver);
    el.addEventListener('pointerleave', tutup);
    el.addEventListener('focusin', onFocus);
    el.addEventListener('focusout', tutup);
    el.addEventListener('scroll', tutup);
    // Lebar sidebar berubah (dilipat/dilebarkan) atau jendela diubah → posisi lama salah.
    const ukuran = new ResizeObserver(tutup);
    ukuran.observe(el);
    return () => {
      el.removeEventListener('pointerover', onOver);
      el.removeEventListener('pointerleave', tutup);
      el.removeEventListener('focusin', onFocus);
      el.removeEventListener('focusout', tutup);
      el.removeEventListener('scroll', tutup);
      ukuran.disconnect();
    };
  }, [wadah]);

  if (!tip) return null;
  return createPortal(
    // aria-hidden: nama menu sudah dibacakan dari tautan/tombolnya sendiri.
    <div key={tip.label} className="keterangan-menu" style={{ top: tip.top, left: tip.left }} aria-hidden>
      {tip.label}
    </div>,
    document.body,
  );
}
