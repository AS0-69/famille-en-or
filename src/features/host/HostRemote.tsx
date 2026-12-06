'use client';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, cx, Kbd, Pin, Spinner, teamColor } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { RemoteSession } from '@/features/backend/types';
import type { HostCommand, PublicState } from '@/features/game/types';
import { canJudge, hostHint, mainAction } from './controls';

/** Télécommande de l'animateur, sur son téléphone : réponses attendues et commandes de la partie. */
export function HostRemote({ roomId }: { roomId: string }) {
  const [session, setSession] = useState<RemoteSession | null>(null);
  const [pub, setPub] = useState<PublicState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let closed = false;
    let s: RemoteSession | null = null;
    let off: (() => void) | null = null;
    const secret = new URLSearchParams(window.location.hash.slice(1)).get('k') ?? undefined;
    getBackend()
      .openRemote(roomId, secret)
      .then(r => {
        if (closed) return r.close();
        s = r;
        setSession(r);
        off = r.onState(setPub);
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      closed = true;
      off?.();
      s?.close();
    };
  }, [roomId]);

  const send = useCallback(
    async (c: HostCommand) => {
      if (!session) return;
      setBusy(true);
      navigator.vibrate?.(20);
      try {
        await session.send(c);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [session],
  );

  if (error && !session)
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <Card className="max-w-sm text-center">
          <p className="text-xl font-bold">Télécommande indisponible</p>
          <p className="mt-2 text-encre-2">{error}</p>
        </Card>
      </main>
    );
  if (!session) return <Spinner label="Connexion à l’écran de la salle…" />;
  if (!pub) return <Spinner label="En attente de l’écran de la salle… Gardez-le ouvert." />;

  const snapshot = session.snapshot;
  const main = mainAction(pub);
  const judge = canJudge(pub);
  const playing = pub.phase !== 'lobby' && pub.phase !== 'podium';

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col gap-4 p-4 pb-40">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-encre-2">Télécommande</p>
          <p className="truncate font-display text-xl font-bold text-or-clair">{snapshot.title}</p>
        </div>
        <Pin pin={snapshot.pin} className="text-xl text-or-clair" />
      </header>

      <p className="rounded-xl bg-vert-voile p-3 text-sm text-vert-clair" data-testid="remote-hint">
        {hostHint(pub)}
      </p>

      {pub.mode === 'family-feud' && pub.family && pub.phase !== 'lobby' && pub.phase !== 'podium' && (
        <FamilyRemote pub={pub} snapshot={snapshot} judge={judge} busy={busy} send={send} />
      )}

      {pub.mode === 'classic' && pub.classic && playing && snapshot.mode === 'classic' && (
        <Card className="p-4">
          <p className="text-sm text-encre-2">
            Question {pub.classic.index + 1} sur {pub.classic.total}
          </p>
          <p className="mt-1 text-lg font-semibold leading-snug">{snapshot.questions[pub.classic.index]?.prompt}</p>
          <p className="mt-3 rounded-lg bg-vert-voile px-3 py-2 font-semibold text-vert-clair">Réponse : {snapshot.questions[pub.classic.index]?.choices[snapshot.questions[pub.classic.index].correct]}</p>
          {pub.phase === 'open' && (
            <p className="mt-2 text-sm text-encre-2">
              {pub.classic.answeredCount} réponse{pub.classic.answeredCount > 1 ? 's' : ''} reçue{pub.classic.answeredCount > 1 ? 's' : ''}
            </p>
          )}
        </Card>
      )}

      {pub.phase === 'lobby' && (
        <Card className="p-4">
          <p className="font-display text-4xl font-bold text-or-clair">{pub.players.filter(p => !p.kicked).length}</p>
          <p className="text-encre-2">joueurs dans la salle</p>
        </Card>
      )}

      {pub.teams.length > 0 && playing && (
        <ol className="grid grid-cols-2 gap-2">
          {pub.teams.map((t, i) => {
            const canGive = pub.mode === 'family-feud' && (pub.phase === 'ff-faceoff' || pub.phase === 'ff-play');
            return (
              <li key={i}>
                <button type="button" disabled={!canGive || busy} onClick={() => confirm(`Donner la main à ${t.name} ?`) && send({ type: 'ff-give-control', team: i })} className="flex w-full items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-left ring-1 ring-ligne enabled:active:bg-surface-2" style={{ boxShadow: `inset 4px 0 0 ${teamColor(i)}` }}>
                  <span className="truncate text-sm font-semibold">{t.name}</span>
                  <span className="font-bold tabular-nums">{t.score.toLocaleString('fr-FR')}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-ligne bg-surface/95 p-3 backdrop-blur">
        <div className="mx-auto grid max-w-lg gap-2">
          <div className={cx('grid gap-2', (judge || playing) && main ? 'grid-cols-[1fr_2fr]' : 'grid-cols-1')}>
            {judge ? (
              <Button variant="danger" size="lg" disabled={busy} onClick={() => send({ type: 'ff-strike' })} data-testid="remote-strike">
                Erreur
              </Button>
            ) : (
              playing && (
                <Button variant="secondary" size="lg" disabled={busy} onClick={() => send(pub.paused ? { type: 'resume' } : { type: 'pause' })}>
                  {pub.paused ? 'Reprendre' : 'Pause'}
                </Button>
              )
            )}
            {main && (
              <Button size="lg" disabled={busy} onClick={() => send(main.command)} data-testid="remote-main">
                {main.label}
              </Button>
            )}
          </div>
          {judge && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => send(pub.paused ? { type: 'resume' } : { type: 'pause' })}>
                {pub.paused ? 'Reprendre' : 'Pause'}
              </Button>
              <Button variant="quiet" size="sm" disabled={busy} onClick={() => confirm('Terminer la partie maintenant ?') && send({ type: 'end' })}>
                Terminer
              </Button>
            </div>
          )}
        </div>
      </div>
      {error && (
        <p className="text-center text-sm font-semibold text-rouge" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function FamilyRemote({ pub, snapshot, judge, busy, send }: { pub: PublicState; snapshot: RemoteSession['snapshot']; judge: boolean; busy: boolean; send: (c: HostCommand) => void }) {
  const f = pub.family!;
  if (snapshot.mode !== 'family-feud') return null;
  const q = snapshot.questions[f.index];
  if (!q) return null;
  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between gap-2 text-sm text-encre-2">
        <span>
          Manche {f.index + 1} sur {f.total}
        </span>
        <span>
          Cagnotte <b className="text-encre">{f.pot}</b>, erreurs {f.strikes}
          {f.maxStrikes ? ` / ${f.maxStrikes}` : ''}
        </span>
      </div>
      <p className="mt-1 text-lg font-semibold leading-snug">{q.prompt}</p>
      <ol className="mt-3 grid gap-1.5">
        {q.answers.map((a, i) => {
          const done = f.slots[i]?.text !== null;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={done || !judge || busy}
                onClick={() => send({ type: 'ff-reveal', index: i })}
                className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition', done ? 'bg-white/5 text-encre-3 ring-transparent' : judge ? 'bg-surface ring-vert/40 active:bg-vert-voile' : 'bg-surface ring-ligne')}
                data-testid={`remote-answer-${i}`}
              >
                <Kbd>{i + 1}</Kbd>
                <span className="min-w-0 flex-1">
                  <span className={cx('block font-semibold', done && 'line-through')}>{a.text}</span>
                  {a.variants?.length ? <span className="block truncate text-xs text-encre-3">{a.variants.join(', ')}</span> : null}
                </span>
                <span className="font-bold tabular-nums">{a.points}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
