/**
 * Moteur de jeu : fonctions pures, sans réseau ni horloge interne.
 * L'écran de la salle détient l'état complet ; les téléphones ne reçoivent
 * que `toPublic(state)`, qui ne contient jamais une bonne réponse avant la révélation.
 */
import type { ClassicQuestion, SurveyQuestion } from '@/features/content/types';
import { findAnswer, normalizeText } from './matching';
import { checkNickname, DEFAULT_AVATAR, isAllowedAvatar } from './nickname';
import {
  DEFAULT_SETTINGS,
  DEFAULT_TEAM_NAMES,
  DIFFICULTY_RULES,
  MAX_TEAMS,
  type ClassicState,
  type FamilyState,
  type GameEvent,
  type GameState,
  type Player,
  type PublicState,
  type Settings,
  type Variant,
} from './types';

export const INTRO_MS = 3000;
/** Tolérance réseau après la fin du minuteur. */
export const GRACE_MS = 500;
/** Duel de buzzers : temps laissé à celui qui a buzzé pour choisir sa réponse. */
export const BUZZ_ANSWER_MS = 8000;
export const RAPID_FACTOR = 0.4;
export const RAPID_BONUS = 1.5;
/** Vrai ou faux : moitié du temps d'une question classique (8 s au moins). */
export const TRUE_FALSE_FACTOR = 0.5;
/** Qui suis-je ? : un nouvel indice toutes les 10 secondes. */
export const WHO_CLUE_MS = 10_000;

/** Complète et borne les réglages (2 à 8 équipes en Famille en or, 0 ou 2 à 8 en quiz). */
export function normalizeSettings(mode: 'classic' | 'family-feud', partial: Partial<Settings> = {}): Settings {
  const s = { ...DEFAULT_SETTINGS, ...partial };
  let teamCount = Math.round(s.teamCount || 0);
  if (mode === 'family-feud') teamCount = Math.min(Math.max(teamCount || 2, 2), MAX_TEAMS);
  else teamCount = teamCount < 2 ? 0 : Math.min(teamCount, MAX_TEAMS);
  const teamNames = Array.from({ length: teamCount }, (_, i) => (s.teamNames?.[i] ?? '').trim().slice(0, 24) || DEFAULT_TEAM_NAMES[i]);
  const maxStrikes = partial.maxStrikes ?? DIFFICULTY_RULES[s.difficulty].strikes;
  const clueMode = s.clueMode === 'manual' ? 'manual' : 'auto';
  return { ...s, teamCount, teamNames, clueMode, maxStrikes: Math.min(Math.max(Math.round(maxStrikes), 0), 10) };
}

interface CreateOptions {
  roomId: string;
  pin: string;
  title: string;
  settings?: Partial<Settings>;
  now: number;
}

function base(o: CreateOptions, mode: 'classic' | 'family-feud') {
  return {
    roomId: o.roomId,
    pin: o.pin,
    title: o.title,
    seq: 0,
    players: {} as Record<string, Player>,
    settings: normalizeSettings(mode, o.settings),
    phaseStartedAt: o.now,
    phaseEndsAt: null,
    pausedRemaining: null,
    pausedAt: null,
    index: 0,
  };
}

export function createClassicState(o: CreateOptions & { questions: ClassicQuestion[]; variants?: Variant[] }): ClassicState {
  const variants = o.questions.map((q, i) => {
    const v = o.variants?.[i] ?? 'standard';
    return v === 'indices' && !q.clues?.length ? 'standard' : v;
  });
  return { ...base(o, 'classic'), mode: 'classic', phase: 'lobby', questions: o.questions, variants, answers: {}, buzz: { current: null, deadline: null, locked: [] }, clueStep: 0 };
}

