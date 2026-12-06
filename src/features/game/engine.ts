/**
 * Moteur de jeu : fonctions pures, sans réseau ni horloge interne.
 * L'hôte (écran présentateur) détient l'état complet ; les téléphones ne reçoivent
 * que `toPublic(state)`, qui ne contient jamais une bonne réponse avant la révélation.
 */
import type { ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import { findAnswer, normalizeText } from './matching';
import { checkNickname, isAllowedAvatar } from './nickname';
import {
  DEFAULT_SETTINGS,
  type ClassicState,
  type FamilyState,
  type GameEvent,
  type GameState,
  type Player,
  type PublicState,
  type Settings,
  type TeamIndex,
} from './types';

export const INTRO_MS = 3000;
/** Tolérance réseau après la fin du minuteur. */
export const GRACE_MS = 500;
export const BASE_POINTS = 1000;
export const STREAK_STEP = 100;
export const STREAK_MAX_BONUS = 500;

interface CreateOptions {
  roomId: string;
  pin: string;
  title: string;
  settings?: Partial<Settings>;
  now: number;
}

function base(o: CreateOptions) {
  return {
    roomId: o.roomId,
    pin: o.pin,
    title: o.title,
    seq: 0,
    players: {} as Record<string, Player>,
    settings: { ...DEFAULT_SETTINGS, ...o.settings },
    phaseStartedAt: o.now,
    phaseEndsAt: null,
    pausedRemaining: null,
    pausedAt: null,
    index: 0,
  };
}

export function createClassicState(o: CreateOptions & { questions: ClassicQuestion[] }): ClassicState {
  return { ...base(o), mode: 'classic', phase: 'lobby', questions: o.questions, answers: {} };
}

export function createFamilyState(o: CreateOptions & { questions: SurveyQuestion[] }): FamilyState {
  return {
    ...base(o),
    mode: 'family-feud',
    phase: 'lobby',
    questions: o.questions,
    teamScores: [0, 0],
    revealed: [],
    earned: [],
    strikes: 0,
    control: null,
    buzzWinner: null,
    lastGuess: null,
    roundWinner: null,
    roundPoints: 0,
  };
}

export function activePlayers(state: GameState): Player[] {
  return Object.values(state.players).filter(p => !p.kicked);
}

export type JoinCheck = { ok: true; nickname: string } | { ok: false; reason: string };

/** Vérifie qu'un joueur peut entrer (utilisé aussi pour répondre au téléphone en mode démo). */
export function validateJoin(state: GameState, playerId: string, nickname: string): JoinCheck {
  const existing = state.players[playerId];
  if (existing?.kicked) return { ok: false, reason: 'Tu as été retiré de cette partie par l’animateur.' };
  const check = checkNickname(nickname);
  if (!check.ok) return check;
  const key = normalizeText(check.value);
  const taken = activePlayers(state).some(p => p.id !== playerId && normalizeText(p.nickname) === key);
  if (taken) return { ok: false, reason: 'Ce pseudo est déjà pris dans cette partie.' };
  if (!existing && activePlayers(state).length >= state.settings.maxPlayers) {
    return { ok: false, reason: 'La partie est complète.' };
  }
  return { ok: true, nickname: check.value };
}

function smallerTeam(state: GameState): TeamIndex {
  const counts = [0, 0];
  for (const p of activePlayers(state)) if (p.team !== null) counts[p.team]++;
  return counts[1] < counts[0] ? 1 : 0;
}

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);

/* --------------------------------- Réducteur --------------------------------- */

export function reduce<S extends GameState>(state: S, event: GameEvent, now: number): S {
  const next = reduceInner(state, event, now) as S;
  return next === state ? state : { ...next, seq: state.seq + 1 };
}

