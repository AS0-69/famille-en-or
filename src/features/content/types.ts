/**
 * Types du contenu. La source de vérité est le dossier `content/` à la racine du dépôt :
 * le serveur le lit directement (aucune copie en base à maintenir).
 */

export type Difficulty = 'facile' | 'moyen' | 'difficile';
export const DIFFICULTIES: Difficulty[] = ['facile', 'moyen', 'difficile'];

/** approved : validé par la CIMG · proposed : ajouté récemment, jouable · rejected : retiré du jeu. */
export type ReviewStatus = 'approved' | 'proposed' | 'rejected';

export interface ReviewInfo {
  status: ReviewStatus;
  religious: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
  notes?: string;
  changes?: string;
}

export interface SourceRef {
  label: string;
  url?: string;
}

export interface HadithRef {
  collection: string;
  number: string;
  grade: string;
  textFr: string;
  textAr: string;
  translation: string;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  religious: boolean;
}

export interface SurveyAnswer {
  text: string;
  points: number;
  variants?: string[];
}

export interface SurveyQuestion {
  id: string;
  category: string;
  difficulty: Difficulty;
  prompt: string;
  answers: SurveyAnswer[];
  source?: SourceRef;
  review: ReviewInfo;
}

export interface SurveyPack {
  version: number;
  categories: Category[];
  questions: SurveyQuestion[];
}

export interface ClassicQuestion {
  id: string;
  category: string;
  difficulty: Difficulty;
  type: 'mcq' | 'true_false';
  prompt: string;
  choices: string[];
  correct: number;
  /** Indices progressifs (variante « indices ») : du plus vague au plus précis. */
  clues?: string[];
  explanation?: string;
  source?: SourceRef;
  hadith?: HadithRef;
  review: ReviewInfo;
}

export interface QuizPack {
  version: number;
  categories: Category[];
  questions: ClassicQuestion[];
}

/** Une question est jouable tant qu'elle n'a pas été retirée. */
export function isPlayable(q: { review: ReviewInfo }): boolean {
  return q.review.status !== 'rejected';
}

/** Catalogue sans les réponses : ce que l'on peut montrer avant de lancer une partie. */
export interface CatalogEntry {
  id: string;
  mode: 'classic' | 'family-feud';
  title: string;
  emoji: string;
  religious: boolean;
  counts: Record<Difficulty, number>;
  clues: number;
  /** Affirmations du jeu « Vrai ou faux ». */
  trueFalse: number;
}