export function createFamilyState(o: CreateOptions & { questions: SurveyQuestion[] }): FamilyState {
  const b = base(o, 'family-feud');
  return {
    ...b,
    mode: 'family-feud',
    phase: 'lobby',
    questions: o.questions,
    teamScores: Array(b.settings.teamCount).fill(0),
    revealed: [],
    earned: [],
    strikes: 0,
    control: null,
    buzzWinner: null,
    faceoffTried: [],
    stealTeam: null,
    buzzOpen: false,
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
  if (!existing && activePlayers(state).length >= state.settings.maxPlayers) return { ok: false, reason: 'La partie est complète.' };
  return { ok: true, nickname: check.value };
}

function smallestTeam(state: GameState): number | null {
  const n = state.settings.teamCount;
  if (n < 2) return null;
  const counts = Array(n).fill(0);
  for (const p of activePlayers(state)) if (p.team !== null && p.team < n) counts[p.team]++;
  return counts.indexOf(Math.min(...counts));
}

/** Équipes qui comptent au moins un joueur (toutes si personne n'est inscrit : partie animée à l'oral). */
export function activeTeams(state: GameState): number[] {
  const n = state.settings.teamCount;
  const withPlayers = new Set(activePlayers(state).map(p => p.team).filter((t): t is number => t !== null && t < n));
  const all = Array.from({ length: n }, (_, i) => i);
  return withPlayers.size ? all.filter(t => withPlayers.has(t)) : all;
}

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
      const avatar = isAllowedAvatar(e.avatar) ? e.avatar : (existing?.avatar ?? DEFAULT_AVATAR);
      const player: Player = existing
        ? { ...existing, nickname: check.nickname, avatar }
        : { id: e.playerId, nickname: check.nickname, avatar, team: smallestTeam(state), score: 0, joinedAt: e.at ?? now, kicked: false, eliminated: false };
      return { ...state, players: { ...state.players, [player.id]: player } };
    }
    case 'kick': {
      const p = state.players[e.playerId];
      if (!p || p.kicked) return state;
      return { ...state, players: { ...state.players, [p.id]: { ...p, kicked: true } } };
    }
    case 'set-team': {
      const p = state.players[e.playerId];
      if (!p || p.team === e.team || e.team < 0 || e.team >= state.settings.teamCount) return state;
      return { ...state, players: { ...state.players, [p.id]: { ...p, team: e.team } } };
    }
    case 'pause': {
      if (state.pausedAt !== null || state.phase === 'lobby' || state.phase === 'podium') return state;
      const pausedRemaining = state.phaseEndsAt === null ? null : Math.max(0, state.phaseEndsAt - now);
      let s: GameState = { ...state, pausedRemaining, pausedAt: now, phaseEndsAt: null };
      if (s.mode === 'classic' && s.buzz.deadline !== null) s = { ...s, buzz: { ...s.buzz, deadline: s.buzz.deadline - now } };
      return s;
    }
    case 'resume': {
      if (state.pausedAt === null) return state;
      const delta = now - state.pausedAt;
      const phaseEndsAt = state.pausedRemaining === null ? null : now + state.pausedRemaining;
      let s: GameState = { ...state, phaseEndsAt, phaseStartedAt: state.phaseStartedAt + delta, pausedRemaining: null, pausedAt: null };
      if (s.mode === 'classic' && s.buzz.deadline !== null) s = { ...s, buzz: { ...s.buzz, deadline: now + s.buzz.deadline } };
      return s;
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

export function basePoints(state: GameState): number {
  return DIFFICULTY_RULES[state.settings.difficulty].base;
}

export function timeLimitMs(state: ClassicState, index = state.index): number {
  const seconds = state.settings.timeLimit ?? DIFFICULTY_RULES[state.settings.difficulty].seconds;
  const variant = state.variants[index] ?? 'standard';
  if (variant === 'rapide') return Math.max(6, Math.round(seconds * RAPID_FACTOR)) * 1000;
  if (variant === 'indices') return Math.max(seconds, 24) * 1000;
  if (variant === 'vrai-faux') return Math.max(8, Math.round(seconds * TRUE_FALSE_FACTOR)) * 1000;
  if (variant === 'qui-suis-je') return Math.max(1, state.questions[index]?.clues?.length ?? 3) * WHO_CLUE_MS;
  return seconds * 1000;
}

const hasClues = (v: Variant | undefined) => v === 'indices' || v === 'qui-suis-je';
/** Variantes où l'on buzze avant de répondre. */
export const isBuzzVariant = (v: Variant | undefined) => v === 'buzzer' || v === 'qui-suis-je';

function clueCount(state: ClassicState): number {
  return hasClues(state.variants[state.index]) ? (state.questions[state.index]?.clues?.length ?? 0) : 0;
}

/** Qui suis-je ? avec indices « au clic » : seul l'animateur fait avancer les indices, sans minuteur. */
const manualClues = (state: ClassicState) => state.variants[state.index] === 'qui-suis-je' && state.settings.clueMode === 'manual';

function clueStepAt(state: ClassicState, at: number): number {
  const n = clueCount(state);
  if (!n) return 0;
  if (manualClues(state)) return state.clueStep;
  const step = timeLimitMs(state) / n;
  return Math.min(n - 1, Math.max(0, Math.floor((at - state.phaseStartedAt) / step)));
}

/** Points selon la rapidité : la moitié du barème pour une réponse donnée à la dernière seconde. */
export function computePoints(elapsedMs: number, limitMs: number, base = 1000): number {
  const ratio = Math.min(Math.max(elapsedMs / limitMs, 0), 1);
  return Math.round(base * (1 - ratio / 2));
}

/** Points d'une bonne réponse (avant le bonus de série), selon la variante. */
export function pointsFor(state: ClassicState, at: number): number {
  const b = basePoints(state);
  const variant = state.variants[state.index];
  if (variant === 'buzzer') return b;
  if (variant === 'indices' || variant === 'qui-suis-je') {
    const n = clueCount(state);
    // Qui suis-je ? : les points sont fixés au moment du buzz.
    const when = variant === 'qui-suis-je' && state.buzz.at != null ? state.buzz.at : at;
    return Math.round((b * (n - clueStepAt(state, when))) / n);
  }
  const p = computePoints(at - state.phaseStartedAt, timeLimitMs(state), b);
  return variant === 'rapide' ? Math.round(p * RAPID_BONUS) : p;
}

const eligible = (state: ClassicState, p: Player | undefined): p is Player => !!p && !p.kicked && !p.eliminated;

function goIntro(state: ClassicState, index: number, now: number): ClassicState {
  return { ...state, phase: 'intro', index, answers: {}, buzz: { current: null, deadline: null, at: null, locked: [] }, clueStep: 0, phaseStartedAt: now, phaseEndsAt: now + INTRO_MS, pausedRemaining: null, pausedAt: null };
}

function goOpen(state: ClassicState, now: number): ClassicState {
  return { ...state, phase: 'open', phaseStartedAt: now, phaseEndsAt: manualClues(state) ? null : now + timeLimitMs(state), clueStep: 0 };
}

function goReveal(state: ClassicState, now: number): ClassicState {
  const players = { ...state.players };
  const contenders = Object.values(players).filter(p => !p.kicked && !p.eliminated);
  const anyCorrect = contenders.some(p => state.answers[p.id]?.correct);
  for (const p of contenders) {
    const a = state.answers[p.id];
    if (a?.correct) players[p.id] = { ...p, score: p.score + a.points };
    // Mort subite : on élimine les mauvaises réponses, sauf si personne n'a trouvé.
    else if (state.settings.format === 'mort-subite' && anyCorrect) players[p.id] = { ...p, eliminated: true };
  }
  return { ...state, phase: 'reveal', players, buzz: { ...state.buzz, current: null, deadline: null }, phaseStartedAt: now, phaseEndsAt: null, pausedRemaining: null, pausedAt: null };
}

function survivors(state: ClassicState): Player[] {
  return activePlayers(state).filter(p => !p.eliminated);
}

function everyoneDone(state: ClassicState): boolean {
  const list = activePlayers(state).filter(p => !p.eliminated);
  if (isBuzzVariant(state.variants[state.index])) return list.length > 0 && list.every(p => state.buzz.locked.includes(p.id));
  return list.length > 0 && list.every(p => state.answers[p.id]);
}

/** Après une erreur au buzzer : le joueur ne peut plus buzzer ; en « Qui suis-je ? » par équipes, toute son équipe. */
function lockAfterMiss(state: ClassicState, playerId: string): string[] {
  const team = state.players[playerId]?.team;
  const teamGame = state.variants[state.index] === 'qui-suis-je' && state.settings.teamCount > 0 && team !== null && team !== undefined;
  const ids = teamGame ? activePlayers(state).filter(p => p.team === team).map(p => p.id) : [playerId];
  return [...new Set([...state.buzz.locked, playerId, ...ids])];
}

function reduceClassic(state: ClassicState, e: GameEvent, now: number): ClassicState {
  const variant = state.variants[state.index];
  switch (e.type) {
    case 'start':
      if (state.phase !== 'lobby' || state.questions.length === 0) return state;
      return goIntro(state, 0, now);
    case 'tick': {
      if (state.phase === 'intro' && state.phaseEndsAt !== null && now >= state.phaseEndsAt) return goOpen(state, now);
      if (state.phase !== 'open') return state;
      let s = state;
      if (hasClues(variant) && !manualClues(s)) {
        const step = clueStepAt(s, now);
        if (step !== s.clueStep) s = { ...s, clueStep: step };
      }
      if (isBuzzVariant(variant) && s.buzz.current && s.buzz.deadline !== null && now >= s.buzz.deadline) {
        const id = s.buzz.current;
        s = { ...s, answers: { ...s.answers, [id]: { choice: -1, at: now, correct: false, points: 0 } }, buzz: { current: null, deadline: null, at: null, locked: lockAfterMiss(s, id) } };
        if (everyoneDone(s)) return goReveal(s, now);
      }
      if (s.phaseEndsAt !== null && now >= s.phaseEndsAt && !s.buzz.current) return goReveal(s, now);
      return s;
    }
    case 'buzz': {
      if (state.phase !== 'open' || !isBuzzVariant(variant) || state.buzz.current) return state;
      const p = state.players[e.playerId];
      if (!eligible(state, p) || state.buzz.locked.includes(p.id)) return state;
      const deadline = now + BUZZ_ANSWER_MS;
      return { ...state, buzz: { ...state.buzz, current: p.id, deadline, at: e.at ?? now }, phaseEndsAt: state.phaseEndsAt === null ? null : Math.max(state.phaseEndsAt, deadline) };
    }
    case 'next-clue': {
      // L'animateur dévoile l'indice suivant sans attendre (pas pendant qu'un joueur répond).
      const n = clueCount(state);
      if (state.phase !== 'open' || !n || state.buzz.current || state.clueStep >= n - 1) return state;
      const step = state.clueStep + 1;
      if (manualClues(state)) return { ...state, clueStep: step };
      // Mode automatique : on avance l'horloge des indices, le prochain arrive 10 s plus tard.
      const limit = timeLimitMs(state);
      const phaseStartedAt = now - (step * limit) / n;
      return { ...state, clueStep: step, phaseStartedAt, phaseEndsAt: phaseStartedAt + limit };
    }
    case 'answer': {
      if (state.phase !== 'open') return state;
      const p = state.players[e.playerId];
      if (!eligible(state, p)) return state;
      const q = state.questions[state.index];
      if (!Number.isInteger(e.choice) || e.choice < 0 || e.choice >= q.choices.length) return state;
      const at = e.at ?? now;
      const correct = e.choice === q.correct;
      if (isBuzzVariant(variant)) {
        if (state.buzz.current !== p.id) return state;
        const answers = { ...state.answers, [p.id]: { choice: e.choice, at, ms: Math.max(0, (state.buzz.at ?? at) - state.phaseStartedAt), correct, points: correct ? pointsFor(state, at) : 0 } };
        if (correct) return goReveal({ ...state, answers }, now);
        const s = { ...state, answers, buzz: { current: null, deadline: null, at: null, locked: lockAfterMiss(state, p.id) } };
        return everyoneDone(s) ? goReveal(s, now) : s;
      }
      if (state.answers[p.id] || state.phaseEndsAt === null || at > state.phaseEndsAt + GRACE_MS) return state;
      const answered = { ...state, answers: { ...state.answers, [p.id]: { choice: e.choice, at, ms: Math.max(0, at - state.phaseStartedAt), correct, points: correct ? pointsFor(state, at) : 0 } } };
      return everyoneDone(answered) ? goReveal(answered, now) : answered;
    }
    case 'reveal':
      return state.phase === 'open' ? goReveal(state, now) : state;
    case 'next': {
      if (state.phase === 'intro') return goOpen(state, now);
      if (state.phase === 'open') return goReveal(state, now);
      if (state.phase === 'reveal') return { ...state, phase: 'leaderboard', phaseStartedAt: now, phaseEndsAt: null };
      if (state.phase === 'leaderboard') {
        const suddenDeathOver = state.settings.format === 'mort-subite' && activePlayers(state).length >= 2 && survivors(state).length <= 1;
        return state.index + 1 < state.questions.length && !suddenDeathOver
          ? goIntro(state, state.index + 1, now)
          : { ...state, phase: 'podium', phaseStartedAt: now, phaseEndsAt: null };
      }
      return state;
    }
  }
  return state;
}

/* ------------------------------ Famille en or ------------------------------ */

export function roundMultiplier(state: FamilyState, index = state.index): number {
  const last = index === state.questions.length - 1 && state.questions.length > 1;
  return state.settings.finalDouble && last ? 2 : 1;
}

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
    faceoffTried: [],
    stealTeam: null,
    buzzOpen: false,
    lastGuess: null,
    roundWinner: null,
    roundPoints: 0,
    phaseStartedAt: now,
    phaseEndsAt: null,
  };
}

