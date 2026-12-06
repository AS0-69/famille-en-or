/**
 * Accès aux fichiers de contenu côté serveur uniquement.
 * Ne jamais importer ce module dans un composant client : il contient les réponses.
 */
import 'server-only';
import survey from '../../../content/famille-en-or.json';
import quiz from '../../../content/quiz.json';
import { buildCatalog, pickClassic, pickFamily, selectionTitle, type ContentSelection } from './catalog';
import type { ClassicQuestion, QuizPack, SurveyPack, SurveyQuestion } from './types';
import type { Variant } from '@/features/game/types';

export const surveyPack = survey as unknown as SurveyPack;
export const quizPack = quiz as unknown as QuizPack;

export function catalog() {
  return buildCatalog(surveyPack, quizPack);
}

export interface LoadedContent {
  title: string;
  questions: ClassicQuestion[] | SurveyQuestion[];
  variants?: Variant[];
}

export function loadQuestions(sel: ContentSelection): LoadedContent {
  const pack = sel.mode === 'classic' ? quizPack : surveyPack;
  const cats = sel.categories.length ? sel.categories : pack.categories.map(c => c.id);
  const title = selectionTitle(pack.categories.filter(c => cats.includes(c.id)).map(c => c.name), sel.mode);
  if (sel.mode === 'classic') {
    const { questions, variants } = pickClassic(quizPack, sel);
    return { title, questions, variants };
  }
  return { title, questions: pickFamily(surveyPack, sel) };
}
