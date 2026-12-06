import type { ReactNode } from 'react';
import type { AvatarId } from '@/features/game/nickname';

/** Avatars illustrés : objets et motifs du quotidien et du patrimoine, sans personnage ni animal. */
export const AVATAR_ART: Record<AvatarId, { label: string; art: ReactNode }> = {
  lanterne: {
    label: 'Lanterne',
    art: (
      <>
        <path d="M24 3.5a3 3 0 0 1 3 3V9h-6V6.5a3 3 0 0 1 3-3z" />
        <path d="M14.5 15 24 9.5l9.5 5.5z" />
        <path fillRule="evenodd" d="M14 16.5h20l-2.2 19H16.2zM20.5 19.5a1.6 1.6 0 0 0-1.6 1.6v10.4h3.2V21.1a1.6 1.6 0 0 0-1.6-1.6zm7 0a1.6 1.6 0 0 0-1.6 1.6v10.4h3.2V21.1a1.6 1.6 0 0 0-1.6-1.6z" />
        <path d="M15 37h18v3H15zM19.5 41h9l-1.2 3h-6.6z" />
      </>
    ),
  },
  croissant: {
    label: 'Croissant de lune',
    art: <path d="M23.77 8.1A16 16 0 1 0 36.6 30.55 13 13 0 1 1 23.77 8.1z" />,
  },
  coupole: {
    label: 'Coupole',
    art: (
      <>
        <path d="M23 4h2v6h-2z" />
        <circle cx="24" cy="4.5" r="2" />
        <path d="M10 26a14 14 0 0 1 28 0z" />
        <path fillRule="evenodd" d="M8 27.5h32V44H8zM24 32a3.5 3.5 0 0 0-3.5 3.5V44h7v-8.5A3.5 3.5 0 0 0 24 32zM13.5 32a2 2 0 0 0-2 2v4h4v-4a2 2 0 0 0-2-2zm21 0a2 2 0 0 0-2 2v4h4v-4a2 2 0 0 0-2-2z" />
      </>
    ),
  },
  minaret: {
    label: 'Minaret',
    art: (
      <>
        <path d="M24 2.5 27.5 11h-7z" />
        <path d="M18 11.5h12V15H18z" />
        <path fillRule="evenodd" d="M20 15h8v11h-8zm4 2.5a1.5 1.5 0 0 0-1.5 1.5v4h3v-4a1.5 1.5 0 0 0-1.5-1.5z" />
        <path d="M16.5 26h15v3.5h-15z" />
        <path fillRule="evenodd" d="M19 29.5h10V41H19zm5 2.5a1.6 1.6 0 0 0-1.6 1.6V38h3.2v-4.4A1.6 1.6 0 0 0 24 32z" />
        <path d="M15 41h18v3.5H15z" />
      </>
    ),
  },
  palmier: {
    label: 'Palmier',
    art: (
      <>
        <path d="M22.6 16.5c-1.6 9.5-1.2 18.6 1.2 27.5h3.4c-2.1-8.7-2.4-17.7-1-27.2z" />
        <path d="M24 16C19 10 11.5 8.5 4.5 12c6.5-.6 12.5 1 19.5 4z" />
        <path d="M24.5 16c5-6 12.5-7.5 19.5-4-6.5-.6-12.5 1-19.5 4z" />
        <path d="M24 16.5c-5.5-1-12 1.5-15.5 8 5.2-3.6 10.4-5.6 15.5-8z" />
        <path d="M24.5 16.5c5.5-1 12 1.5 15.5 8-5.2-3.6-10.4-5.6-15.5-8z" />
        <path d="M24.2 16c-.8-5.5 1.6-10.6 6.3-13-2.6 4-4.4 8.3-6.3 13z" />
        <circle cx="22" cy="19" r="1.8" />
        <circle cx="26.3" cy="19.4" r="1.8" />
      </>
    ),
  },
  tulipe: {
    label: 'Tulipe',
    art: (
      <>
        <path d="M14 9.5 19 14l5-8 5 8 5-4.5V20a10 10 0 0 1-20 0z" />
        <path d="M23 29.5h2V45h-2z" />
        <path d="M25 41c2.2-6.6 7.4-9.8 13-10-1.4 6.4-6.4 10-13 10z" />
        <path d="M23 37c-2-4.8-6-7.2-10.5-7.4 1 4.8 4.8 7.4 10.5 7.4z" />
      </>
    ),
  },
  grenade: {
    label: 'Grenade',
    art: (
      <>
        <path d="M18.5 13 17 6.5l4 2.8 3-4.3 3 4.3 4-2.8-1.5 6.5z" />
        <path d="M24 12c9 0 16 6.6 16 15.5S32.8 44 24 44 8 36.4 8 27.5 15 12 24 12zm-6 10.5c-2.6 1.4-4 3.8-4.2 6.8.9-2.4 2.5-4.2 4.8-5.4z" fillRule="evenodd" />
      </>
    ),
  },
  olivier: {
    label: 'Rameau d’olivier',
    art: (
      <>
        <path d="M8.5 41.5C17 33 26 21 38.5 6.5l1.6 1.2C28 22.5 19 34.5 10.2 43z" />
        <ellipse cx="17" cy="28.5" rx="2.4" ry="6.5" transform="rotate(-50 17 28.5)" />
        <ellipse cx="24.5" cy="25" rx="2.4" ry="6.5" transform="rotate(40 24.5 25)" />
        <ellipse cx="24" cy="16.5" rx="2.4" ry="6.5" transform="rotate(-45 24 16.5)" />
        <ellipse cx="32" cy="14.5" rx="2.4" ry="6.5" transform="rotate(42 32 14.5)" />
        <ellipse cx="13.5" cy="38" rx="2.4" ry="6" transform="rotate(42 13.5 38)" />
        <ellipse cx="31.5" cy="25" rx="3" ry="3.8" />
        <ellipse cx="19" cy="36.5" rx="3" ry="3.8" />
      </>
    ),
  },
  the: {
    label: 'Verre de thé',
    art: (
      <>
        <path d="M16.5 8h15c.2 6.2-4.3 9.6-4.3 15s4.5 8.8 4.3 15h-15c-.2-6.2 4.3-9.6 4.3-15s-4.5-8.8-4.3-15z" />
        <path d="M8 39.5h32c0 2.8-7.2 4.5-16 4.5S8 42.3 8 39.5z" />
        <path d="M21 3c1.6 1.3 1.6 2.7 0 4M27 3c1.6 1.3 1.6 2.7 0 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  },
  dallah: {
    label: 'Dallah',
    art: (
      <>
        <path d="M22.5 3h3l1 4h-5z" />
        <path d="M18 9.5c0-1.4 2.7-2.5 6-2.5s6 1.1 6 2.5-2.7 2.5-6 2.5-6-1.1-6-2.5z" />
        <path d="M19 12.5h10l-1.5 6c5 2.5 7.5 8 7.5 13.5 0 5.5-1.5 9.5-1.5 9.5H14.5S13 37.5 13 32c0-5.5 2.5-11 7.5-13.5z" />
        <path d="M14 23C9 21 6 15 3.5 11.5c3.5 1 7 5.5 11.5 8.5z" />
        <path d="M33.5 18.5c5-.5 8.5 3 8.5 8s-3 8.5-7 10l-.8-2.6c2.8-1.2 4.6-4 4.6-7.4s-2.4-5.8-5.4-5.4z" />
        <path d="M12 42h24v2.5H12z" />
      </>
    ),
  },
  boussole: {
    label: 'Boussole',
    art: (
      <>
        <path fillRule="evenodd" d="M24 4a20 20 0 1 1 0 40 20 20 0 0 1 0-40zm0 3.5a16.5 16.5 0 1 0 0 33 16.5 16.5 0 0 0 0-33z" />
        <path d="M24 9.5 28 24h-8z" />
        <path d="M20 24h8l-4 14.5z" opacity="0.55" />
        <circle cx="24" cy="24" r="2" />
      </>
    ),
  },
  montagne: {
    label: 'Montagne',
    art: (
      <>
        <path fillRule="evenodd" d="M3 41 18.5 13l8 14 5-7.5L45 41zm15.5-21.5-4.2 7.6 2.7-1.3 1.5 1.8 1.6-1.8 2.6 1.3z" />
        <path d="M36 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z" />
      </>
    ),
  },
};

export function AvatarArt({ id, className = 'h-full w-full' }: { id: string; className?: string }) {
  const entry = AVATAR_ART[id as AvatarId] ?? AVATAR_ART.lanterne;
  return (
    <svg viewBox="0 0 48 48" fill="currentColor" className={className} aria-hidden>
      {entry.art}
    </svg>
  );
}
