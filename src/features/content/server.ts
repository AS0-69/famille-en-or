/**
 * Accès aux fichiers de contenu côté serveur uniquement (mode démo et génération du seed).
 * Ne jamais importer ce module dans un composant client : il contient les réponses.
 */
import 'server-only';
import pack from '../../../content/famille-en-or.json';
import cultureGenerale from '../../../content/quiz-culture-generale.json';
import hadiths from '../../../content/quiz-hadiths-essentiels.json';
import { buildCatalog, shuffle, type ContentSelection } from './catalog';
import { isPlayable, type ClassicQuestion, type ClassicQuiz, type SurveyPack, type SurveyQuestion } from './types';

export const surveyPack = pack as unknown as SurveyPack;
export const classicQuizzes = [cultureGenerale, hadiths] as unknown as ClassicQuiz[];

export function demoCatalog() {
  return buildCatalog(surveyPack, classicQuizzes);
}

export function demoQuestions(sel: ContentSelection): { title: string; questions: ClassicQuestion[] | SurveyQuestion[] } {
  if (sel.mode === 'classic') {
    const quiz = classicQuizzes.find(q => q.id === sel.quizId);
    if (!quiz) return { title: 'Quiz', questions: [] };
    let qs = quiz.questions.filter(isPlayable);
    if (sel.shuffle) qs = shuffle(qs);
    if (sel.count) qs = qs.slice(0, sel.count);
    return { title: quiz.title, questions: qs };
  }
  const cats = sel.categories.length ? sel.categories : surveyPack.categories.map(c => c.id);
  const qs = shuffle(surveyPack.questions.filter(q => cats.includes(q.category) && isPlayable(q))).slice(0, sel.rounds);
  const names = surveyPack.categories.filter(c => cats.includes(c.id)).map(c => c.name);
  return { title: names.length === 1 ? names[0] : 'Une famille en or', questions: qs };
}