function reduceInner(state: GameState, e: GameEvent, now: number): GameState {
  switch (e.type) {
    case 'join': {
      const check = validateJoin(state, e.playerId, e.nickname);
      if (!check.ok) return state;
      const existing = state.players[e.playerId];
      const avatar = isAllowedAvatar(e.avatar) ? e.avatar : existing?.avatar ?? '🌙';
      const player: Player = existing
        ? { ...existing, nickname: check.nickname, avatar }
        : { id: e.playerId, nickname: check.nickname, avatar, team: smallerTeam(state), score: 0, streak: 0, joinedAt: e.at ?? now, kicked: false };
      return { ...state, players: { ...state.players, [player.id]: player } };
    }
    case 'kick': {
      const p = state.players[e.playerId];
      if (!p || p.kicked) return state;
      return { ...state, players: { ...state.players, [p.id]: { ...p, kicked: true } } };
    }
    case 'set-team': {
      const p = state.players[e.playerId];
      if (!p || p.team === e.team) return state;
      return { ...state, players: { ...state.players, [p.id]: { ...p, team: e.team } } };
    }
    case 'pause': {
      if (state.pausedAt !== null || state.phase === 'lobby' || state.phase === 'podium') return state;
      const pausedRemaining = state.phaseEndsAt === null ? null : Math.max(0, state.phaseEndsAt - now);
      return { ...state, pausedRemaining, pausedAt: now, phaseEndsAt: null };
    }
    case 'resume': {
      if (state.pausedAt === null) return state;
      const delta = now - state.pausedAt;
      const phaseEndsAt = state.pausedRemaining === null ? null : now + state.pausedRemaining;
      return { ...state, phaseEndsAt, phaseStartedAt: state.phaseStartedAt + delta, pausedRemaining: null, pausedAt: null };
    }
    case 'end': {
      if (state.phase === 'podium') return state;
      return { ...state, phase: 'podium', phaseStartedAt: now, phaseEndsAt: null, pausedRemaining: null, pausedAt: null } as GameState;
    }
  }
  // Pendant la pause (prière, imprévu), plus rien n'avance sauf la reprise.
  if (state.pausedAt !== null) return state;
  return state.mode === 'classic' ? reduceClassic(state, e, now) : reduceFamily(state, e, now);
}

/* ------------------------------ Quiz classique ------------------------------ */

function timeLimitMs(state: ClassicState): number {
  const q = state.questions[state.index];
  return (state.settings.timeLimit ?? q?.timeLimit ?? 20) * 1000;
}

function goIntro(state: ClassicState, index: number, now: number): ClassicState {
  return { ...state, phase: 'intro', index, answers: {}, phaseStartedAt: now, phaseEndsAt: now + INTRO_MS, pausedRemaining: null, pausedAt: null };
}

function goReveal(state: ClassicState, now: number): ClassicState {
  const players = { ...state.players };
  const answers = { ...state.answers };
  for (const p of Object.values(players)) {
    if (p.kicked) continue;
    const a = answers[p.id];
    if (a?.correct) {
      const streak = p.streak + 1;
      const bonus = Math.min((streak - 1) * STREAK_STEP, STREAK_MAX_BONUS);
      const points = a.points + bonus;
      answers[p.id] = { ...a, points };
      players[p.id] = { ...p, streak, score: p.score + points };
    } else {
      players[p.id] = { ...p, streak: 0 };
    }
  }
  return { ...state, phase: 'reveal', players, answers, phaseStartedAt: now, phaseEndsAt: null, pausedRemaining: null, pausedAt: null };
}

export function computePoints(elapsedMs: number, limitMs: number): number {
  const ratio = Math.min(Math.max(elapsedMs / limitMs, 0), 1);
  return Math.round(BASE_POINTS * (1 - ratio / 2));
}

function reduceClassic(state: ClassicState, e: GameEvent, now: number): ClassicState {
  switch (e.type) {
    case 'start':
      if (state.phase !== 'lobby' || state.questions.length === 0) return state;
      return goIntro(state, 0, now);
    case 'tick': {
      if (state.phaseEndsAt === null || now < state.phaseEndsAt) return state;
      if (state.phase === 'intro') return { ...state, phase: 'open', phaseStartedAt: now, phaseEndsAt: now + timeLimitMs(state) };
      if (state.phase === 'open') return goReveal(state, now);
      return state;
    }
    case 'answer': {
      if (state.phase !== 'open' || state.phaseEndsAt === null) return state;
      const p = state.players[e.playerId];
      if (!p || p.kicked || state.answers[p.id]) return state;
      const q = state.questions[state.index];
      if (!Number.isInteger(e.choice) || e.choice < 0 || e.choice >= q.choices.length) return state;
      const at = e.at ?? now;
      if (at > state.phaseEndsAt + GRACE_MS) return state;
      const correct = e.choice === q.correct;
      const points = correct ? computePoints(at - state.phaseStartedAt, timeLimitMs(state)) : 0;
      const answered = { ...state, answers: { ...state.answers, [p.id]: { choice: e.choice, at, correct, points } } };
      const everyone = activePlayers(answered).every(pl => answered.answers[pl.id]);
      return everyone ? goReveal(answered, now) : answered;
    }
    case 'reveal':
      return state.phase === 'open' ? goReveal(state, now) : state;
    case 'next': {
      if (state.phase === 'intro') return { ...state, phase: 'open', phaseStartedAt: now, phaseEndsAt: now + timeLimitMs(state) };
      if (state.phase === 'open') return goReveal(state, now);
      if (state.phase === 'reveal') return { ...state, phase: 'leaderboard', phaseStartedAt: now, phaseEndsAt: null };
      if (state.phase === 'leaderboard') {
        return state.index + 1 < state.questions.length
          ? goIntro(state, state.index + 1, now)
          : { ...state, phase: 'podium', phaseStartedAt: now, phaseEndsAt: null };
      }
      return state;
    }
  }
  return state;
}

