'use client';
import { useEffect, useRef } from 'react';
import { remainingMs } from '@/features/game/engine';
import type { PublicState } from '@/features/game/types';
import { sfx } from './sfx';

/** Bruitages de l'écran de la salle, déclenchés par les changements d'état de la partie. */
export function useGameSounds(pub: PublicState | null, now: number) {
  const prev = useRef<PublicState | null>(null);
  const lastTick = useRef<string>('');

  useEffect(() => {
    const before = prev.current;
    prev.current = pub;
    if (!pub || !before || before.roomId !== pub.roomId || pub.seq === before.seq) return;
    const active = (s: PublicState) => s.players.filter(p => !p.kicked).length;

    if (pub.phase === 'lobby' && active(pub) > active(before)) return sfx.join();
    if (pub.phase === 'podium' && before.phase !== 'podium') return sfx.podium();

    if (pub.classic && before.classic) {
      const c = pub.classic;
      if (pub.phase === 'open' && before.phase !== 'open') return sfx.open();
      if (pub.phase === 'reveal' && before.phase !== 'reveal') return sfx.reveal();
      if (c.buzz.current && c.buzz.current !== before.classic.buzz.current) return sfx.buzz();
      if (c.buzz.locked.length > before.classic.buzz.locked.length) return sfx.wrong();
      if (pub.phase === 'open' && (c.question?.clues.length ?? 0) > (before.classic.question?.clues.length ?? 0)) return sfx.join();
    }

    if (pub.family && before.family) {
      const f = pub.family;
      const b = before.family;
      if (pub.phase === 'ff-round-end' && before.phase !== 'ff-round-end') {
        const earned = f.slots.filter(s => s.earned).length > b.slots.filter(s => s.earned).length;
        if (earned) sfx.correct();
        setTimeout(sfx.roundEnd, earned ? 500 : 0);
        return;
      }
      if (f.slots.filter(s => s.earned).length > b.slots.filter(s => s.earned).length) return sfx.correct();
      if (f.strikes > b.strikes || f.faceoffTried.length > b.faceoffTried.length || (pub.phase === 'ff-steal' && before.phase === 'ff-play')) return sfx.wrong();
      if (f.buzzWinner && f.buzzWinner !== b.buzzWinner) return sfx.buzz();
      if (f.buzzOpen && !b.buzzOpen) return sfx.open();
    }
  }, [pub]);

  // Tic-tac des cinq dernières secondes.
  const remaining = pub && pub.phase === 'open' && !pub.paused ? remainingMs(pub, now) : null;
  useEffect(() => {
    if (remaining === null || !pub) return;
    const s = Math.ceil(remaining / 1000);
    const key = `${pub.roomId}-${pub.classic?.index}-${s}`;
    if (s > 0 && s <= 5 && lastTick.current !== key) {
      lastTick.current = key;
      sfx.tick(s <= 2);
    }
  }, [remaining, pub]);
}
