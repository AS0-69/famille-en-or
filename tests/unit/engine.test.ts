import { describe, expect, it } from 'vitest';
import { BUZZ_ANSWER_MS, computePoints, createClassicState, createFamilyState, INTRO_MS, reduce, timeLimitMs, toPublic } from '@/features/game/engine';
import type { ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import type { ClassicState, FamilyState, GameEvent, Settings, Variant } from '@/features/game/types';

const review = { status: 'approved' as const, religious: false };
const mcq = (id: string, correct = 1, extra: Partial<ClassicQuestion> = {}): ClassicQuestion => ({ id, category: 'test', difficulty: 'moyen', type: 'mcq', prompt: `Question ${id}`, choices: ['A', 'B', 'C', 'D'], correct, review, ...extra });
const survey = (id: string, answers: Array<[string, number]>): SurveyQuestion => ({ id, category: 'test', difficulty: 'moyen', prompt: `Sondage ${id}`, answers: answers.map(([text, points]) => ({ text, points })), review });

function run<S extends ClassicState | FamilyState>(state: S, events: Array<[GameEvent, number]>): S {
  return events.reduce((s, [e, t]) => reduce(s, e, t), state);
}
const T0 = 1_000_000;
const join = (id: string, nickname: string): [GameEvent, number] => [{ type: 'join', playerId: id, nickname, avatar: 'lanterne' }, T0];

function classic(variants?: Variant[], settings: Partial<Settings> = {}, questions = [mcq('q1'), mcq('q2', 0)]) {
  return run(createClassicState({ roomId: 'r', pin: '123456', title: 'Test', questions, variants, settings, now: T0 }), [join('a', 'Anas'), join('b', 'Bilal'), [{ type: 'start' }, T0]]);
}
const open = (s: ClassicState) => reduce(s, { type: 'tick' }, T0 + INTRO_MS);
const OPEN = T0 + INTRO_MS;

describe('quiz classique : niveaux et points', () => {
  it.each([
    ['facile', 30_000, 500],
    ['moyen', 20_000, 1000],
    ['difficile', 15_000, 1500],
  ] as const)('%s : %i ms, barème %i', (difficulty, ms, base) => {
    let s = open(classic(undefined, { difficulty }));
    expect(timeLimitMs(s)).toBe(ms);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: OPEN }, OPEN);
    expect(s.answers.a.points).toBe(base);
  });

  it('ne divulgue jamais la bonne réponse avant la révélation', () => {
    let s = open(classic());
    expect(toPublic(s).classic?.question?.choices).toHaveLength(4);
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: OPEN + 5000 }, OPEN + 5000);
    const pub = toPublic(s);
    expect(pub.classic?.reveal).toBeNull();
    expect(JSON.stringify(pub)).not.toContain('"correct"');
    expect(pub.players.find(p => p.id === 'a')?.score).toBe(0);
  });

  it('points selon la rapidité, révélation quand tout le monde a répondu, sans bonus caché', () => {
    let s = open(classic());
    s = run(s, [
      [{ type: 'answer', playerId: 'a', choice: 1, at: OPEN }, OPEN],
      [{ type: 'answer', playerId: 'b', choice: 0, at: OPEN + 10_000 }, OPEN + 10_000],
    ]);
    expect(s.phase).toBe('reveal');
    expect([s.players.a.score, s.players.b.score]).toEqual([1000, 0]);
    s = run(s, [[{ type: 'next' }, OPEN + 11_000], [{ type: 'next' }, OPEN + 12_000], [{ type: 'tick' }, OPEN + 12_000 + INTRO_MS]]);
    const o2 = OPEN + 12_000 + INTRO_MS;
    s = run(s, [[{ type: 'answer', playerId: 'a', choice: 0, at: o2 + 10_000 }, o2 + 10_000], [{ type: 'tick' }, o2 + 20_000]]);
    expect(s.players.a.score).toBe(1000 + computePoints(10_000, 20_000));
    expect(computePoints(10_000, 20_000)).toBe(750);
  });

  it('fige le minuteur pendant la pause', () => {
    let s = open(classic());
    s = reduce(s, { type: 'pause' }, OPEN + 5000);
    expect(toPublic(s).paused).toBe(true);
    expect(reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: OPEN + 6000 }, OPEN + 6000)).toBe(s);
    s = reduce(s, { type: 'resume' }, OPEN + 65_000);
    expect(s.phaseEndsAt).toBe(OPEN + 65_000 + 15_000);
  });
});