/* ------------------------------ Famille en or ------------------------------ */

function startRound(state: FamilyState, index: number, now: number): FamilyState {
  const n = state.questions[index].answers.length;
  return {
    ...state,
    phase: 'ff-faceoff',
    index,
    revealed: Array(n).fill(false),
    earned: Array(n).fill(false),
    strikes: 0,
    control: null,
    buzzWinner: null,
    lastGuess: null,
    roundWinner: null,
    roundPoints: 0,
    phaseStartedAt: now,
    phaseEndsAt: null,
  };
}

function winRound(state: FamilyState, team: TeamIndex, now: number): FamilyState {
  const q = state.questions[state.index];
  const roundPoints = q.answers.reduce((sum, a, i) => sum + (state.earned[i] ? a.points : 0), 0);
  const teamScores: [number, number] = [...state.teamScores];
  teamScores[team] += roundPoints;
  return {
    ...state,
    phase: 'ff-round-end',
    roundWinner: team,
    roundPoints,
    teamScores,
    revealed: state.revealed.map(() => true),
    phaseStartedAt: now,
  };
}

/** Une bonne réponse (devinée au téléphone ou validée par l'animateur). */
function hit(state: FamilyState, index: number, playerId: string | null, text: string, now: number): FamilyState {
  const q = state.questions[state.index];
  const revealed = [...state.revealed];
  const earned = [...state.earned];
  revealed[index] = true;
  earned[index] = true;
  let players = state.players;
  if (playerId && players[playerId]) {
    const p = players[playerId];
    players = { ...players, [playerId]: { ...p, score: p.score + q.answers[index].points } };
  }
  const lastGuess = { playerId: playerId ?? '', text, result: 'hit' as const, index };
  let s: FamilyState = { ...state, revealed, earned, players, lastGuess };
  const actorTeam = playerId ? players[playerId]?.team ?? null : null;

  if (state.phase === 'ff-faceoff') {
    const team = actorTeam ?? (state.buzzWinner ? state.players[state.buzzWinner]?.team : null) ?? 0;
    s = { ...s, control: team, phase: 'ff-play', phaseStartedAt: now };
    return revealed.every(Boolean) ? winRound(s, team, now) : s;
  }
  if (state.phase === 'ff-play' && state.control !== null) {
    return revealed.every(Boolean) ? winRound(s, state.control, now) : s;
  }
  if (state.phase === 'ff-steal' && state.control !== null) {
    return winRound(s, other(state.control), now);
  }
  return s;
}

/** Une mauvaise réponse (ou une erreur donnée par l'animateur). */
function miss(state: FamilyState, playerId: string | null, text: string, now: number): FamilyState {
  const lastGuess = { playerId: playerId ?? '', text, result: 'miss' as const, index: -1 };
  if (state.phase === 'ff-faceoff') {
    const buzzerTeam = state.buzzWinner ? state.players[state.buzzWinner]?.team ?? null : null;
    if (buzzerTeam === null) return state;
    return { ...state, lastGuess, control: other(buzzerTeam), phase: 'ff-play', phaseStartedAt: now };
  }
  if (state.phase === 'ff-play') {
    const strikes = state.strikes + 1;
    const max = state.settings.maxStrikes;
    const s = { ...state, lastGuess, strikes };
    return max > 0 && strikes >= max ? { ...s, phase: 'ff-steal', phaseStartedAt: now } : s;
  }
  if (state.phase === 'ff-steal' && state.control !== null) {
    return winRound({ ...state, lastGuess }, state.control, now);
  }
  return state;
}

function canGuess(state: FamilyState, player: Player): boolean {
  if (player.kicked || player.team === null) return false;
  if (state.phase === 'ff-faceoff') return state.buzzWinner === player.id;
  if (state.phase === 'ff-play') return player.team === state.control;
  if (state.phase === 'ff-steal') return state.control !== null && player.team === other(state.control);
  return false;
}

