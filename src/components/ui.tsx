'use client';
import Image from 'next/image';
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'gold' | 'ghost' | 'danger';

export function Button({ variant = 'primary', size = 'md', className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold',
        size === 'sm' && 'px-3 py-1.5 text-sm',
        size === 'md' && 'px-5 py-2.5 text-base',
        size === 'lg' && 'px-7 py-3.5 text-lg',
        size === 'xl' && 'px-8 py-5 text-2xl',
        variant === 'primary' && 'bg-brand text-white shadow-lg shadow-brand/20 hover:bg-brand-600',
        variant === 'gold' && 'bg-gold text-night shadow-lg shadow-gold/20 hover:bg-gold-300',
        variant === 'ghost' && 'bg-white/8 text-ivory ring-1 ring-white/15 hover:bg-white/14',
        variant === 'danger' && 'bg-ans-3 text-white hover:brightness-110',
        className,
      )}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-3xl bg-night-800/90 p-6 ring-1 ring-white/10 backdrop-blur', className)}>{children}</div>;
}

export function Logo({ size = 44, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span className="overflow-hidden rounded-xl bg-white" style={{ width: size, height: size }}>
        <Image src="/brand/croissant.png" alt="CIMG" width={size} height={size} priority />
      </span>
      {withText && (
        <span className="leading-tight">
          <span className="block text-lg font-bold tracking-tight">Quiz CIMG</span>
          <span className="block text-xs text-gold-300/80">Apprendre ensemble</span>
        </span>
      )}
    </span>
  );
}

/** Formes associées aux réponses : la couleur n'est jamais le seul repère (daltonisme). */
export function Shape({ index, className = 'h-7 w-7' }: { index: number; className?: string }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true } as const;
  switch (index % 4) {
    case 0:
      return <svg {...common}><path d="M12 3l10 18H2z" /></svg>;
    case 1:
      return <svg {...common}><path d="M12 2l10 10-10 10L2 12z" /></svg>;
    case 2:
      return <svg {...common}><circle cx="12" cy="12" r="10" /></svg>;
    default:
      return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="2" /></svg>;
  }
}

export const SHAPE_NAMES = ['triangle', 'losange', 'rond', 'carré'];

export function answerBg(index: number) {
  return ['bg-ans-0 text-white', 'bg-ans-1 text-night', 'bg-ans-2 text-white', 'bg-ans-3 text-white'][index % 4];
}

/** Rafraîchit l'affichage à intervalle régulier avec l'horloge fournie (celle du serveur). */
export function useNow(clock: () => number, intervalMs = 250) {
  const [now, setNow] = useState(() => clock());
  useEffect(() => {
    const id = setInterval(() => setNow(clock()), intervalMs);
    return () => clearInterval(id);
  }, [clock, intervalMs]);
  return now;
}

export function Countdown({ remaining, total, size = 120 }: { remaining: number; total: number; size?: number }) {
  const seconds = Math.ceil(remaining / 1000);
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const urgent = seconds <= 5;
  return (
    <div className="relative" style={{ width: size, height: size }} role="timer" aria-label={`${seconds} secondes restantes`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={urgent ? 'var(--color-ans-3)' : 'var(--color-gold)'} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <span className={cx('absolute inset-0 grid place-items-center font-bold tabular-nums', urgent && 'text-ans-3')} style={{ fontSize: size * 0.36 }}>
        {seconds}
      </span>
    </div>
  );
}

export function PausedOverlay({ large = false }: { large?: boolean }) {
  return (
    <div className="bg-pattern fixed inset-0 z-50 grid place-items-center p-6 text-center" role="status">
      <div className="animate-pop">
        <div className={cx('mx-auto mb-4', large ? 'text-8xl' : 'text-6xl')}>🌙</div>
        <p className={cx('font-bold', large ? 'text-6xl' : 'text-3xl')}>Pause</p>
        <p className={cx('mt-3 text-gold-300', large ? 'text-2xl' : 'text-lg')}>La partie reprend dans un instant.</p>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center" role="status">
      <div>
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-white/15 border-t-gold" />
        <p className="text-ivory/80">{label}</p>
      </div>
    </div>
  );
}

export function DemoBanner() {
  return (
    <div className="bg-gold px-4 py-2 text-center text-sm font-medium text-night">
      Mode démo : écran animateur et joueurs doivent être des onglets du même navigateur. Configurez Supabase pour jouer avec de vrais téléphones.
    </div>
  );
}
