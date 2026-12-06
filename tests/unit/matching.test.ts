import { describe, expect, it } from 'vitest';
import { findAnswer, normalizeText, textsMatch } from '@/features/game/matching';
import pack from '../../content/famille-en-or.json';
import type { SurveyPack } from '@/features/content/types';

const data = pack as unknown as SurveyPack;
const q = (id: string) => data.questions.find(x => x.id === id)!;

describe('normalizeText', () => {
  it('retire accents, ponctuation et articles initiaux', () => {
    expect(normalizeText('  La Crème-Solaire ! ')).toBe('cremesolaire');
    expect(normalizeText("L'Aïd")).toBe('aid');
    expect(normalizeText('Le')).toBe('le');
  });
});

describe('textsMatch', () => {
  it('accepte variantes et petites fautes', () => {
    expect(textsMatch('pompiers', 'Pompier')).toBe(true);
    expect(textsMatch('sapeur', 'Pompier', ['Sapeur pompier', 'Sapeur'])).toBe(true);
    expect(textsMatch('telefone', 'Téléphone')).toBe(true);
  });
  it('reste strict sur les mots courts', () => {
    expect(textsMatch('thé', 'Thé')).toBe(true);
    expect(textsMatch('the', 'Thé')).toBe(true);
    expect(textsMatch('tes', 'Thé')).toBe(false);
  });
});

describe('findAnswer sur les vraies questions', () => {
  it('trouve les réponses de la question des mois sacrés corrigée', () => {
    const months = q('ff-religion-03');
    expect(months.answers.map(a => a.text)).toEqual(['Dhul-Hijja', 'Muharram', 'Rajab', 'Dhul-Qi’da']);
    expect(findAnswer('rajab', months.answers)).toBe(2);
    expect(findAnswer('dhoul qida', months.answers)).toBe(3);
    expect(findAnswer('ramadan', months.answers)).toBe(-1);
  });
  it('ignore les réponses déjà révélées', () => {
    const pillars = q('ff-religion-01');
    expect(findAnswer('salat', pillars.answers)).toBe(0);
    expect(findAnswer('salat', pillars.answers, [true])).toBe(-1);
  });
  it('accepte « La Mecque » pour Masjid al-Haram', () => {
    const mosques = q('ff-religion-09');
    expect(findAnswer('la mecque', mosques.answers)).toBe(0);
  });
});

describe('contenu', () => {
  it('chaque question totalise 100 points et a un identifiant unique', () => {
    const ids = new Set<string>();
    for (const question of data.questions) {
      expect(question.answers.reduce((s, a) => s + a.points, 0)).toBe(100);
      expect(ids.has(question.id)).toBe(false);
      ids.add(question.id);
    }
  });
  it('aucune question religieuse n’est validée sans relecteur', () => {
    for (const question of data.questions.filter(x => x.review.religious)) {
      if (question.review.status === 'approved') expect(question.review.reviewedBy).toBeTruthy();
    }
  });
});
