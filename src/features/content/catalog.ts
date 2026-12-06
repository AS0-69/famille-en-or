import { isPlayable, type CatalogEntry, type ClassicQuiz, type SurveyPack } from './types';

export const ALL_CATEGORIES = 'toutes';

/** Construit le catalogue (sans réponses) à partir des fichiers de contenu. */
export function buildCatalog(pack: SurveyPack, quizzes: ClassicQuiz[]): CatalogEntry[] {
  const ff: CatalogEntry[] = pack.categories.map(c => {
    const qs = pack.questions.filter(q => q.category === c.id);
    return {
      id: c.id,
      mode: 'family-feud',
      title: c.name,
      description: c.religious ? 'Questions religieuses : jouables après validation du relecteur.' : `${qs.length} questions de sondage`,
      emoji: c.emoji,
      religious: c.religious,
      playable: qs.filter(isPlayable).length,
      pending: qs.filter(q => q.review.status === 'pending').length,
    };
  });
  const classic: CatalogEntry[] = quizzes.map(z => ({
    id: z.id,
    mode: 'classic',
    title: z.title,
    description: z.description,
    emoji: z.religious ? '📖' : '🧠',
    religious: z.religious,
    playable: z.questions.filter(isPlayable).length,
    pending: z.questions.filter(q => q.review.status === 'pending').length,
  }));
  return [...classic, ...ff];
}

export type ContentSelection =
  | { mode: 'classic'; quizId: string; count: number | null; shuffle: boolean }
  | { mode: 'family-feud'; categories: string[]; rounds: number };

/** Mélange de Fisher-Yates (aléatoire injectable pour les tests). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
