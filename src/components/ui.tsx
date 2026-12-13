'use client';
import Image from 'next/image';
import { useEffect, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { isMuted, setMuted, subscribeMuted, unlockAudio } from '@/features/sound/sfx';
import { AVATAR_ART, AvatarArt } from './avatars';

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

/* --------------------------------- Couleurs --------------------------------- */

export const TEAM_COLORS = ['var(--color-eq-0)', 'var(--color-eq-1)', 'var(--color-eq-2)', 'var(--color-eq-3)', 'var(--color-eq-4)', 'var(--color-eq-5)', 'var(--color-eq-6)', 'var(--color-eq-7)'];
export const teamColor = (team: number | null | undefined) => (team === null || team === undefined ? 'var(--color-emeraude)' : TEAM_COLORS[team % TEAM_COLORS.length]);
export const ANSWER_COLORS = ['var(--color-rep-0)', 'var(--color-rep-1)', 'var(--color-rep-2)', 'var(--color-rep-3)'];
export const SHAPE_NAMES = ['triangle', 'losange', 'rond', 'carré'];

/* --------------------------------- Boutons --------------------------------- */

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet' | 'success';

export function Button({ variant = 'primary', size = 'md', className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2.5 rounded-xl font-semibold transition-[background-color,box-shadow,transform,filter] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-40',
        variant === 'primary' && 'or-brosse text-sombre shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_10px_24px_-12px_var(--color-or)] hover:brightness-110',
        variant === 'success' && 'bg-vert text-white shadow-[0_10px_24px_-12px_var(--color-vert)] hover:brightness-110',
        variant === 'secondary' && 'bg-surface text-encre ring-1 ring-ligne ring-inset hover:bg-surface-2',
        variant === 'danger' && 'bg-rouge text-white shadow-[0_10px_24px_-12px_var(--color-rouge)] hover:brightness-110',
        variant === 'quiet' && 'text-encre-2 hover:bg-white/5 hover:text-encre',
        size === 'sm' && 'h-9 px-3.5 text-sm',
        size === 'md' && 'h-11 px-5 text-base',
        size === 'lg' && 'h-14 px-7 text-lg',
        size === 'xl' && 'h-16 px-9 text-xl',
        className,
      )}
    />
  );
}

/** Touche clavier associée à une action de l'écran de la salle. */
export function Kbd({ children, onDark }: { children: ReactNode; onDark?: boolean }) {
  return <kbd className={cx('rounded-md px-1.5 py-0.5 font-sans text-xs font-semibold', onDark ? 'bg-black/20 text-current' : 'bg-white/10 text-encre-2')}>{children}</kbd>;
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-2xl bg-surface/90 p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.04),0_20px_40px_-28px_rgb(0_0_0/0.9)] ring-1 ring-ligne', className)}>{children}</div>;
}

export function Logo({ size = 40, sub = 'Mosquée Bleue, Villefranche-sur-Saône' }: { size?: number; sub?: string | null }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span className="overflow-hidden rounded-xl bg-white ring-1 ring-or/50" style={{ width: size, height: size }}>
        <Image src="/brand/croissant.png" alt="" width={size} height={size} priority />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-xl font-bold text-or-clair">Quiz CIMG</span>
        {sub && <span className="block text-xs text-encre-2">{sub}</span>}
      </span>
    </span>
  );
}

/** Formes des réponses : la couleur n'est jamais le seul repère (daltonisme). */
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

/** Vrai ou faux : vert avec une coche, rouge avec une croix. */
export const TRUE_FALSE_COLORS = ['var(--color-rep-0)', 'var(--color-rep-3)'];
export function TrueFalseMark({ index, className = 'h-8 w-8' }: { index: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {index === 0 ? <path d="m4.5 12.5 5 5 10-11" /> : <path d="M6 6l12 12M18 6 6 18" />}
    </svg>
  );
}

/* --------------------------------- Joueurs --------------------------------- */

export function Avatar({ avatar, team, size = 36, className }: { avatar: string; team: number | null; size?: number; className?: string }) {
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-full text-ivoire ring-1 ring-white/15', className)} style={{ width: size, height: size, padding: size * 0.17, background: teamColor(team) }} title={AVATAR_ART[avatar as keyof typeof AVATAR_ART]?.label} aria-hidden>
      <AvatarArt id={avatar} />
    </span>
  );
}

/* --------------------------------- Son --------------------------------- */

export function useMuted() {
  return useSyncExternalStore(subscribeMuted, isMuted, () => false);
}

export function SoundToggle({ className }: { className?: string }) {
  const muted = useMuted();
  return (
    <button
      type="button"
      onClick={() => {
        unlockAudio();
        setMuted(!muted);
      }}
      aria-pressed={!muted}
      title={muted ? 'Activer le son' : 'Couper le son'}
      className={cx('grid h-10 w-10 place-items-center rounded-xl text-encre-2 ring-1 ring-ligne ring-inset hover:bg-surface-2 hover:text-encre', className)}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none" />
        {muted ? <path d="m22 9-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
      </svg>
      <span className="sr-only">{muted ? 'Activer le son' : 'Couper le son'}</span>
    </button>
  );
}

/* --------------------------------- Divers --------------------------------- */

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
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`${seconds} secondes restantes`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="var(--color-emeraude-nuit)" stroke="var(--color-ligne)" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={urgent ? 'var(--color-rouge)' : 'var(--color-or)'} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <span className={cx('absolute inset-0 grid place-items-center font-display font-bold tabular-nums', urgent && 'text-rouge')} style={{ fontSize: size * 0.4 }}>
        {seconds}
      </span>
    </div>
  );
}

export function PausedOverlay({ large = false }: { large?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-nuit/95 p-6 text-center backdrop-blur-sm" role="status">
      <div className="animate-in">
        <p className={cx('font-arabic text-or', large ? 'text-6xl' : 'text-4xl')} lang="ar" dir="rtl">
          الصَّلَاة
        </p>
        <p className={cx('mt-4 font-display font-bold', large ? 'text-8xl' : 'text-5xl')}>Pause</p>
        <p className={cx('mt-3 text-encre-2', large ? 'text-3xl' : 'text-lg')}>La partie reprend dans un instant.</p>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center" role="status">
      <div>
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-[3px] border-ligne border-t-or" />
        <p className="text-encre-2">{label}</p>
      </div>
    </div>
  );
}

export function DemoBanner() {
  return (
    <div className="bg-or-voile px-4 py-2 text-center text-sm text-or-clair ring-1 ring-or/30">
      <b>Mode démo</b> : l’écran de la salle et les joueurs doivent être des onglets du même navigateur. Reliez Supabase pour jouer avec les téléphones.
    </div>
  );
}

export function Pin({ pin, className }: { pin: string; className?: string }) {
  return (
    <span className={cx('font-display font-bold tabular-nums tracking-[0.06em]', className)}>
      {pin.slice(0, 3)}
      <span className="inline-block w-[0.3em]" aria-hidden />
      {pin.slice(3)}
    </span>
  );
}

export function ordinal(rank: number, feminine = false) {
  return rank === 1 ? (feminine ? '1re' : '1er') : `${rank}e`;
}

export function formatSeconds(ms: number) {
  return `${(ms / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}