describe('variantes de manches', () => {
  it('manche rapide : 40 % du temps, points × 1,5', () => {
    let s = open(classic(['rapide', 'standard']));
    expect(timeLimitMs(s)).toBe(8000);
    expect(toPublic(s).classic?.variant).toBe('rapide');
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1, at: OPEN }, OPEN);
    expect(s.answers.a.points).toBe(1500);
  });

  it('mort subite : les mauvaises réponses sont éliminées, sauf si personne ne trouve', () => {
    let s = open(classic(undefined, { format: 'mort-subite' }, [mcq('q1'), mcq('q2'), mcq('q3')]));
    s = run(s, [
      [{ type: 'answer', playerId: 'a', choice: 0, at: OPEN }, OPEN],
      [{ type: 'answer', playerId: 'b', choice: 0, at: OPEN }, OPEN],
    ]);
    expect([s.players.a.eliminated, s.players.b.eliminated]).toEqual([false, false]); // personne n’a trouvé
    s = run(s, [[{ type: 'next' }, OPEN + 1], [{ type: 'next' }, OPEN + 2], [{ type: 'tick' }, OPEN + 2 + INTRO_MS]]);
    const o2 = OPEN + 2 + INTRO_MS;
    s = run(s, [
      [{ type: 'answer', playerId: 'a', choice: 1, at: o2 }, o2],
      [{ type: 'answer', playerId: 'b', choice: 3, at: o2 }, o2],
    ]);
    expect(s.players.b.eliminated).toBe(true);
    expect(toPublic(s).classic?.reveal?.eliminated).toEqual(['b']);
    s = run(s, [[{ type: 'next' }, o2 + 1], [{ type: 'next' }, o2 + 2]]);
    expect(s.phase).toBe('podium'); // un seul survivant
  });

  it('duel de buzzers : seul le premier buzz répond ; une erreur rouvre les buzzers', () => {
    let s = open(classic(['buzzer', 'buzzer']));
    s = run(s, [
      [{ type: 'buzz', playerId: 'b' }, OPEN + 100],
      [{ type: 'buzz', playerId: 'a' }, OPEN + 120],
      [{ type: 'answer', playerId: 'a', choice: 1 }, OPEN + 200],
    ]);
    expect(s.buzz.current).toBe('b');
    expect(s.answers.a).toBeUndefined();
    s = reduce(s, { type: 'answer', playerId: 'b', choice: 3 }, OPEN + 300);
    expect(s.buzz).toMatchObject({ current: null, deadline: null, locked: ['b'] });
    s = run(s, [[{ type: 'buzz', playerId: 'b' }, OPEN + 400], [{ type: 'buzz', playerId: 'a' }, OPEN + 500]]);
    expect(s.buzz.current).toBe('a');
    s = reduce(s, { type: 'answer', playerId: 'a', choice: 1 }, OPEN + 600);
    expect(s.phase).toBe('reveal');
    expect(s.players.a.score).toBe(1000);
  });

  it('duel de buzzers : sans réponse dans le temps imparti, le joueur est éliminé de la question', () => {
    let s = open(classic(['buzzer', 'buzzer']));
    s = reduce(s, { type: 'buzz', playerId: 'a' }, OPEN + 100);
    s = reduce(s, { type: 'tick' }, OPEN + 100 + BUZZ_ANSWER_MS);
    expect(s.buzz.locked).toEqual(['a']);
    expect(s.phase).toBe('open');
  });

  it('indices progressifs : un indice de plus toutes les 8 s, moins de points à chaque indice', () => {
    const q = mcq('c1', 2, { clues: ['indice 1', 'indice 2', 'indice 3'] });
    let s = open(classic(['indices'], {}, [q]));
    expect(timeLimitMs(s)).toBe(24_000);
    expect(toPublic(s).classic?.question?.clues).toEqual(['indice 1']);
    s = reduce(s, { type: 'tick' }, OPEN + 8100);
    expect(toPublic(s).classic?.question?.clues).toEqual(['indice 1', 'indice 2']);
    s = run(s, [
      [{ type: 'answer', playerId: 'a', choice: 2, at: OPEN + 1000 }, OPEN + 1000],
      [{ type: 'answer', playerId: 'b', choice: 2, at: OPEN + 17_000 }, OPEN + 17_000],
    ]);
    expect([s.answers.a.points, s.answers.b.points]).toEqual([1000, 333]);
  });

  it('une question sans indices ne peut pas être jouée en variante indices', () => {
    expect(classic(['indices']).variants[0]).toBe('standard');
  });
});

