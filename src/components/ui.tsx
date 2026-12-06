'use client';
import Image from 'next/image';
import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

/* --------------------------------- Couleurs --------------------------------- */

export const TEAM_COLORS = ['var(--color-eq-0)', 'var(--color-eq-1)', 'var(--color-eq-2)', 'var(--color-eq-3)', 'var(--color-eq-4)', 'var(--color-eq-5)', 'var(--color-eq-6)', 'var(--color-eq-7)'];
export const teamColor = (team: number | null | undefined) => (team === null || team === undefined ? 'var(--color-plateau-3)' : TEAM_COLORS[team % TEAM_COLORS.length]);
export const ANSWER_COLORS = ['var(--color-rep-0)', 'var(--color-rep-1)', 'var(--color-rep-2)', 'var(--color-rep-3)'];
export const SHAPE_NAMES = ['triangle', 'losange', 'rond', 'carré'];

/* --------------------------------- Boutons --------------------------------- */

/** Bord inférieur d'une pièce en relief : sa propre couleur, assombrie. */
export function edge(color: string): CSSProperties {
  return { ['--edge' as string]: `color-mix(in srgb, ${color} 55%, black)` };
}

type Variant = 'primary' | 'gold' | 'ghost' | 'danger';
const VARIANT_BG: Record<Variant, string> = {
  primary: 'var(--color-vert)',
  gold: 'var(--color-lanterne)',
  ghost: 'var(--color-plateau-2)',
  danger: 'var(--color-corail)',
};

export function Button({ variant = 'primary', size = 'md', className, style, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <button
      {...props}
      style={{ background: VARIANT_BG[variant], ...edge(VARIANT_BG[variant]), ...style }}
      className={cx(
        'piece inline-flex select-none items-center justify-center gap-2 rounded-2xl font-display font-bold disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-lanterne-2',
        variant === 'ghost' ? 'text-ivoire ring-1 ring-white/15' : 'text-encre',
        size === 'sm' && 'px-3.5 py-1.5 text-sm',
        size === 'md' && 'px-5 py-2.5 text-base',
        size === 'lg' && 'px-7 py-3.5 text-xl',
        size === 'xl' && 'px-9 py-5 text-3xl',
        className,
      )}
    />
  );
}

export function Plaque({ className, children, style }: { className?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={cx('plaque rounded-[28px] p-6 ring-1 ring-white/10', className)} style={style}>
      {children}
    </div>
  );
}

export function Logo({ size = 44, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span className="overflow-hidden rounded-2xl bg-white shadow-lg ring-2 ring-lanterne/60" style={{ width: size, height: size }}>
        <Image src="/brand/croissant.png" alt="CIMG" width={size} height={size} priority />
      </span>
      {withText && (
        <span className="leading-none">
          <span className="block font-display text-xl font-extrabold">Quiz CIMG</span>
          <span className="mt-1 block text-xs text-lanterne-2/80">Mosquée Bleue, Villefranche</span>
        </span>
      )}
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

/* --------------------------------- Équipes --------------------------------- */

export function TeamDot({ team, className = 'h-3 w-3' }: { team: number | null; className?: string }) {
  return <span className={cx('inline-block shrink-0 rounded-full ring-2 ring-black/20', className)} style={{ background: teamColor(team) }} aria-hidden />;
}

export function TeamBadge({ team, name, size = 'md' }: { team: number; name: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      className={cx('inline-flex items-center gap-2 rounded-full font-display font-bold text-encre', size === 'sm' && 'px-2.5 py-0.5 text-sm', size === 'md' && 'px-4 py-1.5 text-lg', size === 'lg' && 'px-6 py-2.5 text-2xl')}
      style={{ background: teamColor(team) }}
    >
      {name}
    </span>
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
  const r = 42;
  const c = 2 * Math.PI * r;
  const urgent = seconds <= 5;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`${seconds} secondes restantes`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r="48" fill="var(--color-nuit-2)" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="white" strokeOpacity="0.1" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={urgent ? 'var(--color-corail)' : 'var(--color-lanterne)'} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
      </svg>
      <span className={cx('absolute inset-0 grid place-items-center font-display font-extrabold tabular-nums', urgent && 'text-corail')} style={{ fontSize: size * 0.38 }}>
        {seconds}
      </span>
    </div>
  );
}

export function PausedOverlay({ large = false }: { large?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-nuit-2/95 p-6 text-center backdrop-blur" role="status">
      <div className="animate-pop">
        <div className={cx('mx-auto mb-4', large ? 'text-9xl' : 'text-7xl')} aria-hidden>
          🌙
        </div>
        <p className={cx('font-display font-extrabold', large ? 'text-7xl' : 'text-4xl')}>Pause</p>
        <p className={cx('mt-3 text-lanterne-2', large ? 'text-3xl' : 'text-lg')}>La partie reprend dans un instant.</p>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center" role="status">
      <div>
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-white/15 border-t-lanterne" />
        <p className="text-ivoire/80">{label}</p>
      </div>
    </div>
  );
}

export function DemoBanner() {
  return (
    <div className="bg-lanterne px-4 py-2 text-center text-sm font-bold text-encre">
      Mode démo : l’écran de la salle et les joueurs doivent être des onglets du même navigateur. Reliez Supabase pour jouer avec les téléphones.
    </div>
  );
}

export function Pin({ pin, className }: { pin: string; className?: string }) {
  return (
    <span className={cx('font-display font-extrabold tabular-nums tracking-[0.06em]', className)}>
      {pin.slice(0, 3)}
      <span className="inline-block w-[0.35em]" aria-hidden />
      {pin.slice(3)}
    </span>
  );
}

export function ordinal(rank: number) {
  return rank === 1 ? '1er' : `${rank}e`;
}