function winRound(state: FamilyState, team: number, now: number): FamilyState {
  const q = state.questions[state.index];
  const raw = q.answers.reduce((sum, a, i) => sum + (state.earned[i] ? a.points : 0), 0);
  const roundPoints = raw * roundMultiplier(state);
  const teamScores = [...state.teamScores];
  teamScores[team] += roundPoints;
  return { ...state, phase: 'ff-round-end', roundWinner: team, roundPoints, teamScores, revealed: state.revealed.map(() => true), buzzWinner: null, buzzOpen: false, phaseStartedAt: now };
}

/** Fin du face-à-face sans bonne réponse : la main va à la seule équipe restante, sinon les buzzers se rouvrent. */
function afterFaceoffMiss(state: FamilyState, team: number, now: number): FamilyState {
  const tried = state.faceoffTried.includes(team) ? state.faceoffTried : [...state.faceoffTried, team];
  const remaining = activeTeams(state).filter(t => !tried.includes(t));
  if (remaining.length === 1) return { ...state, faceoffTried: tried, buzzWinner: null, buzzOpen: false, control: remaining[0], phase: 'ff-play', phaseStartedAt: now };
  if (remaining.length === 0) return { ...state, faceoffTried: tried, buzzWinner: null, buzzOpen: false, control: tried[0], phase: 'ff-play', phaseStartedAt: now };
  return { ...state, faceoffTried: tried, buzzWinner: null, buzzOpen: true };
}