function reduceFamily(state: FamilyState, e: GameEvent, now: number): FamilyState {
  switch (e.type) {
    case 'start':
      if (state.phase !== 'lobby' || state.questions.length === 0) return state;
      return startRound(state, 0, now);
    case 'buzz': {
      if (state.phase !== 'ff-faceoff' || state.buzzWinner) return state;
      const p = state.players[e.playerId];
      if (!p || p.kicked || p.team === null) return state;
      return { ...state, buzzWinner: p.id };
    }
    case 'guess': {
      const p = state.players[e.playerId];
      const text = e.text.trim().slice(0, 60);
      if (!p || !text || !canGuess(state, p)) return state;
      const index = findAnswer(text, state.questions[state.index].answers, state.revealed);
      return index >= 0 ? hit(state, index, p.id, text, now) : miss(state, p.id, text, now);
    }
    case 'ff-reveal': {
      const q = state.questions[state.index];
      if (!q || e.index < 0 || e.index >= q.answers.length || state.revealed[e.index]) return state;
      if (state.phase === 'ff-round-end') {
        const revealed = [...state.revealed];
        revealed[e.index] = true;
        return { ...state, revealed };
      }
      if (!['ff-faceoff', 'ff-play', 'ff-steal'].includes(state.phase)) return state;
      if (state.phase === 'ff-faceoff' && !state.buzzWinner) return state;
      const actor = state.phase === 'ff-faceoff' ? state.buzzWinner : null;
      return hit(state, e.index, actor, q.answers[e.index].text, now);
    }
    case 'ff-strike':
      return miss(state, null, '', now);
    case 'ff-give-control':
      if (state.phase !== 'ff-faceoff' && state.phase !== 'ff-play') return state;
      return { ...state, control: e.team, phase: 'ff-play', phaseStartedAt: now };
    case 'next':
      if (state.phase !== 'ff-round-end') return state;
      return state.index + 1 < state.questions.length ? startRound(state, state.index + 1, now) : { ...state, phase: 'podium', phaseStartedAt: now };
  }
  return state;
}

/* -------------------------------- Vue publique -------------------------------- */

export function toPublic(state: GameState): PublicState {
  const players = Object.values(state.players)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map(p => ({ id: p.id, nickname: p.nickname, avatar: p.avatar, team: p.team, score: p.score, kicked: p.kicked }));
  const common = {
    v: 1 as const,
    seq: state.seq,
    roomId: state.roomId,
    pin: state.pin,
    title: state.title,
    mode: state.mode,
    phase: state.phase,
    phaseEndsAt: state.phaseEndsAt,
    pausedRemaining: state.pausedRemaining,
    paused: state.pausedAt !== null,
    players,
    settings: { teamNames: state.settings.teamNames, maxStrikes: state.settings.maxStrikes },
  };

  if (state.mode === 'classic') {
    const q = state.questions[state.index];
    const inQuestion = ['intro', 'open', 'reveal', 'leaderboard'].includes(state.phase);
    const showChoices = state.phase !== 'intro';
    const revealing = state.phase === 'reveal' || state.phase === 'leaderboard';
    const answeredIds = Object.keys(state.answers);
    return {
      ...common,
      classic: {
        index: state.index,
        total: state.questions.length,
        question: inQuestion && q ? { prompt: q.prompt, choices: showChoices ? q.choices : [], type: q.type, timeLimitMs: timeLimitMs(state) } : null,
        answeredCount: answeredIds.length,
        answeredIds,
        reveal:
          revealing && q
            ? {
                correct: q.correct,
                counts: q.choices.map((_, i) => Object.values(state.answers).filter(a => a.choice === i).length),
                explanation: q.explanation,
                source: q.source,
                hadith: q.hadith ? { textFr: q.hadith.textFr, textAr: q.hadith.textAr, translation: q.hadith.translation } : undefined,
                results: Object.fromEntries(Object.entries(state.answers).map(([id, a]) => [id, { correct: a.correct, points: a.points, choice: a.choice }])),
              }
            : null,
      },
    };
  }

  const q = state.questions[state.index];
  const inRound = state.phase !== 'lobby' && state.phase !== 'podium';
  return {
    ...common,
    family: {
      index: state.index,
      total: state.questions.length,
      prompt: inRound && q ? q.prompt : null,
      slots: inRound && q ? q.answers.map((a, i) => ({ text: state.revealed[i] ? a.text : null, points: state.revealed[i] ? a.points : null, earned: !!state.earned[i] })) : [],
      strikes: state.strikes,
      maxStrikes: state.settings.maxStrikes,
      control: state.control,
      teams: [
        { name: state.settings.teamNames[0], score: state.teamScores[0] },
        { name: state.settings.teamNames[1], score: state.teamScores[1] },
      ],
      buzzWinner: state.buzzWinner,
      lastGuess: state.lastGuess ? { playerId: state.lastGuess.playerId, text: state.lastGuess.text, result: state.lastGuess.result } : null,
      roundWinner: state.roundWinner,
      roundPoints: state.roundPoints,
    },
  };
}

/** Temps restant affichable (ms), en tenant compte de la pause. */
export function remainingMs(pub: Pick<PublicState, 'phaseEndsAt' | 'pausedRemaining' | 'paused'>, now: number): number | null {
  if (pub.paused) return pub.pausedRemaining;
  if (pub.phaseEndsAt === null) return null;
  return Math.max(0, pub.phaseEndsAt - now);
}

/** Classement par score décroissant (joueurs actifs). */
export function ranking(players: PublicState['players']) {
  return players.filter(p => !p.kicked).sort((a, b) => b.score - a.score);
}
