import type { Format, Variant } from '@/features/game/types';
import { shuffle } from './catalog';
import type { ClassicQuestion, Difficulty, SurveyQuestion } from './types';

/**
 * Questions personnalisées de l'animateur : saisies dans l'écran de préparation,
 * gardées sur son appareil et ajoutées à la partie au moment de la créer.
 */

export interface CustomQuiz {
  id: string;
  prompt: string;
  choices: string[];
  correct: number;
}

export interface CustomSurvey {
  id: string;
  prompt: string;
  answers: Array<{ text: string; points: number }>;
}

export type CustomMode = 'classic' | 'family-feud';
export type CustomItem<M extends CustomMode> = M extends 'classic' ? CustomQuiz : CustomSurvey;

export const CUSTOM_LIMITS = { prompt: 120, answer: 40, maxSurveyAnswers: 8, maxItems: 60 } as const;

const key = (mode: CustomMode) => `cimg-quiz:custom:${mode}`;

export function loadCustom<M extends CustomMode>(mode: M): Array<CustomItem<M>> {
  try {
    const raw = JSON.parse(localStorage.getItem(key(mode)) ?? '[]');
    return Array.isArray(raw) ? raw.filter(q => (mode === 'classic' ? !validateQuiz(q) : !validateSurvey(q))) : [];
  } catch {
    return [];
  }
}

export function saveCustom<M extends CustomMode>(mode: M, items: Array<CustomItem<M>>) {
  try {
    localStorage.setItem(key(mode), JSON.stringify(items.slice(0, CUSTOM_LIMITS.maxItems)));
  } catch {
    /* stockage plein ou indisponible */
  }
}

const clean = (t: unknown) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : '');

/** Message d'erreur, ou null si la question est valable. */
export function validateQuiz(q: Partial<CustomQuiz>): string | null {
  const prompt = clean(q?.prompt);
  if (prompt.length < 5 || prompt.length > CUSTOM_LIMITS.prompt) return `La question doit faire entre 5 et ${CUSTOM_LIMITS.prompt} caractères.`;
  const choices = Array.isArray(q.choices) ? q.choices.map(clean) : [];
  if (choices.length < 2 || choices.length > 4 || choices.some(c => !c || c.length > CUSTOM_LIMITS.answer)) return `Il faut 2 à 4 réponses, de ${CUSTOM_LIMITS.answer} caractères au plus.`;
  if (new Set(choices.map(c => c.toLowerCase())).size !== choices.length) return 'Deux réponses sont identiques.';
  if (!Number.isInteger(q.correct) || q.correct! < 0 || q.correct! >= choices.length) return 'Indique la bonne réponse.';
  return null;
}

export function validateSurvey(q: Partial<CustomSurvey>): string | null {
  const prompt = clean(q?.prompt);
  if (prompt.length < 5 || prompt.length > CUSTOM_LIMITS.prompt) return `La question doit faire entre 5 et ${CUSTOM_LIMITS.prompt} caractères.`;
  const answers = Array.isArray(q.answers) ? q.answers : [];
  if (answers.length < 2 || answers.length > CUSTOM_LIMITS.maxSurveyAnswers) return `Il faut 2 à ${CUSTOM_LIMITS.maxSurveyAnswers} réponses.`;
  if (answers.some(a => !clean(a?.text) || clean(a.text).length > CUSTOM_LIMITS.answer)) return `Chaque réponse doit faire ${CUSTOM_LIMITS.answer} caractères au plus.`;
  if (answers.some(a => !Number.isInteger(a.points) || a.points < 1 || a.points > 100)) return 'Les points vont de 1 à 100.';
  if (new Set(answers.map(a => clean(a.text).toLowerCase())).size !== answers.length) return 'Deux réponses sont identiques.';
  return null;
}

const review = { status: 'approved' as const, religious: false, notes: 'Question personnalisée de l’animateur.' };

export function customToClassic(q: CustomQuiz, difficulty: Difficulty, random: () => number = Math.random): ClassicQuestion {
  const order = shuffle(q.choices.map((_, i) => i), random);
  return {
    id: `perso-${q.id}`,
    category: 'perso',
    difficulty,
    type: 'mcq',
    prompt: clean(q.prompt),
    choices: order.map(i => clean(q.choices[i])),
    correct: order.indexOf(q.correct),
    review,
  };
}

export function customToSurvey(q: CustomSurvey, difficulty: Difficulty): SurveyQuestion {
  return {
    id: `perso-${q.id}`,
    category: 'perso',
    difficulty,
    prompt: clean(q.prompt),
    answers: [...q.answers].map(a => ({ text: clean(a.text), points: a.points })).sort((a, b) => b.points - a.points),
    review,
  };
}

/** Variante d'une question personnalisée (sans indices) selon le déroulé choisi. */
export function customVariant(format: Format): Variant {
  return format === 'rapide' ? 'rapide' : format === 'buzzer' ? 'buzzer' : 'standard';
}

/**
 * Assemble la partie : toutes les questions personnalisées (dans la limite du nombre demandé),
 * complétées par les questions du catalogue, puis mélangées ensemble.
 */
export function mergeQuestions<Q>(custom: Q[], fetched: Array<{ question: Q; variant?: Variant }>, customVariantValue: Variant | undefined, limit: number, random: () => number = Math.random) {
  const mine = shuffle(custom, random)
    .slice(0, limit)
    .map(question => ({ question, variant: customVariantValue }));
  const rest = fetched.slice(0, Math.max(0, limit - mine.length));
  return shuffle([...mine, ...rest], random);
}

/** Points d'un sondage saisi « de la plus citée à la moins citée » : décroissants, 100 au total. */
export function autoPoints(n: number): number[] {
  if (n <= 0) return [];
  const weights = Array.from({ length: n }, (_, i) => n - i);
  const sum = weights.reduce((s, w) => s + w, 0);
  const pts = weights.map(w => Math.max(1, Math.floor((w * 100) / sum)));
  let rest = 100 - pts.reduce((s, p) => s + p, 0);
  for (let i = 0; rest > 0; i = (i + 1) % n, rest--) pts[i]++;
  return pts;
}
