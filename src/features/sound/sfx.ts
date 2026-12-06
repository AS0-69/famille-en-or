'use client';
/**
 * Bruitages synthétisés avec la Web Audio API : aucun fichier audio, aucune musique.
 * Le navigateur n'autorise le son qu'après un geste de l'utilisateur : appeler `unlockAudio()`
 * dans un gestionnaire de clic (lancer la partie, rejoindre, buzzer).
 */

const MUTE_KEY = 'cimg-quiz:muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
const listeners = new Set<() => void>();

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  return ctx;
}

export function unlockAudio() {
  const c = audio();
  if (c?.state === 'suspended') void c.resume();
}

export function isMuted() {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* stockage indisponible */
  }
  listeners.forEach(l => l());
}

export function subscribeMuted(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

interface Tone {
  freq: number;
  to?: number;
  type?: OscillatorType;
  at?: number;
  dur: number;
  gain?: number;
}

function play(tones: Tone[]) {
  if (muted) return;
  const c = audio();
  if (!c || !master || c.state !== 'running') return;
  const t0 = c.currentTime + 0.01;
  for (const t of tones) {
    const osc = c.createOscillator();
    const env = c.createGain();
    const start = t0 + (t.at ?? 0);
    const peak = t.gain ?? 0.2;
    osc.type = t.type ?? 'sine';
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, start + t.dur);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.015, t.dur / 4));
    env.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(env).connect(master);
    osc.start(start);
    osc.stop(start + t.dur + 0.02);
  }
}

const NOTE = { G4: 392, C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };

export const sfx = {
  /** Un joueur entre dans la salle d'attente. */
  join: () => play([{ freq: 660, to: 990, dur: 0.12, gain: 0.12 }]),
  /** Ouverture de la question ou des buzzers. */
  open: () => play([{ freq: 320, to: 960, type: 'triangle', dur: 0.28, gain: 0.14 }]),
  /** Dernières secondes du minuteur. */
  tick: (urgent = false) => play([{ freq: urgent ? 1500 : 1100, type: 'square', dur: 0.05, gain: 0.06 }]),
  /** Quelqu'un a buzzé. */
  buzz: () =>
    play([
      { freq: NOTE.A5, type: 'square', dur: 0.12, gain: 0.14 },
      { freq: NOTE.E6, type: 'square', at: 0.11, dur: 0.22, gain: 0.14 },
    ]),
  /** Bonne réponse / réponse découverte au tableau. */
  correct: () =>
    play([
      { freq: NOTE.C6, type: 'triangle', dur: 0.14, gain: 0.2 },
      { freq: NOTE.E6, type: 'triangle', at: 0.09, dur: 0.14, gain: 0.2 },
      { freq: NOTE.G6, type: 'triangle', at: 0.18, dur: 0.4, gain: 0.2 },
    ]),
  /** Mauvaise réponse / croix. */
  wrong: () =>
    play([
      { freq: 150, to: 110, type: 'sawtooth', dur: 0.55, gain: 0.22 },
      { freq: 75, type: 'square', dur: 0.55, gain: 0.12 },
    ]),
  /** Révélation de la bonne réponse. */
  reveal: () => play([{ freq: NOTE.C6, dur: 0.6, gain: 0.22 }, { freq: NOTE.G6, at: 0.02, dur: 0.6, gain: 0.08 }]),
  /** Fin de manche. */
  roundEnd: () =>
    play([
      { freq: NOTE.G4, type: 'triangle', dur: 0.16, gain: 0.18 },
      { freq: NOTE.C5, type: 'triangle', at: 0.15, dur: 0.16, gain: 0.18 },
      { freq: NOTE.E5, type: 'triangle', at: 0.3, dur: 0.16, gain: 0.18 },
      { freq: NOTE.G5, type: 'triangle', at: 0.45, dur: 0.5, gain: 0.2 },
      { freq: NOTE.C5, type: 'sine', at: 0.45, dur: 0.6, gain: 0.08 },
    ]),
  /** Podium. */
  podium: () =>
    play([
      { freq: NOTE.C5, type: 'triangle', dur: 0.18, gain: 0.18 },
      { freq: NOTE.E5, type: 'triangle', at: 0.16, dur: 0.18, gain: 0.18 },
      { freq: NOTE.G5, type: 'triangle', at: 0.32, dur: 0.18, gain: 0.18 },
      { freq: NOTE.C6, type: 'triangle', at: 0.5, dur: 0.9, gain: 0.22 },
      { freq: NOTE.E5, type: 'sine', at: 0.5, dur: 0.9, gain: 0.08 },
      { freq: NOTE.G5, type: 'sine', at: 0.5, dur: 0.9, gain: 0.08 },
    ]),
};