function enterSteal(state: FamilyState, now: number): FamilyState {
  const others = activeTeams(state).filter(t => t !== state.control);
  // Deux équipes : l'autre vole directement. Plus de deux : la première qui buzze tente le vol.
  return { ...state, phase: 'ff-steal', stealTeam: others.length === 1 ? others[0] : null, buzzWinner: null, buzzOpen: others.length > 1, phaseStartedAt: now };
}

function hit(state: FamilyState, index: number, playerId: string | null, text: string, now: number): FamilyState {
  const revealed = [...state.revealed];
  const earned = [...state.earned];
  revealed[index] = true;
  earned[index] = true;
  const players = state.players;
  const s: FamilyState = { ...state, revealed, earned, lastGuess: { playerId: playerId ?? '', text, result: 'hit', index } };
  if (state.phase === 'ff-faceoff') {
    const team = (playerId ? players[playerId]?.team : null) ?? (state.buzzWinner ? state.players[state.buzzWinner]?.team : null) ?? 0;
    const played = { ...s, control: team, buzzWinner: null, buzzOpen: false, phase: 'ff-play' as const, phaseStartedAt: now };
    return revealed.every(Boolean) ? winRound(played, team, now) : played;
  }
  if (state.phase === 'ff-play' && state.control !== null) return revealed.every(Boolean) ? winRound(s, state.control, now) : s;
  if (state.phase === 'ff-steal' && state.stealTeam !== null) return winRound(s, state.stealTeam, now);
  return s;
}

