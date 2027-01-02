'use client';
import * as React from 'react';
import { useForm } from 'react-hook-form';
import {
  Loader2, Mail, Lock, Eye, EyeOff, ArrowRight,
  ShieldCheck, BarChart3, FileSpreadsheet, Waves, Sailboat, Compass, Anchor,
} from 'lucide-react';
import { createClient } from '@/lib/supabase';
import { registerActiveSession } from '@/lib/session';
import { jalankanLaut } from '@/lib/laut-login';
import { Button, Input } from '@/components/ui';
import { ThemeToggle } from '@/components/theme';
import { Brand } from '@/components/shell/brand';

type FormValues = { email: string; password: string };

const FEATURES = [
  { icon: BarChart3, t: 'Penyusunan RKA-KL hierarkis', d: 'Struktur Program → KRO → Detail ala SAKTI.' },
  { icon: FileSpreadsheet, t: 'RAB & Kertas Kerja', d: 'Hasilkan dokumen siap unduh secara otomatis.' },
  { icon: ShieldCheck, t: 'Kolaborasi berbasis peran', d: 'Kerja bersama yang aman antar operator & reviewer.' },
];

// Gelombang berulang mulus pada x=1440 (digambar dua periode).
const WAVE_PATH =
  'M0,40 C240,10 480,10 720,40 C960,70 1200,70 1440,40 C1680,10 1920,10 2160,40 C2400,70 2640,70 2880,40 L2880,150 L0,150 Z';
// Garis buih (kurva atas saja, tanpa isi).
const WAVE_LINE =
  'M0,40 C240,10 480,10 720,40 C960,70 1200,70 1440,40 C1680,10 1920,10 2160,40 C2400,70 2640,70 2880,40';

// Animasi laut (murni CSS/SVG). Hormati prefers-reduced-motion.
const STYLES = `
@keyframes sirWave { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@keyframes sirBob { 0%,100% { transform: translateY(0) rotate(-2.5deg); } 50% { transform: translateY(-10px) rotate(2.5deg); } }
@keyframes sirDrift { 0% { transform: translateX(-10px); } 100% { transform: translateX(70px); } }
@keyframes sirCloud { from { transform: translateX(-18rem); } to { transform: translateX(115vw); } }
@keyframes sirTwinkle { 0%,100% { opacity: .12; transform: scale(.8); } 50% { opacity: .95; transform: scale(1); } }
@keyframes sirSpin { to { transform: rotate(360deg); } }
@keyframes sirRise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes sirFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes sirGull { 0% { transform: translate(-6rem,8px); } 45% { transform: translate(22vw,-9px); } 100% { transform: translate(56vw,3px); } }
@keyframes sirFlap { 0%,100% { transform: scaleY(1); } 50% { transform: scaleY(.5); } }
@keyframes sirBeam { to { transform: rotate(360deg); } }
@keyframes sirGlow { 0%,100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes sirMoon { 0%,100% { opacity: .8; } 50% { opacity: 1; } }
.sir-ocean { position:absolute; left:0; right:0; bottom:0; height:44%; overflow:hidden; }
.sir-wave { position:absolute; bottom:0; left:0; width:200%; height:100%; will-change:transform; }
.sir-wave path { fill:currentColor; }
.sir-w1 { color:rgba(181,211,216,.16); animation:sirWave 19s linear infinite; }
.sir-w2 { color:rgba(134,183,192,.24); height:86%; animation:sirWave 13s linear infinite; }
.sir-w3 { color:rgba(39,95,106,.50); height:70%; animation:sirWave 8.5s linear infinite; }
.sir-foam { position:absolute; bottom:0; left:0; width:200%; height:70%; animation:sirWave 8.5s linear infinite; }
.sir-foam path { fill:none; stroke:rgba(242,176,119,.55); stroke-width:2; }
.sir-ship-drift { position:absolute; left:15%; bottom:31%; animation:sirDrift 9s ease-in-out infinite alternate; }
.sir-ship-bob { animation:sirBob 4.6s ease-in-out infinite; }
.sir-ship { width:3.5rem; height:3.5rem; color:#fff; filter:drop-shadow(0 6px 8px rgba(0,0,0,.35)); }
.sir-cloud { position:absolute; border-radius:9999px; background:rgba(255,255,255,.14); filter:blur(10px); animation:sirCloud linear infinite; }
.sir-star { position:absolute; width:3px; height:3px; border-radius:9999px; background:#fff; animation:sirTwinkle ease-in-out infinite; }
.sir-compass { position:absolute; color:rgba(255,255,255,.09); animation:sirSpin 70s linear infinite; }
.sir-gull { position:absolute; left:0; animation:sirGull linear infinite; }
.sir-gull svg { display:block; animation:sirFlap .55s ease-in-out infinite; transform-origin:center; }
.sir-house { position:absolute; right:8%; bottom:34%; filter:drop-shadow(0 8px 12px rgba(0,0,0,.35)); }
.sir-house svg { overflow:visible; }
.sir-beam { transform-origin:32px 34px; animation:sirBeam 11s linear infinite; }
.sir-lamp { animation:sirGlow 2.2s ease-in-out infinite; transform-origin:center; }
.sir-moon { position:absolute; border-radius:9999px; background:radial-gradient(circle at 38% 38%, #f8fbff, #cfe6ff 55%, rgba(207,230,255,0) 72%); box-shadow:0 0 60px 20px rgba(186,224,255,.28); animation:sirMoon 6s ease-in-out infinite; }
.sir-horizon { position:absolute; left:0; right:0; bottom:40%; height:130px; background:radial-gradient(60% 100% at 62% 100%, rgba(242,176,119,.30), transparent 72%); filter:blur(10px); }
.sir-rise { animation:sirRise .7s cubic-bezier(.16,1,.3,1) both; }
.sir-fade { animation:sirFade 1s ease both; }
.sir-formwave { position:absolute; left:0; right:0; bottom:0; height:92px; overflow:hidden; pointer-events:none; }
.sir-formwave svg { position:absolute; bottom:0; left:0; width:200%; height:100%; }
.sir-formwave svg path { fill:currentColor; }
.sir-fwback { color:rgba(134,183,192,.22); animation:sirWave 17s linear infinite; }
.sir-fwfront { color:rgba(56,128,141,.22); height:80%; animation:sirWave 11s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .sir-scene *, .sir-formwave svg, .sir-rise { animation-duration:.001ms !important; animation-iteration-count:1 !important; }
}
`;

