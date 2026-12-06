import { describe, expect, it } from 'vitest';
import survey from '../../content/famille-en-or.json';
import quiz from '../../content/quiz.json';
import { buildCatalog, pickClassic, pickFamily } from '@/features/content/catalog';
import { DIFFICULTIES, type QuizPack, type SurveyPack } from '@/features/content/types';

const S = survey as unknown as SurveyPack;
const Q = quiz as unknown as QuizPack;
const seeded = (seed = 42) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('banque de questions', () => {
  it('identifiants uniques, catégories et niveaux valides', () => {
    for (const pack of [S, Q]) {
      const ids = pack.questions.map(q => q.id);
      expect(new Set(ids).size).toBe(ids.length);
      const cats = new Set(pack.categories.map(c => c.id));
      for (const q of pack.questions) {
        expect(cats.has(q.category)).toBe(true);
        expect(DIFFICULTIES).toContain(q.difficulty);
      }
    }
  });

  it('QCM : une seule bonne réponse valide, choix distincts, intitulés courts', () => {
    for (const q of Q.questions) {
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.choices.length);
      expect(new Set(q.choices).size).toBe(q.choices.length);
      expect(q.prompt.length).toBeLessThanOrEqual(70);
      if (q.clues) expect(q.clues).toHaveLength(3);
    }
  });

  it('sondages : 100 points par question, réponses distinctes', () => {
    for (const q of S.questions) {
      expect(q.answers.reduce((s, a) => s + a.points, 0)).toBe(100);
      expect(new Set(q.answers.map(a => a.text)).size).toBe(q.answers.length);
    }
  });

  it('le contenu religieux validé par la CIMG est jouable', () => {
    const validated = [...S.questions, ...Q.questions].filter(q => q.review.religious && q.review.status === 'approved');
    expect(validated.length).toBeGreaterThanOrEqual(23);
    for (const q of validated) expect(q.review.reviewedBy).toBe('CIMG');
    expect([...S.questions, ...Q.questions].some(q => q.review.status === 'rejected')).toBe(false);
  });

  it('la question des mois sacrés reste corrigée', () => {
    const months = S.questions.find(q => q.id === 'ff-religion-03')!;
    expect(months.answers.map(a => a.text)).toEqual(['Dhul-Hijja', 'Muharram', 'Rajab', 'Dhul-Qi’da']);
  });

  it('assez de questions à chaque niveau', () => {
    const cat = buildCatalog(S, Q);
    const sum = (mode: string, d: (typeof DIFFICULTIES)[number]) => cat.filter(c => c.mode === mode).reduce((s, c) => s + c.counts[d], 0);
    for (const d of DIFFICULTIES) {
      expect(sum('classic', d)).toBeGreaterThanOrEqual(30);
      expect(sum('family-feud', d)).toBeGreaterThanOrEqual(30);
    }
  });
});

describe('sélection', () => {
  it('respecte le niveau et complète avec le niveau voisin', () => {
    const { questions } = pickClassic(Q, { mode: 'classic', categories: ['sport'], difficulty: 'difficile', count: 10, format: 'standard' }, seeded());
    expect(questions).toHaveLength(10);
    expect(questions.slice(0, 6).every(q => q.difficulty === 'difficile')).toBe(true);
    expect(questions.every(q => q.category === 'sport' && !q.clues)).toBe(true);
  });

  it('format mixte : alterne les variantes et place des questions à indices', () => {
    const { questions, variants } = pickClassic(Q, { mode: 'classic', categories: [], difficulty: 'moyen', count: 12, format: 'mixte' }, seeded());
    expect(variants).toEqual(['standard', 'rapide', 'standard', 'buzzer', 'standard', 'indices', 'standard', 'rapide', 'standard', 'buzzer', 'standard', 'indices']);
    variants.forEach((v, i) => expect(Boolean(questions[i].clues)).toBe(v === 'indices'));
  });

  it('format indices : uniquement des questions à indices', () => {
    const { questions, variants } = pickClassic(Q, { mode: 'classic', categories: ['islam'], difficulty: 'facile', count: 3, format: 'indices' }, seeded());
    expect(questions.every(q => q.clues?.length === 3)).toBe(true);
    expect(new Set(variants)).toEqual(new Set(['indices']));
  });

  it('Famille en or : par catégorie et par niveau', () => {
    const qs = pickFamily(S, { mode: 'family-feud', categories: ['ramadan', 'religion'], difficulty: 'facile', rounds: 5 }, seeded());
    expect(qs).toHaveLength(5);
    expect(qs.every(q => ['ramadan', 'religion'].includes(q.category))).toBe(true);
  });
});
