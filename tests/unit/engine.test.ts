import { describe, expect, it } from 'vitest';
import { computePoints, createClassicState, createFamilyState, INTRO_MS, reduce, toPublic } from '@/features/game/engine';
import type { ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import type { ClassicState, FamilyState, GameEvent } from '@/features/game/types';

const review = { status: 'approved' as const, religious: false };
const classicQs: ClassicQuestion[] = [
  { id: 'q1', type: 'mcq', prompt: 'Capitale du Maroc ?', choices: ['Casablanca', 'Rabat', 'Fès', 'Tanger'], correct: 1, timeLimit: 20, review },
  { id: 'q2', type: 'true_false', prompt: 'La Seine traverse Lyon.', choices: ['Vrai', 'Faux'], correct: 1, timeLimit: 10, review },
];
const surveyQs: SurveyQuestion[] = [
  { id: 's1', category: 'general', prompt: 'Un fruit rouge', answers: [{ text: 'Fraise', points: 50 }, { text: 'Cerise', points: 30 }, { text: 'Framboise', points: 20 }], review },
  { id: 's2', category: 'general', prompt: 'Un agrume', answers: [{ text: 'Orange', points: 60 }, { text: 'Citron', points: 40 }], review },
];

function run<S extends ClassicState | FamilyState>(state: S, events: Array<[GameEvent, number]>): S {
  return events.reduce((s, [e, t]) => reduce(s, e, t), state);
}

describe('quiz classique', () => {
  const T0 = 1_000_000;
  const start = () =>
    run(createClassicState({ roomId: 'r', pin: '123456', title: 'Test', questions: classicQs, now: T0 }), [
      [{ type: 'join', playerId: 'a', nickname: 'Amina', avatar: '🌙' }, T0],
      [{ type: 'join', playerId: 'b', nickname: 'Bilal', avatar: '⭐' }, T0],
      [{ type: 'start' }, T0 + 10],
    ]);

  it('passe de l’intro à la question ouverte après 3 s', () => {
    let s = start();
    expect(s.phase).toBe('intro');
    expect(toPublic(s).classic?.question?.choices).toEqual([]);
    s = reduce(s, { type: 'tick' }, T0 + 10 + INTRO_MS);
    expect(s.phase).toBe('open');
    expect(toPublic(s).classic?.question?.choices).toHaveLength(4);
  });

  it('ne divulgue jamais la bonne réponse avant la révélation', () => {
    let s = reduce(start(), { type: 'tick' }, T0 + 10 + INTRO_MS);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: T0 + 5000 }, T0 + 5000);
    const pub = toPublic(s);
    expect(pub.classic?.reveal).toBeNull();
    expect(JSON.stringify(pub)).not.toContain('"correct"');
    expect(pub.players.find(p => p.id === 'a')?.score).toBe(0);
  });

  it('note la rapidité, révèle quand tout le monde a répondu et applique la série', () => {
    const open = T0 + 10 + INTRO_MS;
    let s = reduce(start(), { type: 'tick' }, open);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: open }, open);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 0, at: open + 100 }, open + 100); // deuxième réponse ignorée
    s = reduce(s, { type: 'answer', playerId: 'b', choice: 0, at: open + 10_000 }, open + 10_000);
    expect(s.phase).toBe('reveal');
    expect(s.players.a.score).toBe(1000);
    expect(s.players.b.score).toBe(0);
    expect(toPublic(s).classic?.reveal?.counts).toEqual([1, 1, 0, 0]);

    s = run(s, [[{ type: 'next' }, open + 11_000], [{ type: 'next' }, open + 12_000]]);
    expect(s.phase).toBe('intro');
    const open2 = open + 12_000 + INTRO_MS;
    s = reduce(s, { type: 'tick' }, open2);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: open2 + 5000 }, open2 + 5000);
    s = reduce(s, { type: 'tick' }, open2 + 10_000);
    expect(s.phase).toBe('reveal');
    // 10 s de limite, réponse à 5 s : 750 points + 100 de série
    expect(s.players.a.score).toBe(1000 + 750 + 100);
    expect(s.players.a.streak).toBe(2);
    s = run(s, [[{ type: 'next' }, open2 + 11_000], [{ type: 'next' }, open2 + 12_000]]);
    expect(s.phase).toBe('podium');
  });

  it('refuse les réponses après la fin du minuteur (au-delà de la tolérance)', () => {
    const open = T0 + 10 + INTRO_MS;
    let s = reduce(start(), { type: 'tick' }, open);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: open + 20_600 }, open + 20_600);
    expect(s.answers.a).toBeUndefined();
  });

  it('fige le minuteur pendant la pause', () => {
    const open = T0 + 10 + INTRO_MS;
    let s = reduce(start(), { type: 'tick' }, open);
    s = reduce(s, { type: 'pause' }, open + 5000);
    expect(toPublic(s).paused).toBe(true);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: open + 6000 }, open + 6000);
    expect(s.answers.a).toBeUndefined();
    s = reduce(s, { type: 'tick' }, open + 60_000);
    expect(s.phase).toBe('open');
    s = reduce(s, { type: 'resume' }, open + 65_000);
    expect(s.phaseEndsAt).toBe(open + 65_000 + 15_000);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: open + 65_000 }, open + 65_000);
    expect(s.answers.a.points).toBe(computePoints(5000, 20_000));
  });

  it('refuse un pseudo déjà pris et ignore un joueur exclu', () => {
    let s = start();
    s = reduce(s, { type: 'join', playerId: 'c', nickname: 'amina', avatar: '🌙' }, T0);
    expect(s.players.c).toBeUndefined();
    s = reduce(s, { type: 'kick', playerId: 'b' }, T0);
    s = reduce(s, { type: 'join', playerId: 'b', nickname: 'Bilal', avatar: '⭐' }, T0);
    expect(s.players.b.kicked).toBe(true);
  });

  it('incrémente seq à chaque changement, pas autrement', () => {
    const s = start();
    expect(reduce(s, { type: 'tick' }, T0 + 20)).toBe(s);
    expect(reduce(s, { type: 'tick' }, T0 + 10 + INTRO_MS).seq).toBe(s.seq + 1);
  });
});