const STARS = [
  { top: '9%', left: '14%', d: '0s', dur: '3.2s' },
  { top: '17%', left: '30%', d: '.8s', dur: '2.6s' },
  { top: '7%', left: '50%', d: '1.4s', dur: '3.6s' },
  { top: '21%', left: '66%', d: '.4s', dur: '2.9s' },
  { top: '13%', left: '82%', d: '1.1s', dur: '3.3s' },
  { top: '29%', left: '20%', d: '1.9s', dur: '2.4s' },
  { top: '27%', left: '44%', d: '.2s', dur: '3.8s' },
  { top: '33%', left: '74%', d: '1.6s', dur: '2.7s' },
];

// Camar (siluet "m") — dua sayap yang mengepak.
function Gull({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.45} viewBox="0 0 24 11" fill="none"
      stroke="#f4fbff" strokeWidth="1.6" strokeLinecap="round">
      <path d="M1,7 Q6,1 12,7 Q18,1 23,7" opacity="0.9" />
    </svg>
  );
}

// Mercusuar bergaris merah-putih dengan sorot cahaya berputar & lampu berkedip.
function Lighthouse() {
  return (
    <svg width="66" height="150" viewBox="0 0 64 150">
      <defs>
        <clipPath id="sirTower"><path d="M22,138 L26,44 L38,44 L42,138 Z" /></clipPath>
        <linearGradient id="sirBeamGrad">
          <stop offset="0" stopColor="#fef3c7" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fef3c7" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* sorot cahaya (di belakang menara) */}
      <g className="sir-beam">
        <polygon points="32,34 126,8 126,60" fill="url(#sirBeamGrad)" />
      </g>
      {/* karang */}
      <ellipse cx="32" cy="146" rx="27" ry="7" fill="rgba(2,26,44,.75)" />
      {/* menara + garis merah (di-clip mengikuti bentuk menara) */}
      <g clipPath="url(#sirTower)">
        <rect x="0" y="40" width="64" height="110" fill="#f4f7fb" />
        <rect x="0" y="54" width="64" height="13" fill="#f2b077" />
        <rect x="0" y="82" width="64" height="13" fill="#f2b077" />
        <rect x="0" y="110" width="64" height="13" fill="#f2b077" />
      </g>
      {/* galeri, rumah lampu, atap */}
      <rect x="20" y="39" width="24" height="5" rx="1.5" fill="#0f2452" />
      <rect x="25" y="26" width="14" height="15" fill="#0b1b3e" />
      <rect className="sir-lamp" x="27" y="28" width="10" height="11" fill="#fde68a" />
      <circle className="sir-lamp" cx="32" cy="33" r="9" fill="#fde68a" opacity="0.55" />
      <path d="M22,26 L42,26 L32,13 Z" fill="#f2b077" />
      <circle cx="32" cy="12" r="2" fill="#0f2452" />
    </svg>
  );
}

