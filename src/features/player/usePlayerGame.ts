'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getBackend, type PlayerSession } from '@/features/backend';
import type { PublicState } from '@/features/game/types';

type Status = { kind: 'resuming' } | { kind: 'join' } | { kind: 'joining' } | { kind: 'playing' };

export function usePlayerGame(pin: string) {
  const [status, setStatus] = useState<Status>({ kind: 'resuming' });
  const [error, setError] = useState<string | null>(null);
  const [pub, setPub] = useState<PublicState | null>(null);
  const [session, setSession] = useState<PlayerSession | null>(null);
  const sessionRef = useRef<PlayerSession | null>(null);

  const attach = useCallback((s: PlayerSession) => {
    sessionRef.current?.close();
    sessionRef.current = s;
    setSession(s);
    s.onState(setPub);
    setStatus({ kind: 'playing' });
  }, []);

  useEffect(() => {
    let cancelled = false;
    getBackend()
      .resume(pin)
      .then(s => {
        if (cancelled) return s?.close();
        if (s) attach(s);
        else setStatus({ kind: 'join' });
      })
      .catch(() => !cancelled && setStatus({ kind: 'join' }));
    return () => {
      cancelled = true;
      sessionRef.current?.close();
      sessionRef.current = null;
    };
  }, [pin, attach]);

  const join = useCallback(
    async (nickname: string, avatar: string) => {
      setError(null);
      setStatus({ kind: 'joining' });
      try {
        const result = await getBackend().join(pin, nickname, avatar);
        if (result.ok) attach(result.session);
        else {
          setError(result.reason);
          setStatus({ kind: 'join' });
        }
      } catch (e) {
        setError((e as Error).message);
        setStatus({ kind: 'join' });
      }
    },
    [pin, attach],
  );

  return { status, error, setError, pub, session, join };
}
