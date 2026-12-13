import type { Format, Variant } from '@/features/game/types';
import { DIFFICULTIES, isPlayable, type CatalogEntry, type ClassicQuestion, type Difficulty, type QuizPack, type SurveyPack, type SurveyQuestion } from './types';

/** Catalogue (sans réponses) : nombre de questions par catégorie et par niveau. */
export function buildCatalog(survey: SurveyPack, quiz: QuizPack): CatalogEntry[] {
  const counts = (qs: Array<{ difficulty: Difficulty }>) => Object.fromEntries(DIFFICULTIES.map(d => [d, qs.filter(q => q.difficulty === d).length])) as Record<Difficulty, number>;
  const classic: CatalogEntry[] = quiz.categories.map(c => {
    const qs = quiz.questions.filter(q => q.category === c.id && isPlayable(q));
    return { id: c.id, mode: 'classic', title: c.name, emoji: c.emoji, religious: c.religious, counts: counts(qs.filter(q => !q.clues && q.type !== 'true_false')), clues: qs.filter(q => q.clues?.length).length, trueFalse: qs.filter(q => q.type === 'true_false').length };
  });
  const ff: CatalogEntry[] = survey.categories.map(c => {
    const qs = survey.questions.filter(q => q.category === c.id && isPlayable(q));
    return { id: c.id, mode: 'family-feud', title: c.name, emoji: c.emoji, religious: c.religious, counts: counts(qs), clues: 0, trueFalse: 0 };
  });
  return [...classic, ...ff];
}

export type ContentSelection =
  | { mode: 'classic'; categories: string[]; difficulty: Difficulty; count: number; format: Format }
  | { mode: 'family-feud'; categories: string[]; difficulty: Difficulty; rounds: number };

/** Mélange de Fisher-Yates (aléatoire injectable pour les tests). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Niveau demandé d'abord, puis les niveaux voisins si la sélection ne suffit pas. */
const FALLBACK: Record<Difficulty, Difficulty[]> = {
  facile: ['facile', 'moyen', 'difficile'],
  moyen: ['moyen', 'facile', 'difficile'],
  difficile: ['difficile', 'moyen', 'facile'],
};

function byDifficulty<T extends { difficulty: Difficulty }>(pool: T[], difficulty: Difficulty, count: number, random: () => number): T[] {
  const out: T[] = [];
  for (const d of FALLBACK[difficulty]) {
    if (out.length >= count) break;
    out.push(...shuffle(pool.filter(q => q.difficulty === d), random).slice(0, count - out.length));
  }
  return out;
}

/** Rythme du format « mixte » : une manche spéciale toutes les deux questions. */
const MIX: Variant[] = ['standard', 'rapide', 'standard', 'buzzer', 'standard', 'indices'];

export function pickClassic(pack: QuizPack, sel: Extract<ContentSelection, { mode: 'classic' }>, random: () => number = Math.random): { questions: ClassicQuestion[]; variants: Variant[] } {
  const cats = sel.categories.length ? sel.categories : pack.categories.map(c => c.id);
  const playable = pack.questions.filter(isPlayable);
  const regular = playable.filter(q => cats.includes(q.category) && !q.clues?.length && q.type !== 'true_false');
  const clueInCats = playable.filter(q => cats.includes(q.category) && q.clues?.length);
  const cluePool = clueInCats.length ? clueInCats : playable.filter(q => q.clues?.length);
  const count = Math.max(1, Math.min(sel.count, 50));

  if (sel.format === 'indices' || sel.format === 'qui-suis-je') {
    const questions = byDifficulty(cluePool, sel.difficulty, count, random);
    const variant: Variant = sel.format;
    return { questions, variants: questions.map(() => variant) };
  }
  if (sel.format === 'vrai-faux') {
    const tfInCats = playable.filter(q => cats.includes(q.category) && q.type === 'true_false');
    const pool = tfInCats.length ? tfInCats : playable.filter(q => q.type === 'true_false');
    const questions = byDifficulty(pool, sel.difficulty, count, random);
    return { questions, variants: questions.map(() => 'vrai-faux') };
  }
  if (sel.format === 'mixte') {
    const variants = Array.from({ length: count }, (_, i) => MIX[i % MIX.length]);
    const clueSlots = variants.filter(v => v === 'indices').length;
    const clues = byDifficulty(cluePool, sel.difficulty, clueSlots, random);
    const normal = byDifficulty(regular, sel.difficulty, count - clues.length, random);
    const questions: ClassicQuestion[] = [];
    const finalVariants: Variant[] = [];
    let c = 0;
    let n = 0;
    for (const v of variants) {
      if (v === 'indices' && c < clues.length) {
        questions.push(clues[c++]);
        finalVariants.push('indices');
      } else if (n < normal.length) {
        questions.push(normal[n++]);
        finalVariants.push(v === 'indices' ? 'standard' : v);
      }
    }
    return { questions, variants: finalVariants };
  }
  const variant: Variant = sel.format === 'rapide' ? 'rapide' : sel.format === 'buzzer' ? 'buzzer' : 'standard';
  const questions = byDifficulty(regular, sel.difficulty, count, random);
  return { questions, variants: questions.map(() => variant) };
}

export function pickFamily(pack: SurveyPack, sel: Extract<ContentSelection, { mode: 'family-feud' }>, random: () => number = Math.random): SurveyQuestion[] {
  const cats = sel.categories.length ? sel.categories : pack.categories.map(c => c.id);
  const pool = pack.questions.filter(q => cats.includes(q.category) && isPlayable(q));
  return byDifficulty(pool, sel.difficulty, Math.max(1, Math.min(sel.rounds, 30)), random);
}

export function selectionTitle(names: string[], mode: 'classic' | 'family-feud'): string {
  if (names.length === 1) return names[0];
  return mode === 'classic' ? 'Quiz' : 'Une famille en or';
}