describe('Famille en or', () => {
  const T0 = 2_000_000;
  const start = (maxStrikes = 3) =>
    run(createFamilyState({ roomId: 'r', pin: '654321', title: 'Test', questions: surveyQs, now: T0, settings: { maxStrikes } }), [
      [{ type: 'join', playerId: 'a', nickname: 'Amina', avatar: '🌙' }, T0],
      [{ type: 'join', playerId: 'b', nickname: 'Bilal', avatar: '⭐' }, T0],
      [{ type: 'join', playerId: 'c', nickname: 'Chaïma', avatar: '🌴' }, T0],
      [{ type: 'start' }, T0],
    ]);

  it('répartit les joueurs en deux équipes', () => {
    const s = start();
    expect([s.players.a.team, s.players.b.team, s.players.c.team]).toEqual([0, 1, 0]);
  });

  it('face-à-face : le premier buzz répond, une bonne réponse donne la main à son équipe', () => {
    let s = start();
    s = run(s, [
      [{ type: 'buzz', playerId: 'b' }, T0 + 1],
      [{ type: 'buzz', playerId: 'a' }, T0 + 2],
    ]);
    expect(s.buzzWinner).toBe('b');
    s = reduce(s, { type: 'guess', playerId: 'a', text: 'fraise' }, T0 + 3); // pas son tour
    expect(s.revealed[0]).toBe(false);
    s = reduce(s, { type: 'guess', playerId: 'b', text: 'cerises' }, T0 + 4);
    expect(s.phase).toBe('ff-play');
    expect(s.control).toBe(1);
    expect(s.revealed[1]).toBe(true);
    expect(s.players.b.score).toBe(30);
  });

  it('face-à-face raté : la main passe à l’autre équipe sans erreur', () => {
    let s = run(start(), [
      [{ type: 'buzz', playerId: 'a' }, T0 + 1],
      [{ type: 'guess', playerId: 'a', text: 'banane' }, T0 + 2],
    ]);
    expect(s.control).toBe(1);
    expect(s.strikes).toBe(0);
    s = reduce(s, { type: 'guess', playerId: 'b', text: 'fraise' }, T0 + 3);
    expect(s.revealed[0]).toBe(true);
  });

  it('trois erreurs ouvrent le vol ; un vol réussi rapporte toute la manche', () => {
    let s = run(start(), [
      [{ type: 'buzz', playerId: 'a' }, T0 + 1],
      [{ type: 'guess', playerId: 'a', text: 'fraise' }, T0 + 2], // équipe 0 a la main, +50
      [{ type: 'guess', playerId: 'c', text: 'pomme' }, T0 + 3],
      [{ type: 'guess', playerId: 'c', text: 'kiwi' }, T0 + 4],
      [{ type: 'guess', playerId: 'a', text: 'mangue' }, T0 + 5],
    ]);
    expect(s.phase).toBe('ff-steal');
    s = reduce(s, { type: 'guess', playerId: 'a', text: 'cerise' }, T0 + 6); // l’équipe en main ne peut pas voler
    expect(s.phase).toBe('ff-steal');
    s = reduce(s, { type: 'guess', playerId: 'b', text: 'framboise' }, T0 + 7);
    expect(s.phase).toBe('ff-round-end');
    expect(s.roundWinner).toBe(1);
    expect(s.teamScores).toEqual([0, 70]);
    expect(s.revealed.every(Boolean)).toBe(true);
    expect(toPublic(s).family?.slots.map(x => x.earned)).toEqual([true, false, true]);
  });

  it('vol raté : l’équipe en main garde ses points', () => {
    const s = run(start(1), [
      [{ type: 'buzz', playerId: 'a' }, T0 + 1],
      [{ type: 'guess', playerId: 'a', text: 'fraise' }, T0 + 2],
      [{ type: 'guess', playerId: 'c', text: 'pomme' }, T0 + 3],
      [{ type: 'guess', playerId: 'b', text: 'kiwi' }, T0 + 4],
    ]);
    expect(s.roundWinner).toBe(0);
    expect(s.teamScores).toEqual([50, 0]);
  });

  it('l’animateur peut valider une réponse orale et donner une erreur', () => {
    let s = run(start(), [
      [{ type: 'buzz', playerId: 'b' }, T0 + 1],
      [{ type: 'ff-reveal', index: 0 }, T0 + 2],
    ]);
    expect(s.control).toBe(1);
    expect(s.players.b.score).toBe(50);
    s = run(s, [
      [{ type: 'ff-reveal', index: 1 }, T0 + 3],
      [{ type: 'ff-strike' }, T0 + 4],
    ]);
    expect(s.strikes).toBe(1);
    s = reduce(s, { type: 'ff-reveal', index: 2 }, T0 + 5);
    expect(s.phase).toBe('ff-round-end');
    expect(s.teamScores).toEqual([0, 100]);
    s = reduce(s, { type: 'next' }, T0 + 6);
    expect(s.phase).toBe('ff-faceoff');
    expect(s.index).toBe(1);
    expect(toPublic(s).family?.slots.every(x => x.text === null)).toBe(true);
  });

  it('ne divulgue pas les réponses cachées', () => {
    const s = reduce(start(), { type: 'buzz', playerId: 'a' }, T0 + 1);
    const json = JSON.stringify(toPublic(s));
    expect(json).not.toContain('Fraise');
    expect(json).toContain('Un fruit rouge');
  });
});
