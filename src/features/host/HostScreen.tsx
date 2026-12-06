'use client';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};
import { answerBg, Button, Card, Countdown, cx, Logo, PausedOverlay, Shape, Spinner, useNow } from '@/components/ui';
import { INTRO_MS, ranking, remainingMs, toPublic } from '@/features/game/engine';
import type { ClassicState, FamilyState, GameState, HostCommand, PublicPlayer, TeamIndex } from '@/features/game/types';
import { useHostGame } from './useHostGame';

export function HostScreen({ roomId }: { roomId: string }) {
  const { status, state, command, now } = useHostGame(roomId);
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => '');

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (!state || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        command(state.phase === 'lobby' ? { type: 'start' } : { type: 'next' });
      } else if (e.key === 'p' || e.key === 'P') command(state.pausedAt ? { type: 'resume' } : { type: 'pause' });
      else if (e.key === 'f' || e.key === 'F') void document.documentElement.requestFullscreen?.().catch(() => {});
      else if (state.mode === 'family-feud') {
        if (e.key === 'x' || e.key === 'X') command({ type: 'ff-strike' });
        const n = Number(e.key);
        if (n >= 1 && n <= 9) command({ type: 'ff-reveal', index: n - 1 });
      } else if (e.key === 'r' || e.key === 'R') command({ type: 'reveal' });
    },
    [state, command],
  );
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onKey]);

  if (status.kind === 'loading') return <Spinner label="Ouverture de la partie…" />;
  if (status.kind === 'error' || !state)
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <Card className="max-w-md text-center">
          <p className="text-xl font-bold">Partie indisponible</p>
          <p className="mt-2 text-ivory/70">{status.kind === 'error' ? status.message : ''}</p>
          <Link href="/animer"><Button className="mt-6">Créer une nouvelle partie</Button></Link>
        </Card>
      </div>
    );

  const joinUrl = `${origin}/jouer/${state.pin}`;
  const active = Object.values(state.players).filter(p => !p.kicked).length;

  return (
    <div className="bg-pattern flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-4 px-6 py-4 lg:px-10">
        <Logo size={40} />
        <div className="text-center">
          <p className="text-sm uppercase tracking-widest text-gold-300/80">{state.mode === 'classic' ? 'Quiz' : 'Une famille en or'}</p>
          <p className="text-xl font-bold">{state.title}</p>
        </div>
        <div className="text-right">
          {state.phase !== 'lobby' && (
            <p className="text-sm text-ivory/70">
              Code <span className="font-bold tracking-widest text-ivory">{state.pin}</span> · {active} joueur{active > 1 ? 's' : ''}
            </p>
          )}
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-4 lg:px-10">
        {state.phase === 'lobby' ? (
          <Lobby state={state} joinUrl={joinUrl} command={command} />
        ) : state.phase === 'podium' ? (
          <Podium state={state} />
        ) : state.mode === 'classic' ? (
          <ClassicStage state={state} now={now} />
        ) : (
          <FamilyStage state={state} command={command} />
        )}
      </main>

      <ControlBar state={state} command={command} roomId={roomId} />
      {state.pausedAt !== null && <PausedOverlay large />}
    </div>
  );
}

/* ---------------------------------- Lobby ---------------------------------- */

