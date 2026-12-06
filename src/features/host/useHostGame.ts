'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getBackend, type HostSession } from '@/features/backend';
import { reduce, toPublic, validateJoin } from '@/features/game/engine';
import type { GameEvent, GameState, HostCommand } from '@/features/game/types';

/**
 * Délai de regroupement des diffusions (les réponses arrivent en rafale). Il s'allonge avec le nombre
 * de joueurs, car chaque diffusion compte un message par téléphone (offre gratuite : 100 messages/s).
 */
const coalesceMs = (players: number) => Math.min(1500, Math.max(350, players * 12));

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

/**
 * L'écran présentateur détient l'état complet de la partie et applique les règles.
 * Chaque changement est diffusé aux téléphones (vue publique, sans réponses),
 * et une copie complète est sauvegardée à chaque changement de phase pour reprendre après un rechargement.
 */
export function useHostGame(roomId: string) {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [state, setState] = useState<GameState | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const sessionRef = useRef<HostSession | null>(null);
  const publishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPhase = useRef<string | null>(null);

  const flush = useCallback((withSnapshot: boolean) => {
    const s = stateRef.current;
    const session = sessionRef.current;
    if (!s || !session) return;
    if (publishTimer.current) clearTimeout(publishTimer.current);
    publishTimer.current = null;
    void session.publish(toPublic(s), withSnapshot ? s : undefined);
  }, []);

  const apply = useCallback(
    (event: GameEvent) => {
      const session = sessionRef.current;
      const current = stateRef.current;
      if (!session || !current) return;
      const next = reduce(current, event, session.now());
      if (next === current) return;
      stateRef.current = next;
      setState(next);
      if (event.type === 'kick') void session.kick(event.playerId);
      const phaseChanged = next.phase !== lastPhase.current;
      lastPhase.current = next.phase;
      if (phaseChanged || event.type === 'pause' || event.type === 'resume') {
        flush(true);
      } else if (!publishTimer.current) {
        publishTimer.current = setTimeout(() => flush(false), coalesceMs(Object.keys(next.players).length));
      }
    },
    [flush],
  );

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    getBackend()
      .openHost(roomId)
      .then(({ session, snapshot, pendingJoins }) => {
        if (cancelled) return session.close();
        sessionRef.current = session;
        stateRef.current = snapshot;
        lastPhase.current = snapshot.phase;
        setState(snapshot);
        session.setJoinValidator((playerId, nickname) =>
          stateRef.current ? validateJoin(stateRef.current, playerId, nickname) : { ok: false, reason: 'Partie indisponible.' },
        );
        const offActions = session.onAction(action => apply(action));
        const offCommands = session.onCommand(command => apply(command));
        unsubscribe = () => {
          offActions();
          offCommands();
        };
        pendingJoins?.forEach(a => apply(a));
        flush(false);
        setStatus({ kind: 'ready' });
      })
      .catch((e: Error) => !cancelled && setStatus({ kind: 'error', message: e.message }));
    return () => {
      cancelled = true;
      unsubscribe?.();
      if (publishTimer.current) clearTimeout(publishTimer.current);
      sessionRef.current?.close();
      sessionRef.current = null;
    };
  }, [roomId, apply, flush]);

  // Minuteur : fait avancer intro → question → révélation.
  const endsAt = state?.phaseEndsAt ?? null;
  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => apply({ type: 'tick' }), 200);
    return () => clearInterval(id);
  }, [endsAt, apply]);

  const command = useCallback((c: HostCommand) => apply(c), [apply]);
  const now = useCallback(() => sessionRef.current?.now() ?? Date.now(), []);

  return { status, state, command, now };
}
