/**
 * Types du contenu (questions, quiz). La source de vérité est le dossier `content/`
 * à la racine du dépôt ; Supabase en reçoit une copie via `supabase/seed.sql`.
 */

export type ReviewStatus = 'approved' | 'pending' | 'rejected';

export interface ReviewInfo {
  status: ReviewStatus;
  /** Contenu religieux : exige la validation d'un relecteur désigné par la CIMG. */
  religious: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
  notes?: string;
  changes?: string;
  checks?: Record<string, string>;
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

export interface SurveyAnswer {
  text: string;
  points: number;
  variants?: string[];
}

export interface SurveyQuestion {
  id: string;
  category: string;
  prompt: string;
  answers: SurveyAnswer[];
  source?: SourceRef;
  review: ReviewInfo;
}

export interface SurveyCategory {
  id: string;
  name: string;
  emoji: string;
  religious: boolean;
}

export interface SurveyPack {
  version: number;
  categories: SurveyCategory[];
  questions: SurveyQuestion[];
}

export interface ClassicQuestion {
  id: string;
  type: 'mcq' | 'true_false';
  prompt: string;
  choices: string[];
  correct: number;
  timeLimit: number;
  explanation?: string;
  source?: SourceRef;
  hadith?: HadithRef;
  review: ReviewInfo;
}

export interface ClassicQuiz {
  id: string;
  title: string;
  description: string;
  mode: 'classic';
  religious: boolean;
  questions: ClassicQuestion[];
}

/** Une question n'est jouable que si elle est validée. Aucune exception pour le contenu religieux. */
export function isPlayable(q: { review: ReviewInfo }): boolean {
  return q.review.status === 'approved';
}

/** Catalogue sans les réponses : ce que l'on peut montrer avant de lancer une partie. */
export interface CatalogEntry {
  id: string;
  mode: 'classic' | 'family-feud';
  title: string;
  description: string;
  emoji: string;
  religious: boolean;
  playable: number;
  pending: number;
}