function miss(state: FamilyState, playerId: string | null, text: string, now: number): FamilyState {
  const lastGuess = { playerId: playerId ?? '', text, result: 'miss' as const, index: -1 };
  if (state.phase === 'ff-faceoff') {
    const team = state.buzzWinner ? (state.players[state.buzzWinner]?.team ?? null) : null;
    if (team === null) return state;
    return afterFaceoffMiss({ ...state, lastGuess }, team, now);
  }
  if (state.phase === 'ff-play') {
    const strikes = state.strikes + 1;
    const s = { ...state, lastGuess, strikes };
    return state.settings.maxStrikes > 0 && strikes >= state.settings.maxStrikes ? enterSteal(s, now) : s;
  }
  if (state.phase === 'ff-steal' && state.stealTeam !== null && state.control !== null) return winRound({ ...state, lastGuess }, state.control, now);
  return state;
}

function canGuess(state: FamilyState, player: Player): boolean {
  if (player.kicked || player.team === null) return false;
  if (state.phase === 'ff-faceoff') return state.buzzWinner === player.id;
  if (state.phase === 'ff-play') return player.team === state.control;
  if (state.phase === 'ff-steal') {
    if (state.stealTeam === null || player.team !== state.stealTeam) return false;
    return state.buzzWinner === null || state.buzzWinner === player.id;
  }
  return false;
}