/** Pesan galat login dalam bahasa Indonesia. */
function pesanLogin(e: { code?: string; status?: number; message: string }): string {
  if (e.code === 'invalid_credentials') return 'Email atau kata sandi salah.';
  if (e.code === 'over_request_rate_limit' || e.status === 429) return 'Terlalu banyak percobaan masuk. Tunggu beberapa menit, lalu coba lagi.';
  if (e.code === 'user_banned') return 'Akun ini dinonaktifkan. Hubungi Administrator.';
  if (!e.status || e.status >= 500) return 'Server tidak dapat dihubungi. Periksa koneksi internet, lalu coba lagi.';
  return e.message;
}

export default function LoginPage() {
  const [err, setErr] = React.useState<string | null>(null);
  const [timedOut, setTimedOut] = React.useState(false);
  const [superseded, setSuperseded] = React.useState(false);
  const [showPw, setShowPw] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const lautRef = React.useRef<HTMLCanvasElement>(null);
  const formRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => jalankanLaut(lautRef.current!, panelRef.current!, formRef.current!), []);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('timeout') === '1') setTimedOut(true);
    if (params.get('reason') === 'superseded') {
      setSuperseded(true);
      // Bersihkan sesi basi perangkat ini agar login berikutnya bersih.
      // WAJIB 'local': bawaannya mengeluarkan akun ini dari SEMUA perangkat,
      // termasuk perangkat baru yang justru sedang dipakai.
      createClient().auth.signOut({ scope: 'local' }).catch(() => { /* abaikan */ });
    }
  }, []);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>();

  async function onSubmit(values: FormValues) {
    setErr(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword(values);
    if (error) { setErr(pesanLogin(error)); return; }
    // Daftarkan sesi ini sebagai SATU-SATUNYA sesi aktif (menendang sesi device
    // lama). Kegagalan pendaftaran tidak boleh memblokir login.
    try {
      await registerActiveSession(supabase, {
        userId: data.user!.id,
        accessToken: data.session?.access_token ?? null,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      });
    } catch { /* abaikan */ }
    try { localStorage.setItem('sippt:last_active', String(Date.now())); } catch { /* abaikan */ }
    // Navigasi KERAS (full reload), bukan router.replace + router.refresh.
    // Ini menjamin permintaan /dashboard berikutnya membawa cookie sesi yang
    // SUDAH tertulis, sehingga requireUser() di server tidak salah mengira belum
    // login dan tidak melakukan redirect('/login') tepat setelah masuk (akar
    // logout "saat pindah modul cepat setelah login").
    window.location.assign('/dashboard');
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      {/* ── Panel hero (desktop) — scene laut beranimasi ─────────────────── */}
      <div
        className="sir-scene relative hidden flex-col justify-between overflow-hidden rounded-3xl p-12 text-white lg:my-4 lg:ml-4 lg:flex"
        style={{
          backgroundImage:
            'linear-gradient(165deg, #0b1b3e 0%, #0f2452 26%, #1a4a69 58%, #37808c 100%)',
        }}
      >
        {/* dekorasi & scene (di belakang konten) */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-24 -top-24 size-96 rounded-full bg-peach-400/15 blur-3xl" />
          <div className="absolute -bottom-40 -left-20 size-[26rem] rounded-full bg-brand-300/10 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.05]"
            style={{
              backgroundImage:
                'linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)',
              backgroundSize: '46px 46px',
            }}
          />
          {/* bulan + kompas berputar */}
          <div className="sir-moon" style={{ top: '8%', right: '18%', width: '68px', height: '68px' }} />
          <div className="absolute right-[-7rem] top-[30%] size-[30rem] rounded-full border border-white/10" />
          <div className="absolute right-[-4rem] top-[36%] size-[22rem] rounded-full border border-white/[0.06]" />
          <Compass className="sir-compass right-[-1rem] top-[38%] size-72" strokeWidth={0.6} />

          {/* bintang berkelip */}
          {STARS.map((s, i) => (
            <span key={i} className="sir-star"
              style={{ top: s.top, left: s.left, animationDelay: s.d, animationDuration: s.dur }} />
          ))}

          {/* camar terbang */}
          <div className="sir-gull" style={{ top: '15%', animationDuration: '17s', animationDelay: '0s' }}><Gull size={24} /></div>
          <div className="sir-gull" style={{ top: '22%', animationDuration: '23s', animationDelay: '-9s' }}><Gull size={17} /></div>
          <div className="sir-gull" style={{ top: '11%', animationDuration: '20s', animationDelay: '-15s' }}><Gull size={20} /></div>

          {/* awan hanyut */}
          <div className="sir-cloud" style={{ top: '13%', height: '30px', width: '150px', animationDuration: '48s', animationDelay: '-6s' }} />
          <div className="sir-cloud" style={{ top: '25%', height: '22px', width: '110px', animationDuration: '64s', animationDelay: '-30s' }} />

          {/* kilau ufuk */}
          <div className="sir-horizon" />

          {/* laut: gelombang berlapis + buih + kapal */}
          <div className="sir-ocean">
            <svg className="sir-wave sir-w1" viewBox="0 0 2880 150" preserveAspectRatio="none"><path d={WAVE_PATH} /></svg>
            <svg className="sir-wave sir-w2" viewBox="0 0 2880 150" preserveAspectRatio="none"><path d={WAVE_PATH} /></svg>
            <div className="sir-ship-drift">
              <div className="sir-ship-bob"><Sailboat className="sir-ship" strokeWidth={1.6} /></div>
            </div>
            <svg className="sir-wave sir-w3" viewBox="0 0 2880 150" preserveAspectRatio="none"><path d={WAVE_PATH} /></svg>
            <svg className="sir-foam" viewBox="0 0 2880 150" preserveAspectRatio="none"><path d={WAVE_LINE} /></svg>
          </div>

          {/* mercusuar (di depan laut, di karang) */}
          <div className="sir-house"><Lighthouse /></div>
        </div>

        {/* logo */}
        <div className="sir-fade relative z-10 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-full bg-peach-400 text-navy-800">
            <Anchor className="size-6" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-wide">SIRANGGA</div>
            <div className="text-[11px] text-white/70">Politeknik Ilmu Pelayaran Makassar</div>
          </div>
        </div>

        {/* judul + sorot fitur (kartu kaca) */}
        <div className="relative z-10 max-w-md">
          <span className="sir-fade inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-white/80 ring-1 ring-white/15">
            <Waves className="size-3.5" /> Perencanaan &amp; Penganggaran
          </span>
          <h2 className="mt-5 text-[2.1rem] font-bold text-white leading-[1.15] [text-shadow:0_2px_14px_rgba(0,0,0,.3)]">
            Nahkodai seluruh siklus anggaran satker
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/80 [text-shadow:0_1px_8px_rgba(0,0,0,.25)]">
            Susun usulan anggaran hierarkis ala SAKTI, pantau realisasi, dan hasilkan RAB &amp; Kertas Kerja dalam satu alur kerja yang rapi.
          </p>
          <ul className="mt-8 space-y-3">
            {FEATURES.map(({ icon: Icon, t, d }, i) => (
              <li
                key={t}
                className="sir-rise flex items-start gap-3 rounded-xl bg-white/[0.08] p-3 ring-1 ring-white/10 backdrop-blur-sm transition-colors hover:bg-white/[0.13]"
                style={{ animationDelay: `${0.15 + i * 0.12}s` }}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15">
                  <Icon className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white">{t}</div>
                  <div className="text-[12px] leading-snug text-white/65">{d}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* footer */}
        <div className="relative z-10 flex items-center gap-2 text-xs text-white/60 [text-shadow:0_1px_6px_rgba(0,0,0,.45)]">
          <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
          Sistem Informasi Rencana Anggaran
        </div>
      </div>

      {/* ── Panel form ─────────────────────────────────────────────────── */}
      <div ref={panelRef} className="relative flex items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
        {/* laut interaktif: ombak mengikuti kursor, perahu layar memutari form */}
        <canvas ref={lautRef} className="sir-fade pointer-events-none absolute inset-0 size-full lg:[mask-image:linear-gradient(to_right,transparent,black_2rem)]" aria-hidden />
        <div className="absolute right-5 top-5 z-10 lg:right-9 lg:top-9">
          <ThemeToggle />
        </div>

        <div ref={formRef} className="sir-rise relative z-10 w-full max-w-md">
          <div className="rounded-3xl border border-transparent bg-card p-7 card-elevated dark:border-border sm:p-9">
            {/* merek (mobile) */}
            <div className="mb-7 lg:hidden">
              <Brand caption="Politeknik Ilmu Pelayaran Makassar" />
            </div>

            <h1 className="text-2xl font-bold tracking-tight">Selamat datang kembali</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Masuk ke akun Anda untuk melanjutkan.
            </p>

            {timedOut && (
              <p className="mt-5 rounded-lg border border-peach-400/60 bg-peach-50 px-4 py-3 text-xs text-peach-800 dark:bg-peach-950/40 dark:text-peach-200">
                Sesi berakhir karena tidak ada aktivitas selama 10 menit. Silakan masuk kembali untuk keamanan.
              </p>
            )}

            {superseded && (
              <p className="mt-5 rounded-lg border border-brand-400/60 bg-brand-50 px-4 py-3 text-xs text-brand-800 dark:bg-brand-950/50 dark:text-brand-200">
                Sesi Anda diakhiri karena akun ini masuk di perangkat atau peramban lain. Satu akun hanya dapat aktif pada satu sesi. Silakan masuk kembali untuk melanjutkan di perangkat ini.
              </p>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="email" autoComplete="email" placeholder="operator@satker.go.id" className="h-12 pl-11" {...register('email', { required: 'Email wajib diisi', pattern: { value: /^\S+@\S+\.\S+$/, message: 'Email tidak valid' } })} />
                </div>
                {errors.email && <p className="mt-1 text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Kata Sandi</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="h-12 pl-11 pr-12"
                    {...register('password', { required: 'Password wajib diisi' })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
                    aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    tabIndex={-1}
                  >
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {errors.password && <p className="mt-1 text-xs text-destructive">{errors.password.message}</p>}
              </div>

              {err && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-xs text-destructive">{err}</p>
              )}

              <Button type="submit" className="group h-12 w-full text-[15px]" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
                Masuk
                {!isSubmitting && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />}
              </Button>
            </form>

            <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5 text-emerald-500" /> Koneksi aman &amp; terenkripsi
            </p>
          </div>

          {/* latar sewarna halaman: memutus garis ombak di belakang tulisan */}
          <p className="mx-auto mt-5 w-fit rounded-full bg-background px-3 py-1 text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} Politeknik Ilmu Pelayaran Makassar
          </p>
        </div>

        {/* gelombang dua-warna di dasar panel form (hanya di mobile; layar besar sudah punya pemandangan laut) */}
        <div className="sir-formwave lg:hidden">
          <svg className="sir-fwback" viewBox="0 0 2880 150" preserveAspectRatio="none"><path d={WAVE_PATH} /></svg>
          <svg className="sir-fwfront" viewBox="0 0 2880 150" preserveAspectRatio="none"><path d={WAVE_PATH} /></svg>
        </div>
      </div>
    </div>
  );
}
