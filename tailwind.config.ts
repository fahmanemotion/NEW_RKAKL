import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        heading: 'hsl(var(--heading))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        // Tiga warna merek. brand = teal (utama), peach = oranye (aksen &
        // peringatan), navy = biru tua (judul & pembeda ketiga).
        brand: {
          50: '#F0F7F8', 100: '#D7E6E8', 200: '#B5D3D8', 300: '#86B7C0', 400: '#5598A4',
          500: '#38808D', 600: '#2F7481', 700: '#275F6A', 800: '#214D56', 900: '#1B3E46', 950: '#0F262B',
        },
        peach: {
          50: '#FEF6EE', 100: '#FCE8D6', 200: '#F9D3B0', 300: '#F5BD8D', 400: '#F2B077',
          500: '#E8934A', 600: '#B9611C', 700: '#96500F', 800: '#7A4212', 900: '#5F3511', 950: '#371C08',
        },
        navy: {
          50: '#EEF2FA', 100: '#DBE3F2', 200: '#B9C7E3', 300: '#8DA2CD', 400: '#5D78B0',
          500: '#3B5791', 600: '#274178', 700: '#1A3063', 800: '#0F2452', 900: '#0B1B3E', 950: '#071229',
        },
      },
      borderRadius: {
        sm: 'calc(var(--radius) - 6px)',
        md: 'calc(var(--radius) - 2px)',
        lg: 'var(--radius)',
        xl: 'calc(var(--radius) + 2px)',
        '2xl': 'calc(var(--radius) + 10px)',
        '3xl': 'calc(var(--radius) + 14px)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': {
          from: { opacity: '0', transform: 'translateY(8px) scale(.98)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.5s infinite',
        'fade-in': 'fade-in .15s ease-out',
        'pop-in': 'pop-in .2s cubic-bezier(.16,1,.3,1)',
      },
    },
  },
  plugins: [],
};
export default config;