function reduceFamily(state: FamilyState, e: GameEvent, now: number): FamilyState {
  switch (e.type) {
    case 'start':
      if (state.phase !== 'lobby' || state.questions.length === 0) return state;
      return startRound(state, 0, now);
    case 'buzz': {
      const p = state.players[e.playerId];
      if (!p || p.kicked || p.team === null || state.buzzWinner || !state.buzzOpen) return state;
      if (state.phase === 'ff-faceoff' && !state.faceoffTried.includes(p.team)) return { ...state, buzzWinner: p.id, buzzOpen: false };
      if (state.phase === 'ff-steal' && state.stealTeam === null && p.team !== state.control) return { ...state, buzzWinner: p.id, stealTeam: p.team, buzzOpen: false };
      return state;
    }
    case 'ff-open-buzzers':
      if (state.phase !== 'ff-faceoff' || state.buzzOpen || state.buzzWinner) return state;
      return { ...state, buzzOpen: true };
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
      if (state.phase === 'ff-faceoff' && !state.buzzWinner) return state;
      if (state.phase === 'ff-steal' && state.stealTeam === null) return state;
      if (!['ff-faceoff', 'ff-play', 'ff-steal'].includes(state.phase)) return state;
      return hit(state, e.index, state.buzzWinner, q.answers[e.index].text, now);
    }
    case 'ff-strike':
      return miss(state, null, '', now);
    case 'ff-give-control':
      if ((state.phase !== 'ff-faceoff' && state.phase !== 'ff-play') || e.team < 0 || e.team >= state.settings.teamCount) return state;
      return { ...state, control: e.team, buzzWinner: null, buzzOpen: false, phase: 'ff-play', phaseStartedAt: now };
    case 'next':
      if (state.phase !== 'ff-round-end') return state;
      return state.index + 1 < state.questions.length ? startRound(state, state.index + 1, now) : { ...state, phase: 'podium', phaseStartedAt: now };
  }
  return state;
}

/* -------------------------------- Vue publique -------------------------------- */

export function teamTotals(state: GameState): number[] {
  if (state.mode === 'family-feud') return state.teamScores;
  // Quiz : moyenne par joueur, pour qu'une équipe nombreuse ne soit pas avantagée.
  // Qui suis-je ? : un seul joueur répond pour son équipe, donc on additionne.
  const add = state.settings.format === 'qui-suis-je';
  const sums = Array(state.settings.teamCount).fill(0);
  const counts = Array(state.settings.teamCount).fill(0);
  for (const p of activePlayers(state)) {
    if (p.team === null || p.team >= sums.length) continue;
    sums[p.team] += p.score;
    counts[p.team] += 1;
  }
  return sums.map((sum, i) => (add ? sum : counts[i] ? Math.round(sum / counts[i]) : 0));
}

