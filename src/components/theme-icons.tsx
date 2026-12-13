import type { ReactNode } from 'react';
import { AVATAR_ART } from './avatars';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS: Record<string, ReactNode> = {
  ampoule: (
    <>
      <path d="M24 4a13 13 0 0 0-7.6 23.5c1.5 1.1 2.6 2.8 2.6 4.7V34h10v-1.8c0-1.9 1.1-3.6 2.6-4.7A13 13 0 0 0 24 4z" />
      <path d="M19 37h10v3H19zM20.5 42.5h7L26 45h-4z" />
    </>
  ),
  sablier: <path d="M11 4h26v4h-2.5c0 7-4 11.5-7.5 16 3.5 4.5 7.5 9 7.5 16H37v4H11v-4h2.5c0-7 4-11.5 7.5-16C17.5 19.5 13.5 15 13.5 8H11zm6.5 4c.3 4.2 2.6 7.5 6.5 11.5 3.9-4 6.2-7.3 6.5-11.5z" fillRule="evenodd" />,
  globe: (
    <g {...S}>
      <circle cx="24" cy="24" r="18.5" />
      <ellipse cx="24" cy="24" rx="8" ry="18.5" />
      <path d="M5.5 24h37M9 14h30M9 34h30" />
    </g>
  ),
  fiole: <path fillRule="evenodd" d="M18 4h12v3.5h-2V18l9.8 18.3A4.5 4.5 0 0 1 33.8 43H14.2a4.5 4.5 0 0 1-4-6.7L20 18V7.5h-2zm-1.2 25-3.4 6.3c-.4.8.2 1.7 1 1.7h19.2c.8 0 1.4-.9 1-1.7L31.2 29z" />,
  ballon: (
    <>
      <path fillRule="evenodd" d="M24 5a19 19 0 1 1 0 38 19 19 0 0 1 0-38zm0 10.5-7 5 2.7 8.2h8.6l2.7-8.2z" />
      <g {...S} strokeWidth={2.4} stroke="var(--icon-bg, #0b2920)">
        <path d="M24 15.5V7.5M17 20.5l-7.5-2.5M31 20.5l7.5-2.5M19.7 28.7 15 35.5M28.3 28.7 33 35.5" />
      </g>
    </>
  ),
  maison: <path fillRule="evenodd" d="M24 5 3.5 22.5H9V43h30V22.5h5.5zM20 43V31a4 4 0 0 1 8 0v12z" />,
  bol: (
    <>
      <path d="M5 22h38c0 10-8.5 18-19 18S5 32 5 22z" />
      <path d="M16 41h16v3H16z" />
      <g {...S} strokeWidth={2.4}>
        <path d="M17 17c-2-2.5 2-4.5 0-8M24 17c-2-2.5 2-4.5 0-8M31 17c-2-2.5 2-4.5 0-8" />
      </g>
    </>
  ),
  mallette: <path fillRule="evenodd" d="M17 11a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2h9a3 3 0 0 1 3 3v8.5H5V16a3 3 0 0 1 3-3h9zm4 0v2h6v-2zM5 27.5h16V31h6v-3.5h18V39a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" />,
  avion: <path d="M43.5 21.2 29 18.5 20 4.5h-4.5l4.8 14.6-9.3 1.4L7 15.5H3.5l2.3 8.5-2.3 8.5H7l4-5 9.3 1.4L15.5 43.5H20l9-14 14.5-2.7c1.6-.3 1.6-5.3 0-5.6z" />,
  telephone: <path fillRule="evenodd" d="M15 3h18a4 4 0 0 1 4 4v34a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm0 6v27h18V9zm9 29.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />,
  livre: (
    <>
      <path d="M4 9.5c7.5-2.2 14.5-1 19 3.2V41c-4.5-4-11.5-5-19-3z" />
      <path d="M44 9.5c-7.5-2.2-14.5-1-19 3.2V41c4.5-4 11.5-5 19-3z" />
    </>
  ),
  parchemin: <path fillRule="evenodd" d="M10 4h26a4 4 0 0 1 0 8h-2v24h4a4 4 0 0 1 0 8H12a4 4 0 0 1 0-8h2V12h-4a4 4 0 0 1 0-8zm8 14v2.5h12V18zm0 6v2.5h12V24zm0 6v2.5h8V30z" />,
  crayon: <path fillRule="evenodd" d="M33 4.5 43.5 15 17 41.5 5 43l1.5-12zM10 32.5l-1 6.5 6.5-1z" />,
  plume: (
    <>
      <path d="M41 4C25.5 5.5 14.5 16 12 31.5l-3.5 11 2.6 1 3.8-9.8C29.8 32 39.5 20.5 41 4z" />
      <path d="M17 31c4-8 10-14 17-19" fill="none" stroke="var(--icon-bg, #0b2920)" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  tous: (
    <>
      <rect x="6" y="6" width="16" height="16" rx="4" />
      <rect x="26" y="6" width="16" height="16" rx="4" />
      <rect x="6" y="26" width="16" height="16" rx="4" />
      <rect x="26" y="26" width="16" height="16" rx="4" />
    </>
  ),
  sondage: (
    <path
      fillRule="evenodd"
      d="M8 6h32a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zm3 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 21h32a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zm3 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 36h32a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3z"
    />
  ),
  vraifaux: (
    <>
      <rect x="3" y="8" width="20" height="32" rx="5" />
      <rect x="25" y="8" width="20" height="32" rx="5" />
      <path d="m7.5 24.5 3.5 3.5 7-8" fill="none" stroke="var(--icon-bg, #0b2920)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m30.5 19.5 9 9m0-9-9 9" fill="none" stroke="var(--icon-bg, #0b2920)" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  enigme: (
    <>
      <path fillRule="evenodd" d="M24 3c9.4 0 17 6.7 17 15 0 6.3-4.4 11.7-10.6 13.9L24 45l-6.4-13.1C11.4 29.7 7 24.3 7 18 7 9.7 14.6 3 24 3zm.2 6.5c-3.8 0-6.5 2.2-6.9 5.6l3.4.5c.3-1.8 1.6-2.9 3.4-2.9 1.9 0 3.2 1.1 3.2 2.7 0 1.3-.7 2.1-2.5 3.3-2 1.3-3 2.6-3 4.9v.7h3.5v-.5c0-1.4.5-2.1 2.3-3.3 2-1.3 3.3-2.8 3.3-5.2 0-3.5-2.8-5.8-6.7-5.8zM22 25.5v3.7h3.7v-3.7z" />
    </>
  ),
  formes: (
    <>
      <path d="M13 4 22 20H4z" />
      <path d="M35 3 44 12 35 21 26 12z" />
      <circle cx="13" cy="35" r="9" />
      <rect x="26.5" y="26.5" width="17" height="17" rx="2" />
    </>
  ),
};

/** Illustration de chaque thème (et des jeux) sur les cartes de la préparation. */
const THEME_ICON: Record<string, string> = {
  'culture-generale': 'ampoule',
  general: 'ampoule',
  histoire: 'sablier',
  geographie: 'globe',
  voyages: 'avion',
  sciences: 'fiole',
  sport: 'ballon',
  loisirs: 'ballon',
  'vie-quotidienne': 'maison',
  famille: 'maison',
  alimentation: 'bol',
  travail: 'mallette',
  technologie: 'telephone',
  ecole: 'crayon',
  hadiths: 'livre',
  prophetes: 'parchemin',
  islam: 'coupole',
  religion: 'coupole',
  sira: 'palmier',
  ramadan: 'lanterne',
  animaux: 'olivier',
  all: 'tous',
  mine: 'plume',
  'family-feud': 'sondage',
  classic: 'formes',
  'vrai-faux': 'vraifaux',
  'qui-suis-je': 'enigme',
};

export function ThemeIcon({ id, className = 'h-full w-full' }: { id: string; className?: string }) {
  const name = THEME_ICON[id] ?? 'ampoule';
  const art = ICONS[name] ?? AVATAR_ART[name as keyof typeof AVATAR_ART]?.art ?? ICONS.ampoule;
  return (
    <svg viewBox="0 0 48 48" fill="currentColor" className={className} aria-hidden>
      {art}
    </svg>
  );
}

export const THEME_ICON_IDS = Object.keys(THEME_ICON);
