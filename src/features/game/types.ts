import type { ClassicQuestion, HadithRef, SourceRef, SurveyQuestion } from '@/features/content/types';

export type Mode = 'classic' | 'family-feud';

export type ClassicPhase = 'lobby' | 'intro' | 'open' | 'reveal' | 'leaderboard' | 'podium';
export type FamilyPhase = 'lobby' | 'ff-faceoff' | 'ff-play' | 'ff-steal' | 'ff-round-end' | 'podium';
export type Phase = ClassicPhase | FamilyPhase;

export type TeamIndex = 0 | 1;

export interface Player {
  id: string;
  nickname: string;
  avatar: string;
  team: TeamIndex | null;
  score: number;
  streak: number;
  joinedAt: number;
  kicked: boolean;
}

export interface Settings {
  /** Classique : durée par question, en secondes (null = celle de la question). */
  timeLimit: number | null;
  /** Famille en or : erreurs autorisées avant le vol (0 = illimité). */
  maxStrikes: number;
  teamNames: [string, string];
  maxPlayers: number;
}

export const DEFAULT_SETTINGS: Settings = {
  timeLimit: null,
  maxStrikes: 3,
  teamNames: ['Équipe Verte', 'Équipe Or'],
  maxPlayers: 150,
};

export interface ClassicAnswer {
  choice: number;
  at: number;
  correct: boolean;
  points: number;
}

export interface Guess {
  playerId: string;
  text: string;
  result: 'hit' | 'miss';
  index: number;
}

export interface BaseState {
  roomId: string;
  pin: string;
  title: string;
  phase: Phase;
  seq: number;
  players: Record<string, Player>;
  settings: Settings;
  /** Horodatages en millisecondes, sur l'horloge du serveur. */
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  pausedRemaining: number | null;
  pausedAt: number | null;
  index: number;
}

export interface ClassicState extends BaseState {
  mode: 'classic';
  phase: ClassicPhase;
  questions: ClassicQuestion[];
  answers: Record<string, ClassicAnswer>;
}

export interface FamilyState extends BaseState {
  mode: 'family-feud';
  phase: FamilyPhase;
  questions: SurveyQuestion[];
  teamScores: [number, number];
  revealed: boolean[];
  /** Réponses découvertes par une équipe (comptent dans les points de la manche). */
  earned: boolean[];
  strikes: number;
  control: TeamIndex | null;
  buzzWinner: string | null;
  lastGuess: Guess | null;
  roundWinner: TeamIndex | null;
  roundPoints: number;
}

export type GameState = ClassicState | FamilyState;

/** Actions des joueurs, transmises à l'hôte avec un horodatage serveur et une identité vérifiée. */
export type PlayerAction =
  | { type: 'join'; playerId: string; nickname: string; avatar: string }
  | { type: 'answer'; playerId: string; choice: number }
  | { type: 'buzz'; playerId: string }
  | { type: 'guess'; playerId: string; text: string };

/** Commandes de l'animateur. */
export type HostCommand =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'reveal' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'tick' }
  | { type: 'end' }
  | { type: 'kick'; playerId: string }
  | { type: 'set-team'; playerId: string; team: TeamIndex }
  | { type: 'ff-reveal'; index: number }
  | { type: 'ff-strike' }
  | { type: 'ff-give-control'; team: TeamIndex };

export type GameEvent = (PlayerAction | HostCommand) & { at?: number };

/* ----------------------------- Vue publique ------------------------------ */

export interface PublicPlayer {
  id: string;
  nickname: string;
  avatar: string;
  team: TeamIndex | null;
  score: number;
  kicked: boolean;
}

export interface PublicClassic {
  index: number;
  total: number;
  question: { prompt: string; choices: string[]; type: 'mcq' | 'true_false'; timeLimitMs: number } | null;
  answeredCount: number;
  answeredIds: string[];
  reveal: {
    correct: number;
    counts: number[];
    explanation?: string;
    source?: SourceRef;
    hadith?: Pick<HadithRef, 'textFr' | 'textAr' | 'translation'>;
    results: Record<string, { correct: boolean; points: number; choice: number }>;
  } | null;
}

export interface PublicFamily {
  index: number;
  total: number;
  prompt: string | null;
  slots: Array<{ text: string | null; points: number | null; earned: boolean }>;
  strikes: number;
  maxStrikes: number;
  control: TeamIndex | null;
  teams: [{ name: string; score: number }, { name: string; score: number }];
  buzzWinner: string | null;
  lastGuess: { playerId: string; text: string; result: 'hit' | 'miss' } | null;
  roundWinner: TeamIndex | null;
  roundPoints: number;
}

export interface PublicState {
  v: 1;
  seq: number;
  roomId: string;
  pin: string;
  title: string;
  mode: Mode;
  phase: Phase;
  phaseEndsAt: number | null;
  pausedRemaining: number | null;
  paused: boolean;
  players: PublicPlayer[];
  settings: Pick<Settings, 'teamNames' | 'maxStrikes'>;
  classic?: PublicClassic;
  family?: PublicFamily;
}