export function toPublic(state: GameState): PublicState {
  const players = Object.values(state.players)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map(p => ({ id: p.id, nickname: p.nickname, avatar: p.avatar, team: p.team, score: p.score, kicked: p.kicked, eliminated: p.eliminated }));
  const totals = teamTotals(state);
  const teams = state.settings.teamNames.map((name, i) => ({ name, score: totals[i] ?? 0, members: players.filter(p => !p.kicked && p.team === i).length }));
  const common = {
    v: 2 as const,
    seq: state.seq,
    roomId: state.roomId,
    pin: state.pin,
    title: state.title,
    mode: state.mode,
    phase: state.phase,
    phaseEndsAt: state.phaseEndsAt,
    pausedRemaining: state.pausedRemaining,
    paused: state.pausedAt !== null,
    difficulty: state.settings.difficulty,
    format: state.settings.format,
    players,
    teams,
  };

  if (state.mode === 'classic') {
    const q = state.questions[state.index];
    const variant = state.variants[state.index] ?? 'standard';
    const inQuestion = ['intro', 'open', 'reveal', 'leaderboard'].includes(state.phase);
    const revealing = state.phase === 'reveal' || state.phase === 'leaderboard';
    const withClues = variant === 'indices' || variant === 'qui-suis-je';
    const clues = withClues && q?.clues ? (revealing ? q.clues : state.phase === 'open' ? q.clues.slice(0, state.clueStep + 1) : []) : [];
    // Qui suis-je ? : les propositions ne sont montrées qu'à celui qui a buzzé, puis à la révélation.
    const hideChoices = state.phase === 'intro' || (variant === 'qui-suis-je' && state.phase === 'open' && !state.buzz.current);
    const answeredIds = Object.keys(state.answers);
    return {
      ...common,
      classic: {
        index: state.index,
        total: state.questions.length,
        variant,
        question: inQuestion && q ? { prompt: q.prompt, choices: hideChoices ? [] : q.choices, type: q.type, timeLimitMs: timeLimitMs(state), clues, clueCount: withClues ? (q.clues?.length ?? 0) : 0 } : null,
        answeredCount: answeredIds.length,
        answeredIds,
        buzz: state.buzz,
        reveal:
          revealing && q
            ? {
                correct: q.correct,
                counts: q.choices.map((_, i) => Object.values(state.answers).filter(a => a.choice === i).length),
                explanation: q.explanation,
                source: q.source,
                hadith: q.hadith ? { textFr: q.hadith.textFr, textAr: q.hadith.textAr, translation: q.hadith.translation } : undefined,
                results: Object.fromEntries(Object.entries(state.answers).map(([id, a]) => [id, { correct: a.correct, points: a.points, choice: a.choice, ms: a.ms ?? 0 }])),
                eliminated: Object.values(state.players).filter(p => p.eliminated).map(p => p.id),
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
      buzzWinner: state.buzzWinner,
      faceoffTried: state.faceoffTried,
      stealTeam: state.stealTeam,
      buzzOpen: state.buzzOpen,
      pot: q && inRound ? q.answers.reduce((sum, a, i) => sum + (state.earned[i] ? a.points : 0), 0) * roundMultiplier(state) : 0,
      lastGuess: state.lastGuess ? { playerId: state.lastGuess.playerId, text: state.lastGuess.text, result: state.lastGuess.result } : null,
      roundWinner: state.roundWinner,
      roundPoints: state.roundPoints,
      multiplier: inRound ? roundMultiplier(state) : 1,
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

/** Classement des équipes : index triés par score décroissant. */
export function teamRanking(teams: PublicState['teams']): number[] {
  return teams.map((_, i) => i).sort((a, b) => teams[b].score - teams[a].score);
}
