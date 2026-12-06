import type { ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import type { ContentSelection } from '@/features/content/catalog';
import { createClassicState, createFamilyState } from '@/features/game/engine';
import type { GameState, Settings, Variant } from '@/features/game/types';

export function initialState(args: {
  roomId: string;
  pin: string;
  title: string;
  selection: ContentSelection;
  questions: ClassicQuestion[] | SurveyQuestion[];
  variants?: Variant[];
  settings: Partial<Settings>;
  now: number;
}): GameState {
  const { selection, questions, variants, ...rest } = args;
  return selection.mode === 'classic'
    ? createClassicState({ ...rest, questions: questions as ClassicQuestion[], variants })
    : createFamilyState({ ...rest, questions: questions as SurveyQuestion[] });
}

export function randomId(): string {
  return globalThis.crypto.randomUUID();
}

/** PIN à 6 chiffres, sans zéro initial (plus lisible à l'oral). */
export function randomPin(): string {
  const n = 100000 + Math.floor((globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * 900000);
  return String(n);
}

export function readJson<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJson(storage: Storage, key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage plein ou indisponible : la partie continue sans reprise possible */
  }
}

/** Sélection envoyée au serveur, sans les réglages d'affichage. */
export async function fetchContent(selection: ContentSelection, hostToken?: string | null) {
  const res = await fetch('/api/content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ selection, hostToken }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Contenu indisponible.');
  return data as { title: string; questions: ClassicQuestion[] | SurveyQuestion[]; variants?: Variant[] };
}
