'use client';
import * as React from 'react';
import { ThemeProvider as NextThemes } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
      {children}
    </NextThemes>
  );
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="size-10" />;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="border border-foreground/70 bg-card"
      aria-label="Ganti tema"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
    >
      {theme === 'dark' ? (
        <Sun className="fill-peach-400 text-peach-400" />
      ) : (
        <Moon className="fill-peach-400 text-peach-600" />
      )}
    </Button>
  );
}
