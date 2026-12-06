/**
 * Validation des pseudos. Même règle côté client (retour immédiat), côté hôte (moteur)
 * et côté base (fonction `join_room`, qui a sa propre liste en SQL).
 */
import { normalizeText } from './matching';

export const NICKNAME_MAX = 16;

/**
 * Mots refusés (français, arabe translittéré, anglais courant), comparés mot par mot après normalisation :
 * égalité stricte, ou début de mot pour les racines de 5 lettres et plus. Ainsi « Dominique » ou
 * « Computer » passent, « Putain » ou « Salope42 » non. L'animateur peut toujours exclure un joueur.
 */
const BLOCKED = [
  'merde', 'putain', 'pute', 'salope', 'connard', 'connasse', 'encule', 'batard', 'bite', 'couille', 'couilles',
  'nique', 'niquer', 'ntm', 'fdp', 'pd', 'tapette', 'bougnoul', 'negro', 'nazi', 'hitler', 'nichon', 'chatte',
  'zeb', 'zebi', 'kahba', 'qahba', 'kehba', 'charmouta', 'sharmuta', 'nikmok', 'tabon', 'tboun', 'zamel', 'hmar',
  'fuck', 'fucker', 'shit', 'bitch', 'dick', 'porn', 'porno', 'sexe', 'sex',
];

/** Remplace les chiffres utilisés comme lettres (« s4l0pe »). */
function deLeet(s: string): string {
  return s.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/@/g, 'a').replace(/\$/g, 's');
}

export type NicknameCheck = { ok: true; value: string } | { ok: false; reason: string };

export function checkNickname(raw: string): NicknameCheck {
  const value = raw.replace(/\s+/g, ' ').trim();
  if (value.length < 2) return { ok: false, reason: 'Le pseudo doit contenir au moins 2 caractères.' };
  if (value.length > NICKNAME_MAX) return { ok: false, reason: `Le pseudo ne doit pas dépasser ${NICKNAME_MAX} caractères.` };
  if (!/^[\p{L}\p{N} ._'’-]+$/u.test(value)) return { ok: false, reason: 'Lettres, chiffres, espaces et . _ - seulement.' };
  const lowered = deLeet(value.toLowerCase());
  const words = [...lowered.split(/[\s._'’-]+/).map(w => normalizeText(w)), normalizeText(lowered)].filter(Boolean);
  const blocked = words.some(w => BLOCKED.some(root => w === root || (root.length >= 5 && w.startsWith(root))));
  if (blocked) {
    return { ok: false, reason: 'Ce pseudo n’est pas autorisé. Choisis-en un autre.' };
  }
  return { ok: true, value };
}

/** Galerie fixe : ni photos, ni visages humains. */
/** Identifiants des avatars illustrés (dessins dans src/components/avatars.tsx, liste reprise par la base). */
export const AVATARS = ['lanterne', 'croissant', 'coupole', 'minaret', 'palmier', 'tulipe', 'grenade', 'olivier', 'the', 'dallah', 'boussole', 'montagne'] as const;
export type AvatarId = (typeof AVATARS)[number];
export const DEFAULT_AVATAR: AvatarId = 'lanterne';

export function isAllowedAvatar(a: string): boolean {
  return (AVATARS as readonly string[]).includes(a);
}
