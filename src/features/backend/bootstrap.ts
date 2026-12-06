import type { ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import type { ContentSelection } from '@/features/content/catalog';
import { createClassicState, createFamilyState } from '@/features/game/engine';
import type { GameState, Settings } from '@/features/game/types';

export function initialState(args: {
  roomId: string;
  pin: string;
  title: string;
  selection: ContentSelection;
  questions: ClassicQuestion[] | SurveyQuestion[];
  settings: Partial<Settings>;
  now: number;
}): GameState {
  const { selection, questions, ...rest } = args;
  return selection.mode === 'classic'
    ? createClassicState({ ...rest, questions: questions as ClassicQuestion[] })
    : createFamilyState({ ...rest, questions: questions as SurveyQuestion[] });
}

/** Identifiant aléatoire (navigateurs récents et Node 19+). */
export function randomId(): string {
  return globalThis.crypto.randomUUID();
}

/** PIN à 6 chiffres, sans zéro initial (plus lisible à l'oral). */
export function randomPin(): string {
  const n = 100000 + Math.floor((globalThis.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * 900000);
  return String(n);
}
