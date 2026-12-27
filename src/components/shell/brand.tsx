import { Anchor } from 'lucide-react';

/** Lambang + nama aplikasi dua warna. */
export function Brand({ caption }: { caption?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-peach-400 text-navy-800">
        <Anchor className="size-5" strokeWidth={2.4} />
      </span>
      <div className="min-w-0">
        <div className="text-xl font-extrabold leading-none tracking-tight text-foreground">
          SI<span className="text-primary">RANGGA</span>
        </div>
        {caption && (
          <div className="mt-1 truncate text-[11px] leading-none text-muted-foreground" title={caption}>
            {caption}
          </div>
        )}
      </div>
    </div>
  );
}
