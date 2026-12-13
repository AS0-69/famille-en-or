import { describe, expect, it } from 'vitest';
import { customToClassic, customToSurvey, customVariant, mergeQuestions, validateQuiz, validateSurvey } from '@/features/content/custom';

const seq = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('questions personnalisées', () => {
  it('valide un QCM complet et refuse les saisies incomplètes', () => {
    expect(validateQuiz({ prompt: 'Combien de piliers en islam ?', choices: ['Cinq', 'Six'], correct: 0 })).toBeNull();
    expect(validateQuiz({ prompt: 'Court', choices: ['A'], correct: 0 })).toMatch(/2 à 4/);
    expect(validateQuiz({ prompt: 'Une question valable ?', choices: ['Oui', 'oui'], correct: 0 })).toMatch(/identiques/);
    expect(validateQuiz({ prompt: 'Une question valable ?', choices: ['Oui', 'Non'], correct: 3 })).toMatch(/bonne réponse/);
  });

  it('valide un sondage et ses points', () => {
    expect(validateSurvey({ prompt: 'Citez un fruit', answers: [{ text: 'Datte', points: 60 }, { text: 'Figue', points: 40 }] })).toBeNull();
    expect(validateSurvey({ prompt: 'Citez un fruit', answers: [{ text: 'Datte', points: 0 }, { text: 'Figue', points: 40 }] })).toMatch(/points/);
  });

  it('mélange les choix sans perdre la bonne réponse', () => {
    for (let k = 0; k < 20; k++) {
      const q = customToClassic({ id: 'x', prompt: 'Capitale de la Turquie ?', choices: ['Ankara', 'Istanbul', 'Izmir'], correct: 0 }, 'moyen');
      expect(q.choices[q.correct]).toBe('Ankara');
      expect(q.category).toBe('perso');
    }
  });

  it('trie les réponses du sondage par points décroissants', () => {
    const q = customToSurvey({ id: 'y', prompt: 'Citez un fruit', answers: [{ text: 'Figue', points: 20 }, { text: 'Datte', points: 70 }] }, 'facile');
    expect(q.answers.map(a => a.text)).toEqual(['Datte', 'Figue']);
  });

  it('garde toutes les questions perso et complète avec le catalogue jusqu’au nombre demandé', () => {
    const merged = mergeQuestions(['p1', 'p2'], ['c1', 'c2', 'c3', 'c4'].map(q => ({ question: q, variant: 'standard' as const })), 'rapide', 4, seq([0.1, 0.7, 0.3, 0.9]));
    expect(merged).toHaveLength(4);
    expect(merged.map(m => m.question)).toEqual(expect.arrayContaining(['p1', 'p2']));
    expect(merged.filter(m => m.question.startsWith('p')).every(m => m.variant === 'rapide')).toBe(true);
    expect(mergeQuestions(['p1', 'p2', 'p3'], [], undefined, 2)).toHaveLength(2);
  });

  it('variante des questions perso selon le déroulé', () => {
    expect(customVariant('rapide')).toBe('rapide');
    expect(customVariant('buzzer')).toBe('buzzer');
    expect(customVariant('indices')).toBe('standard');
  });
});

describe('points automatiques', () => {
  it('décroissants et 100 au total', async () => {
    const { autoPoints } = await import('@/features/content/custom');
    for (let n = 1; n <= 8; n++) {
      const p = autoPoints(n);
      expect(p).toHaveLength(n);
      expect(p.reduce((s, x) => s + x, 0)).toBe(100);
      for (let i = 1; i < n; i++) expect(p[i]).toBeLessThanOrEqual(p[i - 1]);
    }
    expect(autoPoints(5)).toEqual([34, 27, 20, 13, 6]);
  });
});