function Lobby({ state, joinUrl, command }: { state: GameState; joinUrl: string; command: (c: HostCommand) => void }) {
  const players = toPublic(state).players.filter(p => !p.kicked);
  const host = joinUrl.replace(/^https?:\/\//, '').replace(/\/jouer\/\d+$/, '');
  return (
    <div className="grid flex-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Card className="flex flex-col items-center justify-center text-center">
        <p className="text-xl text-ivory/80">
          Rejoignez sur <span className="font-semibold text-gold">{host}</span>
        </p>
        <p className="mt-2 text-lg text-ivory/60">avec le code</p>
        <p className="my-3 text-7xl font-black tracking-[0.12em] tabular-nums xl:text-8xl" data-testid="room-pin">
          {state.pin}
        </p>
        <div className="mt-4 rounded-3xl bg-white p-4">
          {joinUrl && <QRCodeSVG value={joinUrl} size={220} marginSize={0} fgColor="#0a2a23" />}
        </div>
        <p className="mt-4 text-ivory/60">ou scannez le QR code</p>
      </Card>

      <div className="flex flex-col">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-3xl font-bold">
            {players.length} joueur{players.length > 1 ? 's' : ''}
          </h2>
          <Button size="xl" onClick={() => command({ type: 'start' })} disabled={state.questions.length === 0}>
            Lancer la partie
          </Button>
        </div>
        {state.mode === 'family-feud' ? (
          <div className="grid flex-1 gap-4 md:grid-cols-2">
            {([0, 1] as TeamIndex[]).map(t => (
              <Card key={t} className={cx('p-5', t === 0 ? 'ring-brand/50' : 'ring-gold/50')}>
                <h3 className={cx('mb-3 text-2xl font-bold', t === 0 ? 'text-brand' : 'text-gold')}>{state.settings.teamNames[t]}</h3>
                <ul className="flex flex-wrap gap-2">
                  {players.filter(p => p.team === t).map(p => (
                    <li key={p.id}>
                      <PlayerChip player={p} onClick={() => command({ type: 'set-team', playerId: p.id, team: t === 0 ? 1 : 0 })} onKick={() => command({ type: 'kick', playerId: p.id })} hint="Cliquer pour changer d’équipe" />
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="flex-1 p-5">
            {players.length === 0 ? (
              <p className="grid h-full place-items-center text-xl text-ivory/50">En attente des joueurs…</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {players.map(p => (
                  <li key={p.id}>
                    <PlayerChip player={p} onKick={() => command({ type: 'kick', playerId: p.id })} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

function PlayerChip({ player, onClick, onKick, hint }: { player: PublicPlayer; onClick?: () => void; onKick?: () => void; hint?: string }) {
  return (
    <span className="group animate-pop inline-flex items-center gap-1 rounded-full bg-white/10 py-1 pl-1 pr-1 text-lg ring-1 ring-white/15">
      <button type="button" onClick={onClick} title={hint} className={cx('inline-flex items-center gap-2 rounded-full px-2', onClick && 'hover:bg-white/10')}>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-night text-lg">{player.avatar}</span>
        <span className="font-medium">{player.nickname}</span>
      </button>
      {onKick && (
        <button type="button" onClick={onKick} aria-label={`Exclure ${player.nickname}`} title="Exclure" className="grid h-7 w-7 place-items-center rounded-full text-sm text-ivory/40 opacity-0 transition hover:bg-ans-3 hover:text-white group-hover:opacity-100 focus:opacity-100">
          ✕
        </button>
      )}
    </span>
  );
}

/* ------------------------------ Quiz classique ------------------------------ */

function ClassicStage({ state, now: clock }: { state: ClassicState; now: () => number }) {
  const now = useNow(clock, 200);
  const q = state.questions[state.index];
  const pub = toPublic(state);
  const reveal = pub.classic?.reveal;
  const remaining = remainingMs(pub, now) ?? 0;
  const limit = (state.settings.timeLimit ?? q.timeLimit) * 1000;
  const active = Object.values(state.players).filter(p => !p.kicked).length;

  if (state.phase === 'leaderboard') return <Leaderboard players={pub.players} title={`Classement après ${state.index + 1} question${state.index ? 's' : ''}`} />;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-center justify-between text-lg text-ivory/70">
        <span>Question {state.index + 1} / {state.questions.length}</span>
        {state.phase === 'open' && <span data-testid="answered-count">{pub.classic?.answeredCount ?? 0} / {active} réponses</span>}
      </div>

      <Card className="animate-rise flex min-h-40 items-center justify-center text-center">
        <h2 className="text-4xl font-bold leading-tight xl:text-5xl" data-testid="question-prompt">{q.prompt}</h2>
      </Card>

      {state.phase === 'intro' && (
        <div className="mx-auto mt-6 h-3 w-full max-w-xl overflow-hidden rounded-full bg-white/10">
          <div className="h-full origin-left bg-gold" style={{ animation: `grow ${INTRO_MS}ms linear forwards` }} />
          <style>{'@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}'}</style>
        </div>
      )}

      {state.phase !== 'intro' && (
        <div className="grid flex-1 grid-cols-[auto_1fr] items-center gap-8">
          <div className="flex flex-col items-center gap-2">
            {state.phase === 'open' ? <Countdown remaining={remaining} total={limit} size={150} /> : <div className="w-[150px]" />}
          </div>
          <div className={cx('grid gap-4', q.choices.length === 2 ? 'grid-cols-2' : 'grid-cols-2')}>
            {q.choices.map((choice, i) => {
              const isCorrect = reveal && i === reveal.correct;
              const dim = reveal && !isCorrect;
              return (
                <div key={i} className={cx('relative flex min-h-28 items-center gap-4 rounded-3xl px-6 py-5 text-3xl font-semibold shadow-xl transition duration-500', answerBg(i), dim && 'opacity-30 grayscale', isCorrect && 'ring-8 ring-white')}>
                  <Shape index={i} className="h-10 w-10 shrink-0" />
                  <span className="flex-1">{choice}</span>
                  {reveal && <span className="rounded-full bg-black/25 px-3 py-1 text-xl tabular-nums">{reveal.counts[i]}</span>}
                  {isCorrect && <span className="text-4xl" aria-label="Bonne réponse">✓</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {reveal && (reveal.hadith || reveal.source || reveal.explanation) && (
        <Card className="animate-rise mx-auto w-full max-w-5xl">
          {reveal.hadith && (
            <>
              <p className="font-arabic text-2xl leading-loose text-gold-300 line-clamp-3" dir="rtl" lang="ar">{reveal.hadith.textAr}</p>
              <p className="mt-3 text-xl leading-relaxed">{reveal.hadith.textFr}</p>
            </>
          )}
          {reveal.explanation && <p className="text-xl">{reveal.explanation}</p>}
          {reveal.source && <p className="mt-3 text-lg font-semibold text-gold">{reveal.source.label}</p>}
        </Card>
      )}
    </div>
  );
}

function Leaderboard({ players, title }: { players: PublicPlayer[]; title: string }) {
  const top = ranking(players).slice(0, 8);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center">
      <h2 className="mb-6 text-center text-4xl font-bold">{title}</h2>
      <ol className="grid gap-3">
        {top.map((p, i) => (
          <li key={p.id} className="animate-rise flex items-center gap-4 rounded-2xl bg-night-800 px-5 py-3 text-2xl ring-1 ring-white/10" style={{ animationDelay: `${i * 70}ms` }}>
            <span className={cx('w-10 text-center font-black', i === 0 ? 'text-gold' : 'text-ivory/60')}>{i + 1}</span>
            <span className="text-3xl">{p.avatar}</span>
            <span className="flex-1 font-semibold">{p.nickname}</span>
            <span className="font-bold tabular-nums">{p.score.toLocaleString('fr-FR')}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------ Famille en or ------------------------------ */

function FamilyStage({ state, command }: { state: FamilyState; command: (c: HostCommand) => void }) {
  const q = state.questions[state.index];
  const pub = toPublic(state).family!;
  const buzzer = state.buzzWinner ? state.players[state.buzzWinner] : null;
  const last = state.lastGuess;
  const lastPlayer = last?.playerId ? state.players[last.playerId] : null;
  const controlName = state.control !== null ? state.settings.teamNames[state.control] : '';
  const stealName = state.control !== null ? state.settings.teamNames[state.control === 0 ? 1 : 0] : '';

  let status: string;
  if (state.phase === 'ff-faceoff') status = buzzer ? `${buzzer.nickname} a buzzé en premier !` : 'Face-à-face : le premier qui buzze a la parole';
  else if (state.phase === 'ff-play') status = `${controlName} a la main`;
  else if (state.phase === 'ff-steal') status = `Vol ! ${stealName} a une seule chance`;
  else status = state.roundWinner !== null ? `${state.settings.teamNames[state.roundWinner]} remporte ${state.roundPoints} points` : '';

  return (
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)_minmax(0,3.2fr)_minmax(0,1fr)] gap-6">
      {([0, 1] as TeamIndex[]).map(t => (
        <div key={t} className={cx('flex flex-col items-center justify-center gap-3 rounded-3xl p-4 text-center ring-4 transition', t === 0 ? 'order-first' : 'order-last', state.control === t && state.phase !== 'ff-round-end' ? (t === 0 ? 'bg-brand/20 ring-brand' : 'bg-gold/15 ring-gold') : 'bg-night-800/80 ring-transparent')}>
          <p className={cx('text-2xl font-bold', t === 0 ? 'text-brand' : 'text-gold')}>{state.settings.teamNames[t]}</p>
          <p className="text-6xl font-black tabular-nums" data-testid={`team-score-${t}`}>{state.teamScores[t]}</p>
          <ul className="mt-2 flex flex-wrap justify-center gap-1 text-2xl">
            {Object.values(state.players).filter(p => !p.kicked && p.team === t).map(p => (
              <li key={p.id} title={p.nickname}>{p.avatar}</li>
            ))}
          </ul>
          {state.phase === 'ff-faceoff' && (
            <Button size="sm" variant="ghost" onClick={() => command({ type: 'ff-give-control', team: t })}>Donner la main</Button>
          )}
        </div>
      ))}

      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between text-lg text-ivory/70">
          <span>Manche {state.index + 1} / {state.questions.length}</span>
          <Strikes count={state.strikes} max={state.settings.maxStrikes} />
        </div>
        <Card className="text-center">
          <h2 className="text-4xl font-bold leading-tight" data-testid="question-prompt">{q.prompt}</h2>
        </Card>
        <ol className={cx('grid flex-1 content-start gap-3', q.answers.length > 4 && 'grid-cols-1')}>
          {pub.slots.map((slot, i) => (
            <li key={i} style={{ perspective: 800, ['--flip-delay' as string]: state.phase === 'ff-round-end' && !slot.earned ? `${i * 120}ms` : '0ms' }}>
              <button
                type="button"
                onClick={() => command({ type: 'ff-reveal', index: i })}
                disabled={slot.text !== null}
                title={slot.text ? undefined : `Valider la réponse n° ${i + 1} (touche ${i + 1})`}
                className={cx('flex w-full items-center gap-4 rounded-2xl px-5 py-3.5 text-left text-3xl font-bold shadow-lg ring-2 transition', slot.text !== null ? cx('animate-flip [animation-delay:var(--flip-delay)]', slot.earned ? 'bg-ivory text-night ring-gold' : 'bg-night-700 text-ivory/80 ring-white/10') : 'bg-gradient-to-b from-brand-600 to-brand-700 text-white ring-brand/60 hover:brightness-110')}
                data-testid={`slot-${i}`}
              >
                <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl text-2xl', slot.text !== null ? 'bg-night/10' : 'bg-black/20')}>{i + 1}</span>
                <span className="flex-1 uppercase tracking-wide">{slot.text ?? ''}</span>
                {slot.points !== null && <span className="rounded-xl bg-gold px-3 py-1 text-2xl text-night tabular-nums">{slot.points}</span>}
              </button>
            </li>
          ))}
        </ol>
        <div className="min-h-20 text-center">
          <p className="text-3xl font-bold text-gold" data-testid="ff-status">{status}</p>
          {last && lastPlayer && state.phase !== 'ff-round-end' && (
            <p className={cx('animate-pop mt-2 text-2xl', last.result === 'hit' ? 'text-brand' : 'text-ans-3')} key={`${last.text}-${state.seq}`}>
              {lastPlayer.avatar} {lastPlayer.nickname} : « {last.text} » {last.result === 'hit' ? '✓' : '✗'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Strikes({ count, max }: { count: number; max: number }) {
  const total = max || Math.max(count, 3);
  return (
    <span className="flex gap-2" aria-label={`${count} erreur${count > 1 ? 's' : ''}`} data-testid="strikes">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx('grid h-10 w-10 place-items-center rounded-lg text-2xl font-black', i < count ? 'animate-pop bg-ans-3 text-white' : 'bg-white/8 text-white/20')}>✗</span>
      ))}
    </span>
  );
}

/* --------------------------------- Podium --------------------------------- */

function Podium({ state }: { state: GameState }) {
  const players = ranking(toPublic(state).players);
  if (state.mode === 'family-feud') {
    const [a, b] = state.teamScores;
    const winner = a === b ? null : a > b ? 0 : 1;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
        <p className="text-7xl">🏆</p>
        <h2 className="text-5xl font-black">{winner === null ? 'Égalité !' : `${state.settings.teamNames[winner]} l’emporte !`}</h2>
        <div className="flex gap-10 text-3xl">
          <span className="text-brand">{state.settings.teamNames[0]} : <b className="tabular-nums">{a}</b></span>
          <span className="text-gold">{state.settings.teamNames[1]} : <b className="tabular-nums">{b}</b></span>
        </div>
        {players.length > 0 && <p className="text-xl text-ivory/70">Meilleur joueur : {players[0].avatar} {players[0].nickname} ({players[0].score} points trouvés)</p>}
        <p className="font-arabic text-3xl text-gold-300" dir="rtl" lang="ar">بَارَكَ اللَّهُ فِيكُمْ</p>
      </div>
    );
  }
  const podium = [players[1], players[0], players[2]];
  const heights = ['h-40', 'h-56', 'h-28'];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8">
      <h2 className="text-5xl font-black">Podium</h2>
      <div className="flex items-end gap-6">
        {podium.map((p, i) =>
          p ? (
            <div key={p.id} className="animate-rise flex w-48 flex-col items-center gap-2" style={{ animationDelay: `${[150, 300, 0][i]}ms` }}>
              <span className="text-5xl">{p.avatar}</span>
              <span className="text-2xl font-bold">{p.nickname}</span>
              <span className="tabular-nums text-gold-300">{p.score.toLocaleString('fr-FR')} pts</span>
              <div className={cx('grid w-full place-items-center rounded-t-3xl text-5xl font-black', heights[i], i === 1 ? 'bg-gold text-night' : 'bg-night-700')}>{[2, 1, 3][i]}</div>
            </div>
          ) : (
            <div key={i} className="w-48" />
          ),
        )}
      </div>
      <p className="font-arabic text-3xl text-gold-300" dir="rtl" lang="ar">بَارَكَ اللَّهُ فِيكُمْ</p>
    </div>
  );
}

/* ------------------------------ Barre de contrôle ------------------------------ */

function ControlBar({ state, command, roomId }: { state: GameState; command: (c: HostCommand) => void; roomId: string }) {
  const paused = state.pausedAt !== null;
  const next = nextLabel(state);
  return (
    <footer className="relative z-[60] flex shrink-0 flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-night/95 px-6 py-3">
      {state.phase !== 'lobby' && state.phase !== 'podium' && (
        <Button variant="ghost" onClick={() => command(paused ? { type: 'resume' } : { type: 'pause' })} title="Touche P">
          {paused ? '▶ Reprendre' : '🌙 Pause prière'}
        </Button>
      )}
      {state.mode === 'classic' && state.phase === 'open' && (
        <Button variant="ghost" onClick={() => command({ type: 'reveal' })} title="Touche R">Révéler maintenant</Button>
      )}
      {state.mode === 'family-feud' && ['ff-faceoff', 'ff-play', 'ff-steal'].includes(state.phase) && (
        <Button variant="danger" onClick={() => command({ type: 'ff-strike' })} title="Touche X">✗ Erreur</Button>
      )}
      {next && (
        <Button onClick={() => command({ type: 'next' })} title="Espace">{next} →</Button>
      )}
      {state.mode === 'family-feud' && state.phase !== 'podium' && (
        <a href={`/animer/salon/${roomId}/fiche`} target="_blank" rel="noopener" className="text-sm text-gold-300 underline-offset-4 hover:underline">Fiche animateur (réponses)</a>
      )}
      {state.phase !== 'podium' && state.phase !== 'lobby' && (
        <Button variant="ghost" size="sm" onClick={() => confirm('Terminer la partie maintenant ?') && command({ type: 'end' })}>Terminer</Button>
      )}
      {state.phase === 'podium' && (
        <Link href="/animer"><Button variant="gold">Nouvelle partie</Button></Link>
      )}
      <span className="hidden text-xs text-ivory/40 xl:inline">Espace : suivant · P : pause · F : plein écran{state.mode === 'family-feud' ? ' · 1-9 : valider · X : erreur' : ''}</span>
    </footer>
  );
}

function nextLabel(state: GameState): string | null {
  if (state.mode === 'classic') {
    if (state.phase === 'intro') return 'Afficher les réponses';
    if (state.phase === 'reveal') return 'Classement';
    if (state.phase === 'leaderboard') return state.index + 1 < state.questions.length ? 'Question suivante' : 'Podium';
    return null;
  }
  if (state.phase === 'ff-round-end') return state.index + 1 < state.questions.length ? 'Manche suivante' : 'Résultats';
  return null;
}