describe('équipes au quiz classique', () => {
  it('répartit les joueurs ; le score d’équipe est la moyenne de ses joueurs', () => {
    let s = run(createClassicState({ roomId: 'r', pin: '123456', title: 'Test', questions: [mcq('q1')], settings: { teamCount: 2 }, now: T0 }), [join('a', 'Anas'), join('b', 'Bilal'), join('c', 'Ismail'), [{ type: 'start' }, T0]]);
    s = open(s);
    s = run(s, [
      [{ type: 'answer', playerId: 'a', choice: 1, at: OPEN }, OPEN],
      [{ type: 'answer', playerId: 'c', choice: 0, at: OPEN }, OPEN],
      [{ type: 'answer', playerId: 'b', choice: 1, at: OPEN }, OPEN],
    ]);
    expect([s.players.a.team, s.players.b.team, s.players.c.team]).toEqual([0, 1, 0]);
    expect(toPublic(s).teams.map(t => t.score)).toEqual([500, 1000]);
  });
});

describe('Famille en or', () => {
  const qs = [survey('s1', [['Fraise', 50], ['Cerise', 30], ['Framboise', 20]]), survey('s2', [['Orange', 60], ['Citron', 40]])];
  const ff = (teamCount = 2, settings: Partial<Settings> = {}, players = ['Anas', 'Bilal', 'Ismaïl']) =>
    run(createFamilyState({ roomId: 'r', pin: '654321', title: 'Test', questions: qs, now: T0, settings: { teamCount, maxStrikes: 3, finalDouble: false, ...settings } }), [
      ...players.map((n, i) => join(String.fromCharCode(97 + i), n)),
      [{ type: 'start' }, T0],
      [{ type: 'ff-open-buzzers' }, T0],
    ]);

  it('les buzzers ne répondent qu’une fois ouverts par l’animateur', () => {
    let s = run(createFamilyState({ roomId: 'r', pin: '654321', title: 'Test', questions: qs, now: T0, settings: { teamCount: 2 } }), [join('a', 'Anas'), join('b', 'Bilal'), [{ type: 'start' }, T0]]);
    s = reduce(s, { type: 'buzz', playerId: 'a' }, T0 + 1);
    expect(s.buzzWinner).toBeNull();
    s = run(s, [[{ type: 'ff-open-buzzers' }, T0 + 2], [{ type: 'buzz', playerId: 'b' }, T0 + 3], [{ type: 'buzz', playerId: 'a' }, T0 + 4]]);
    expect([s.buzzWinner, s.buzzOpen]).toEqual(['b', false]);
  });

  it('répartit les joueurs sur 8 équipes au maximum', () => {
    const names = ['Anas', 'Bilal', 'Ismail', 'Driss', 'Elias', 'Farid', 'Ghali', 'Hicham', 'Ilyes', 'Jade'];
    const s = ff(12, {}, names);
    expect(s.settings.teamCount).toBe(8);
    expect(s.teamScores).toHaveLength(8);
    expect(Object.values(s.players).map(p => p.team)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
    expect(toPublic(s).teams.map(t => t.members)).toEqual([2, 2, 1, 1, 1, 1, 1, 1]);
  });

  it('face-à-face à deux : bonne réponse = la main ; erreur = la main à l’autre équipe', () => {
    let s = run(ff(), [[{ type: 'buzz', playerId: 'b' }, T0 + 1], [{ type: 'guess', playerId: 'b', text: 'cerises' }, T0 + 2]]);
    expect([s.phase, s.control, s.players.b.score, toPublic(s).family?.pot]).toEqual(['ff-play', 1, 0, 30]);
    s = run(ff(), [[{ type: 'buzz', playerId: 'a' }, T0 + 1], [{ type: 'guess', playerId: 'a', text: 'banane' }, T0 + 2]]);
    expect([s.control, s.strikes]).toEqual([1, 0]);
  });

  it('face-à-face à quatre équipes : après une erreur, les autres équipes peuvent buzzer', () => {
    let s = ff(4, {}, ['Anas', 'Bilal', 'Ismail', 'Driss']);
    s = run(s, [[{ type: 'buzz', playerId: 'a' }, T0 + 1], [{ type: 'guess', playerId: 'a', text: 'banane' }, T0 + 2]]);
    expect([s.phase, s.faceoffTried, s.buzzWinner, s.buzzOpen]).toEqual(['ff-faceoff', [0], null, true]);
    expect(reduce(s, { type: 'buzz', playerId: 'a' }, T0 + 3).buzzWinner).toBeNull(); // déjà tenté
    s = run(s, [[{ type: 'buzz', playerId: 'c' }, T0 + 4], [{ type: 'guess', playerId: 'c', text: 'fraise' }, T0 + 5]]);
    expect([s.phase, s.control]).toEqual(['ff-play', 2]);
  });

  it('vol à quatre équipes : la première équipe qui buzze tente le vol', () => {
    let s = ff(4, { maxStrikes: 1 }, ['Anas', 'Bilal', 'Ismail', 'Driss']);
    s = run(s, [
      [{ type: 'buzz', playerId: 'a' }, T0 + 1],
      [{ type: 'guess', playerId: 'a', text: 'fraise' }, T0 + 2],
      [{ type: 'guess', playerId: 'a', text: 'kiwi' }, T0 + 3],
    ]);
    expect([s.phase, s.stealTeam]).toEqual(['ff-steal', null]);
    s = reduce(s, { type: 'buzz', playerId: 'a' }, T0 + 4); // l’équipe en main ne peut pas voler
    expect(s.stealTeam).toBeNull();
    s = run(s, [[{ type: 'buzz', playerId: 'd' }, T0 + 5], [{ type: 'guess', playerId: 'd', text: 'framboise' }, T0 + 6]]);
    expect([s.phase, s.roundWinner, s.teamScores]).toEqual(['ff-round-end', 3, [0, 0, 0, 70]]);
  });

  it('à deux équipes, l’autre équipe vole directement ; vol raté = points à l’équipe en main', () => {
    const s = run(ff(2, { maxStrikes: 1 }), [
      [{ type: 'buzz', playerId: 'a' }, T0 + 1],
      [{ type: 'guess', playerId: 'a', text: 'fraise' }, T0 + 2],
      [{ type: 'guess', playerId: 'c', text: 'pomme' }, T0 + 3],
      [{ type: 'guess', playerId: 'b', text: 'kiwi' }, T0 + 4],
    ]);
    expect([s.roundWinner, s.teamScores]).toEqual([0, [50, 0]]);
  });

  it('le niveau fixe le nombre d’erreurs ; seule la dernière manche peut compter double', () => {
    const fresh = (difficulty: 'facile' | 'moyen' | 'difficile') => createFamilyState({ roomId: 'r', pin: '1', title: 'T', questions: qs, now: T0, settings: { teamCount: 2, difficulty } }).settings.maxStrikes;
    expect([fresh('facile'), fresh('moyen'), fresh('difficile')]).toEqual([4, 3, 2]);
    let s = ff(2, { difficulty: 'difficile', finalDouble: true });
    s = run(s, [[{ type: 'buzz', playerId: 'a' }, T0 + 1], [{ type: 'ff-reveal', index: 0 }, T0 + 2], [{ type: 'ff-reveal', index: 1 }, T0 + 3], [{ type: 'ff-reveal', index: 2 }, T0 + 4]]);
    expect(s.teamScores).toEqual([100, 0]); // somme des réponses trouvées
    s = run(s, [[{ type: 'next' }, T0 + 5], [{ type: 'ff-give-control', team: 1 }, T0 + 6], [{ type: 'ff-reveal', index: 0 }, T0 + 7]]);
    expect(toPublic(s).family?.multiplier).toBe(2);
    expect(toPublic(s).family?.pot).toBe(120); // 60 × 2 en finale
    s = reduce(s, { type: 'ff-reveal', index: 1 }, T0 + 8);
    expect(s.teamScores).toEqual([100, 200]); // 100 × 2
  });

  it('l’animateur valide à l’oral et donne des erreurs', () => {
    let s = run(ff(), [[{ type: 'buzz', playerId: 'b' }, T0 + 1], [{ type: 'ff-reveal', index: 0 }, T0 + 2], [{ type: 'ff-strike' }, T0 + 3]]);
    expect([s.control, s.strikes]).toEqual([1, 1]);
    s = run(s, [[{ type: 'ff-reveal', index: 1 }, T0 + 4], [{ type: 'ff-reveal', index: 2 }, T0 + 5]]);
    expect(s.phase).toBe('ff-round-end');
  });

  it('ne divulgue pas les réponses cachées', () => {
    const json = JSON.stringify(toPublic(reduce(ff(), { type: 'buzz', playerId: 'a' }, T0 + 1)));
    expect(json).not.toContain('Fraise');
    expect(json).toContain('Sondage s1');
  });
});

describe('vrai ou faux', () => {
  const tf = (id: string, correct: number): ClassicQuestion => ({ id, category: 'test', difficulty: 'moyen', type: 'true_false', prompt: `Affirmation ${id}`, choices: ['Vrai', 'Faux'], correct, review });
  it('moitié du temps, barème selon la rapidité', () => {
    let s = open(classic(['vrai-faux', 'vrai-faux'], {}, [tf('t1', 0), tf('t2', 1)]));
    expect(timeLimitMs(s)).toBe(10_000);
    s = run(s, [
      [{ type: 'answer', playerId: 'a', choice: 0, at: OPEN }, OPEN],
      [{ type: 'answer', playerId: 'b', choice: 1, at: OPEN + 5000 }, OPEN + 5000],
    ]);
    expect(s.phase).toBe('reveal');
    expect([s.players.a.score, s.players.b.score]).toEqual([1000, 0]);
  });
});

describe('qui suis-je ?', () => {
  const who = (id: string): ClassicQuestion => mcq(id, 2, { prompt: 'Qui suis-je ?', clues: ['Indice 1', 'Indice 2', 'Indice 3'] });

  function game(teamCount = 2) {
    const base = createClassicState({ roomId: 'r', pin: '123456', title: 'T', questions: [who('w1'), who('w2')], variants: ['qui-suis-je', 'qui-suis-je'], settings: { teamCount, format: 'qui-suis-je' }, now: T0 });
    let s = run(base, [join('a', 'Anas'), join('c', 'Chakib'), join('b', 'Bilal')]);
    if (teamCount) s = run(s, [[{ type: 'set-team', playerId: 'a', team: 0 }, T0], [{ type: 'set-team', playerId: 'c', team: 0 }, T0], [{ type: 'set-team', playerId: 'b', team: 1 }, T0]]);
    return open(reduce(s, { type: 'start' }, T0));
  }

  it('propositions cachées tant que personne n’a buzzé ; indices dévoilés toutes les 10 s', () => {
    let s = game();
    expect(timeLimitMs(s)).toBe(30_000);
    expect(toPublic(s).classic?.question?.choices).toEqual([]);
    expect(toPublic(s).classic?.question?.clues).toEqual(['Indice 1']);
    s = reduce(s, { type: 'tick' }, OPEN + 10_500);
    expect(toPublic(s).classic?.question?.clues).toHaveLength(2);
    s = reduce(s, { type: 'buzz', playerId: 'b', at: OPEN + 11_000 }, OPEN + 11_000);
    expect(toPublic(s).classic?.question?.choices).toHaveLength(4);
  });

  it('plus on buzze tôt, plus on gagne ; une erreur bloque toute l’équipe ; scores d’équipe additionnés', () => {
    let s = game();
    s = run(s, [
      [{ type: 'buzz', playerId: 'a', at: OPEN + 1000 }, OPEN + 1000],
      [{ type: 'answer', playerId: 'a', choice: 0, at: OPEN + 3000 }, OPEN + 3000],
    ]);
    expect(s.buzz.locked.sort()).toEqual(['a', 'c']);
    expect(reduce(s, { type: 'buzz', playerId: 'c' }, OPEN + 4000).buzz.current).toBeNull();
    s = run(s, [
      [{ type: 'tick' }, OPEN + 12_000],
      [{ type: 'buzz', playerId: 'b', at: OPEN + 18_000 }, OPEN + 18_000],
      [{ type: 'tick' }, OPEN + 21_000],
      [{ type: 'answer', playerId: 'b', choice: 2, at: OPEN + 21_000 }, OPEN + 21_000],
    ]);
    expect(s.phase).toBe('reveal');
    // Buzz pendant le 2e indice : 2/3 du barème, même si le 3e indice est sorti pendant la réponse.
    expect(s.players.b.score).toBe(667);
    expect(toPublic(s).teams.map(t => t.score)).toEqual([0, 667]);
  });

  it('chacun pour soi : une erreur ne bloque que le joueur', () => {
    let s = game(0);
    s = run(s, [
      [{ type: 'buzz', playerId: 'a', at: OPEN }, OPEN],
      [{ type: 'answer', playerId: 'a', choice: 0, at: OPEN + 1000 }, OPEN + 1000],
    ]);
    expect(s.buzz.locked).toEqual(['a']);
    s = run(s, [[{ type: 'buzz', playerId: 'c', at: OPEN + 2000 }, OPEN + 2000], [{ type: 'answer', playerId: 'c', choice: 2, at: OPEN + 3000 }, OPEN + 3000]]);
    expect(s.players.c.score).toBe(1000);
  });
});

describe('qui suis-je ? : indices au clic', () => {
  const who = (id: string): ClassicQuestion => mcq(id, 2, { prompt: 'Qui suis-je ?', clues: ['Indice 1', 'Indice 2', 'Indice 3'] });
  const game = (clueMode: 'auto' | 'manual') => {
    const base = createClassicState({ roomId: 'r', pin: '123456', title: 'T', questions: [who('w1')], variants: ['qui-suis-je'], settings: { format: 'qui-suis-je', clueMode }, now: T0 });
    return open(run(base, [join('a', 'Anas'), join('b', 'Bilal'), [{ type: 'start' }, T0]]));
  };

  it('automatique : « indice suivant » dévoile tout de suite et relance les 10 s', () => {
    let s = game('auto');
    s = reduce(s, { type: 'next-clue' }, OPEN + 2000);
    expect(toPublic(s).classic?.question?.clues).toHaveLength(2);
    expect(s.phaseEndsAt).toBe(OPEN + 2000 + 20_000);
    s = reduce(s, { type: 'tick' }, OPEN + 2000 + 9000);
    expect(s.clueStep).toBe(1);
    s = reduce(s, { type: 'tick' }, OPEN + 2000 + 10_500);
    expect(s.clueStep).toBe(2);
    // Buzz au 3e indice : un tiers du barème.
    s = run(s, [[{ type: 'buzz', playerId: 'a', at: OPEN + 13_000 }, OPEN + 13_000], [{ type: 'answer', playerId: 'a', choice: 2, at: OPEN + 14_000 }, OPEN + 14_000]]);
    expect(s.players.a.score).toBe(333);
  });

  it('au clic : pas de minuteur, les indices n’avancent qu’à la demande, jamais pendant une réponse', () => {
    let s = game('manual');
    expect(s.phaseEndsAt).toBeNull();
    s = reduce(s, { type: 'tick' }, OPEN + 60_000);
    expect(s.phase).toBe('open');
    expect(s.clueStep).toBe(0);
    s = reduce(s, { type: 'next-clue' }, OPEN + 61_000);
    expect(s.clueStep).toBe(1);
    s = reduce(s, { type: 'buzz', playerId: 'b', at: OPEN + 62_000 }, OPEN + 62_000);
    expect(reduce(s, { type: 'next-clue' }, OPEN + 63_000).clueStep).toBe(1);
    s = run(s, [[{ type: 'answer', playerId: 'b', choice: 0, at: OPEN + 64_000 }, OPEN + 64_000], [{ type: 'tick' }, OPEN + 200_000]]);
    expect(s.phase).toBe('open');
    s = run(s, [[{ type: 'buzz', playerId: 'a', at: OPEN + 201_000 }, OPEN + 201_000], [{ type: 'answer', playerId: 'a', choice: 2, at: OPEN + 202_000 }, OPEN + 202_000]]);
    expect(s.phase).toBe('reveal');
    expect(s.players.a.score).toBe(667);
  });
});
