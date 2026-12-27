import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Gabungkan className Tailwind dengan rapi (dedupe + merge konflik). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Inisial untuk lingkaran nama: "Andi Pratama" → "AP". */
export function initials(nama: string | null) {
  const kata = (nama ?? '').trim().split(/\s+/).filter(Boolean);
  return ((kata[0]?.[0] ?? '') + (kata[1]?.[0] ?? '')).toUpperCase() || '?';
}
