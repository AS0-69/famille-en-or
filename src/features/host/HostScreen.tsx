'use client';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ANSWER_COLORS, Avatar, Button, Card, Countdown, cx, TRUE_FALSE_COLORS, TrueFalseMark, Kbd, Logo, PausedOverlay, Pin, Shape, SoundToggle, Spinner, teamColor, useNow } from '@/components/ui';
import { getBackend } from '@/features/backend';
import { BUZZ_ANSWER_MS, INTRO_MS, isBuzzVariant, pointsFor, ranking, remainingMs, teamRanking, toPublic } from '@/features/game/engine';
import { DIFFICULTY_RULES, type ClassicState, type FamilyState, type GameState, type HostCommand, type PublicPlayer, type PublicState, type Variant } from '@/features/game/types';
import { isMuted, setMuted, unlockAudio } from '@/features/sound/sfx';
import { useGameSounds } from '@/features/sound/useGameSounds';
import { canJudge, hostHint, mainAction } from './controls';
import { useHostGame } from './useHostGame';

const noopSubscribe = () => () => {};
const VARIANT_LABEL: Record<Variant, string | null> = { standard: null, rapide: 'Manche rapide : points × 1,5', buzzer: 'Duel de buzzers', indices: 'Indices progressifs', 'vrai-faux': null, 'qui-suis-je': null };
const fr = (n: number) => n.toLocaleString('fr-FR');

export function HostScreen({ roomId }: { roomId: string }) {
  const { status, state, command, now: clock } = useHostGame(roomId);
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => '');
  const now = useNow(clock, 200);
  const pub = state ? toPublic(state) : null;
  const [remoteOpen, setRemoteOpen] = useState(false);
  useGameSounds(pub, now);

  const send = useCallback(
    (c: HostCommand) => {
      unlockAudio();
      command(c);
    },
    [command],
  );

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (!state || e.metaKey || e.ctrlKey || e.altKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const p = toPublic(state);
      const main = mainAction(p);
      const key = e.key.toLowerCase();
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (main) send(main.command);
      } else if (key === 'p') send(state.pausedAt ? { type: 'resume' } : { type: 'pause' });
      else if (key === 'f') void document.documentElement.requestFullscreen?.().catch(() => {});
      else if (key === 'm') {
        unlockAudio();
        setMuted(!isMuted());
      } else if (state.mode === 'family-feud') {
        if (key === 'b') send({ type: 'ff-open-buzzers' });
        if (key === 'x' && canJudge(p)) send({ type: 'ff-strike' });
        const n = Number(e.key);
        if (n >= 1 && n <= 9) send({ type: 'ff-reveal', index: n - 1 });
      } else if (key === 'r') send({ type: 'reveal' });
      else if (key === 'i') send({ type: 'next-clue' });
    },
    [state, send],
  );
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onKey]);

  if (status.kind === 'loading') return <Spinner label="Ouverture de la partie…" />;
  if (status.kind === 'error' || !state || !pub)
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <Card className="max-w-md text-center">
          <p className="text-2xl font-bold">Partie indisponible</p>
          <p className="mt-2 text-encre-2">{status.kind === 'error' ? status.message : ''}</p>
          <Link href="/animer" className="mt-6 inline-block">
            <Button>Créer une nouvelle partie</Button>
          </Link>
        </Card>
      </div>
    );

  const active = pub.players.filter(p => !p.kicked).length;
  const showScoreboard = state.settings.teamCount > 0 && state.phase !== 'lobby' && state.phase !== 'podium';

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-6 border-b border-or/20 bg-nuit/50 px-6 py-3 lg:px-10">
        <Logo size={40} sub={null} />
        <div className="min-w-0 text-center">
          <p className="truncate font-display text-2xl font-bold text-or-clair">{state.title}</p>
          <p className="text-sm text-encre-2">{subtitle(state)}</p>
        </div>
        <div className="flex items-center gap-4">
          {state.phase !== 'lobby' && (
            <div className="text-right leading-tight">
              <Pin pin={state.pin} className="text-xl" />
              <p className="text-xs text-encre-2">
                {active} joueur{active > 1 ? 's' : ''}
              </p>
            </div>
          )}
          <SoundToggle />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-5 lg:px-10">
        {state.phase === 'lobby' ? (
          <Lobby state={state} pub={pub} joinUrl={`${origin}/jouer/${state.pin}`} command={send} />
        ) : state.phase === 'podium' ? (
          <Podium state={state} pub={pub} />
        ) : state.mode === 'classic' ? (
          <ClassicStage state={state} pub={pub} now={now} command={send} />
        ) : (
          <FamilyStage state={state} pub={pub} command={send} />
        )}
      </main>

      {showScoreboard && <Scoreboard state={state} pub={pub} command={send} />}
      <ControlBar state={state} pub={pub} command={send} onRemote={() => setRemoteOpen(true)} />
      {remoteOpen && <RemoteDialog url={`${origin}${getBackend().remoteUrl(roomId)}`} onClose={() => setRemoteOpen(false)} />}
      {state.pausedAt !== null && <PausedOverlay large />}
    </div>
  );
}

/* ---------------------------------- Lobby ---------------------------------- */

function Lobby({ state, pub, joinUrl, command }: { state: GameState; pub: PublicState; joinUrl: string; command: (c: HostCommand) => void }) {
  const players = pub.players.filter(p => !p.kicked);
  const host = joinUrl.replace(/^https?:\/\//, '').replace(/\/jouer\/\d+$/, '');
  const teams = state.settings.teamCount;
  return (
    <div className="grid min-h-0 flex-1 gap-8 md:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
      <div className="arche cadre-or flex min-h-0 flex-col items-center justify-center gap-[clamp(0.5rem,2.2vh,1.25rem)] bg-emeraude-nuit px-8 pb-[clamp(1rem,3vh,2rem)] pt-[clamp(2.5rem,9vh,5rem)] text-center">
        <p className="text-[clamp(1.1rem,3vh,1.5rem)] text-encre-2">
          Sur votre téléphone, allez sur
          <br />
          <span className="font-bold text-encre">{host}</span>
        </p>
        <div data-testid="room-pin">
          <Pin pin={state.pin} className="whitespace-nowrap text-[clamp(3rem,min(5.8vw,11vh),6.5rem)] leading-none text-or-clair" />
        </div>
        <div className="rounded-2xl bg-white p-3">{joinUrl && <QRCodeSVG value={joinUrl} size={190} marginSize={0} fgColor="#061b15" style={{ width: 'min(190px, 24vh)', height: 'auto' }} />}</div>
        <p className="text-encre-2">ou scannez le QR code</p>
      </div>

      <div className="flex min-h-0 flex-col gap-4">
        <p className="font-display text-4xl font-bold">
          {players.length} joueur{players.length > 1 ? 's' : ''} dans la salle
        </p>
        {teams > 0 ? (
          <div className={cx('grid flex-1 content-start gap-3', teams <= 2 ? 'md:grid-cols-2' : teams <= 4 ? 'grid-cols-2' : 'grid-cols-2 2xl:grid-cols-4')}>
            {Array.from({ length: teams }, (_, t) => {
              const members = players.filter(p => p.team === t);
              return (
                <div key={t} className="rounded-2xl bg-surface/90 p-4 ring-1 ring-ligne" style={{ boxShadow: `inset 0 4px 0 ${teamColor(t)}` }}>
                  <p className="mb-3 flex items-center justify-between gap-2 text-lg font-bold">
                    <span className="flex min-w-0 items-center gap-2 truncate font-display text-xl">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: teamColor(t) }} aria-hidden />
                      {state.settings.teamNames[t]}
                    </span>
                    <span className="text-encre-3">{members.length}</span>
                  </p>
                  <ul className="flex flex-wrap gap-2">
                    {members.map(p => (
                      <li key={p.id}>
                        <PlayerChip player={p} onClick={() => command({ type: 'set-team', playerId: p.id, team: (t + 1) % teams })} onKick={() => command({ type: 'kick', playerId: p.id })} hint="Cliquer pour changer d’équipe" />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 rounded-2xl bg-surface/90 p-5 ring-1 ring-ligne">
            {players.length === 0 ? (
              <p className="grid h-full min-h-40 place-items-center text-xl text-encre-3">Les joueurs apparaîtront ici dès qu’ils entreront le code.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {players.map(p => (
                  <li key={p.id}>
                    <PlayerChip player={p} onKick={() => command({ type: 'kick', playerId: p.id })} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {teams > 0 && <p className="text-sm text-encre-3">Les joueurs sont répartis automatiquement. Cliquez sur un nom pour le changer d’équipe.</p>}
      </div>
    </div>
  );
}

function PlayerChip({ player, onClick, onKick, hint }: { player: PublicPlayer; onClick?: () => void; onKick?: () => void; hint?: string }) {
  return (
    <span className="group inline-flex animate-in items-center rounded-full bg-surface-2 py-1 pl-1 pr-1 ring-1 ring-ligne">
      <button type="button" onClick={onClick} title={hint} disabled={!onClick} className="inline-flex items-center gap-2 rounded-full pr-2 text-lg font-semibold enabled:hover:text-or-clair">
        <Avatar avatar={player.avatar} team={player.team} size={34} />
        {player.nickname}
      </button>
      {onKick && (
        <button type="button" onClick={onKick} aria-label={`Exclure ${player.nickname}`} title="Exclure" className="grid h-7 w-7 place-items-center rounded-full text-encre-3 opacity-0 transition hover:bg-rouge hover:text-white focus:opacity-100 group-hover:opacity-100">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </span>
  );
}

/* ------------------------------ Tableau des scores ------------------------------ */

function Scoreboard({ state, pub, command }: { state: GameState; pub: PublicState; command: (c: HostCommand) => void }) {
  const fam = state.mode === 'family-feud' ? state : null;
  const buzzTeam = fam?.buzzWinner ? (fam.players[fam.buzzWinner]?.team ?? null) : null;
  const n = pub.teams.length;
  const canGive = Boolean(fam && (fam.phase === 'ff-faceoff' || fam.phase === 'ff-play'));
  return (
    <div className="grid shrink-0 gap-2.5 px-6 pb-3 lg:px-10" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {pub.teams.map((t, i) => {
        const inControl = fam && (fam.phase === 'ff-play' || fam.phase === 'ff-steal') && fam.control === i && fam.stealTeam !== i;
        const stealing = fam?.phase === 'ff-steal' && fam.stealTeam === i;
        const tried = fam?.phase === 'ff-faceoff' && fam.faceoffTried.includes(i);
        const winner = fam?.phase === 'ff-round-end' && fam.roundWinner === i;
        const lit = Boolean(inControl || stealing || buzzTeam === i || winner);
        const compact = n > 4;
        const label = stealing ? 'Tente le vol' : inControl ? 'A la main' : winner ? 'Gagne la manche' : buzzTeam === i ? 'A buzzé' : `${t.members} joueur${t.members > 1 ? 's' : ''}`;
        return (
          <button
            key={i}
            type="button"
            disabled={!canGive}
            onClick={() => command({ type: 'ff-give-control', team: i })}
            title={canGive ? `Donner la main à ${t.name}` : undefined}
            className={cx('relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl text-left ring-1 transition', compact ? 'flex-col items-start gap-0 px-3 py-2' : 'px-4 py-2.5', lit ? 'animate-glow text-white ring-or-clair' : 'bg-surface/90 ring-ligne', canGive && !lit && 'hover:ring-2 hover:ring-or/60', tried && 'opacity-45')}
            style={lit ? { background: teamColor(i) } : { boxShadow: `inset 5px 0 0 ${teamColor(i)}` }}
            data-testid={`team-score-${i}`}
          >
            <span className="min-w-0 flex-1">
              <span className={cx('block truncate font-display font-bold leading-tight', compact ? 'text-lg' : 'text-xl')}>{t.name}</span>
              <span className={cx('block text-xs', lit ? 'text-white/80' : 'text-encre-2')}>{label}</span>
            </span>
            <span className={cx('font-display font-bold tabular-nums', compact ? 'text-3xl' : 'text-5xl', !lit && 'text-or-clair')} data-score>
              {fr(t.score)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ Quiz classique ------------------------------ */

function ClassicStage({ state, pub, now, command }: { state: ClassicState; pub: PublicState; now: number; command: (c: HostCommand) => void }) {
  const c = pub.classic!;
  const q = state.questions[state.index];
  const reveal = c.reveal;
  const remaining = remainingMs(pub, now) ?? 0;
  const variant = c.variant;
  const contenders = pub.players.filter(p => !p.kicked && !p.eliminated).length;
  const buzzer = c.buzz.current ? pub.players.find(p => p.id === c.buzz.current) : null;

  if (state.phase === 'leaderboard') return <Leaderboard pub={pub} title={`Classement après ${state.index + 1} question${state.index ? 's' : ''} sur ${state.questions.length}`} />;
  if (variant === 'qui-suis-je' && state.phase !== 'intro') return <WhoStage state={state} pub={pub} now={now} command={command} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[clamp(0.5rem,2vh,1.25rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3 text-lg">
        <span className="font-display text-xl font-semibold text-or">
          Question {state.index + 1} sur {state.questions.length}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {VARIANT_LABEL[variant] && <Tag tone="gold">{VARIANT_LABEL[variant]}</Tag>}
          {state.settings.format === 'mort-subite' && <Tag tone="red">Mort subite : {contenders} en jeu</Tag>}
          {state.phase === 'open' && !isBuzzVariant(variant) && (
            <Tag>
              <span data-testid="answered-count">
                {c.answeredCount} / {contenders}
              </span>{' '}
              réponses
            </Tag>
          )}
          {state.phase === 'open' && <Tag>Vaut {fr(pointsFor(state, now))} points</Tag>}
        </span>
      </div>

      <Card className="flex min-h-[clamp(5rem,16vh,9rem)] animate-in items-center justify-center px-10 py-[clamp(0.75rem,2.5vh,1.5rem)] text-center">
        <h2 className="text-[clamp(1.75rem,min(4.2vw,7vh),3.75rem)] font-bold leading-tight tracking-tight text-balance" data-testid="question-prompt">
          {q.prompt}
        </h2>
      </Card>

      {state.phase === 'intro' && (
        <div className="mx-auto mt-6 h-2 w-full max-w-2xl overflow-hidden rounded-full bg-ligne">
          <div className="h-full origin-left bg-or" style={{ animation: `grow ${INTRO_MS}ms linear forwards` }} />
          <style>{'@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}'}</style>
        </div>
      )}

      {variant === 'indices' && state.phase !== 'intro' && (
        <ol className="mx-auto grid w-full max-w-5xl gap-2">
          {Array.from({ length: c.question?.clueCount ?? 0 }, (_, i) => {
            const text = c.question?.clues[i];
            return (
              <li key={i} className={cx('flex items-center gap-4 rounded-xl px-5 py-3 text-2xl', text ? 'animate-in bg-surface font-semibold ring-1 ring-ligne' : 'bg-white/5 text-encre-3')}>
                <span className="w-24 shrink-0 text-base font-semibold text-or-clair">Indice {i + 1}</span>
                <span>{text ?? '…'}</span>
              </li>
            );
          })}
        </ol>
      )}

      {state.phase !== 'intro' && (
        <div className="grid flex-1 grid-cols-[auto_1fr] items-center gap-8">
          <div className="flex w-[clamp(100px,20vh,160px)] flex-col items-center gap-3">
            {state.phase === 'open' && <Countdown remaining={remaining} total={c.question?.timeLimitMs ?? 1} size={Math.round(Math.min(150, Math.max(96, (typeof window === 'undefined' ? 900 : window.innerHeight) * 0.18)))} />}
            {state.phase === 'open' && variant === 'buzzer' && (
              <p className="text-center text-lg font-semibold" data-testid="buzz-status">
                {buzzer ? (
                  <>
                    {buzzer.nickname} répond
                    <span className="block text-sm font-normal text-encre-2">
                      {Math.max(0, Math.ceil(((c.buzz.deadline ?? now) - now) / 1000))} s sur {BUZZ_ANSWER_MS / 1000}
                    </span>
                  </>
                ) : (
                  'Buzzers ouverts'
                )}
              </p>
            )}
          </div>
          {variant === 'vrai-faux' ? (
            <div className="grid grid-cols-2 gap-5">
              {q.choices.map((choice, i) => {
                const isCorrect = reveal && i === reveal.correct;
                return (
                  <div key={i} className={cx('flex min-h-[clamp(6rem,24vh,12rem)] flex-col items-center justify-center gap-2 rounded-3xl font-display text-[clamp(2.5rem,min(5vw,9vh),4.5rem)] font-bold text-white transition duration-500', reveal && !isCorrect && 'opacity-25 grayscale', isCorrect && 'ring-[6px] ring-or-clair ring-offset-4 ring-offset-fond')} style={{ background: TRUE_FALSE_COLORS[i] }}>
                    <TrueFalseMark index={i} className="h-[clamp(2.5rem,8vh,4rem)] w-[clamp(2.5rem,8vh,4rem)]" />
                    <span className="leading-none">{choice}</span>
                    {reveal && <span className="rounded-lg bg-black/25 px-3 py-0.5 font-sans text-xl tabular-nums">{reveal.counts[i]} réponse{reveal.counts[i] > 1 ? 's' : ''}</span>}
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-4">
            {q.choices.map((choice, i) => {
              const isCorrect = reveal && i === reveal.correct;
              const dim = reveal && !isCorrect;
              return (
                <div key={i} className={cx('relative flex items-center gap-5 rounded-2xl px-6 font-semibold text-white transition duration-500', reveal && (reveal.hadith || reveal.explanation) ? 'min-h-[clamp(2.75rem,8vh,4.5rem)] py-1.5 text-[clamp(1.2rem,min(2.2vw,3.6vh),1.875rem)]' : 'min-h-[clamp(4rem,13vh,7rem)] py-[clamp(0.5rem,2vh,1.25rem)] text-[clamp(1.4rem,min(2.6vw,4.6vh),2.25rem)]', dim && 'opacity-25 grayscale', isCorrect && 'ring-[6px] ring-or-clair ring-offset-4 ring-offset-fond')} style={{ background: ANSWER_COLORS[i] }}>
                  <Shape index={i} className="h-10 w-10 shrink-0 opacity-90" />
                  <span className="flex-1 leading-tight">{choice}</span>
                  {reveal && <span className="rounded-lg bg-black/25 px-3 py-1 text-2xl tabular-nums">{reveal.counts[i]}</span>}
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {reveal && (reveal.hadith || reveal.source || reveal.explanation || state.settings.format === 'mort-subite') && (
        <div className="mx-auto grid w-full max-w-6xl animate-in gap-3">
          {(reveal.hadith || reveal.source || reveal.explanation) && (
            <Card className="py-[clamp(0.5rem,1.8vh,1.25rem)]">
              {reveal.hadith && (
                <>
                  <p className="line-clamp-1 font-arabic text-[clamp(1.2rem,3.4vh,1.875rem)] leading-loose text-or-clair" dir="rtl" lang="ar">
                    {reveal.hadith.textAr}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[clamp(1rem,2.7vh,1.5rem)] leading-snug">{reveal.hadith.textFr}</p>
                </>
              )}
              {reveal.explanation && <p className="line-clamp-3 text-[clamp(1rem,2.9vh,1.5rem)] leading-snug">{reveal.explanation}</p>}
              {reveal.source && <p className="mt-2 text-lg font-semibold text-or">{reveal.source.label}</p>}
            </Card>
          )}
          {state.settings.format === 'mort-subite' && (
            <p className="text-center text-2xl font-semibold text-rouge">
              {reveal.eliminated.length
                ? `Éliminés : ${pub.players
                    .filter(p => reveal.eliminated.includes(p.id))
                    .map(p => p.nickname)
                    .join(', ')}`
                : 'Personne n’est éliminé.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Qui suis-je ? : les indices au centre, puis qui a la parole ou la réponse. */
function WhoStage({ state, pub, now, command }: { state: ClassicState; pub: PublicState; now: number; command: (c: HostCommand) => void }) {
  const c = pub.classic!;
  const q = state.questions[state.index];
  const reveal = c.reveal;
  const winner = reveal ? pub.players.find(p => reveal.results[p.id]?.correct) : null;
  const total = c.question?.clueCount ?? q.clues?.length ?? 3;
  const shown = c.question?.clues.length ?? 0;
  const remaining = remainingMs(pub, now);
  const canAdvance = state.phase === 'open' && !c.buzz.current;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[clamp(0.5rem,2vh,1.25rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3 text-lg">
        <span className="font-display text-xl font-semibold text-or">
          Énigme {state.index + 1} sur {state.questions.length}
        </span>
        {state.phase === 'open' && <Tag>Vaut {fr(pointsFor(state, now))} points</Tag>}
      </div>
      <h2 className="text-center font-display text-[clamp(1.75rem,min(3.4vw,6vh),3rem)] font-bold leading-tight text-or-clair" data-testid="question-prompt">
        {q.prompt}
      </h2>
      <ol className="mx-auto grid w-full max-w-6xl gap-[clamp(0.4rem,1.2vh,0.75rem)]" data-testid="clues">
        {Array.from({ length: total }, (_, i) => {
          const text = reveal ? q.clues?.[i] : c.question?.clues[i];
          const next = !text && i === shown && canAdvance;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!next}
                onClick={() => command({ type: 'next-clue' })}
                className={cx('flex w-full items-center gap-4 rounded-2xl px-5 py-[clamp(0.4rem,1.4vh,0.85rem)] text-left text-[clamp(1.1rem,min(2.1vw,3.6vh),2rem)] leading-snug', text ? 'animate-in bg-surface font-semibold ring-1 ring-ligne' : 'bg-white/5 text-encre-3', next && 'ring-1 ring-or/40 hover:bg-or-voile hover:text-or-clair')}
                data-testid={`clue-${i}`}
              >
                <span className="grid h-[clamp(2rem,5vh,2.75rem)] w-[clamp(2rem,5vh,2.75rem)] shrink-0 place-items-center rounded-full or-brosse font-display text-lg font-bold text-sombre">{i + 1}</span>
                <span>{text ?? (next ? 'Cliquer pour dévoiler l’indice' : '…')}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mx-auto mt-auto grid w-full max-w-6xl grid-cols-[auto_1fr] items-center gap-6">
        <div className="w-[clamp(90px,16vh,130px)]">{state.phase === 'open' && remaining !== null && <Countdown remaining={remaining} total={c.question?.timeLimitMs ?? 1} size={Math.round(Math.min(130, Math.max(90, (typeof window === 'undefined' ? 900 : window.innerHeight) * 0.15)))} />}</div>
        {reveal ? (
          <div className="cadre-or flex min-h-[clamp(4.5rem,14vh,8rem)] animate-in flex-col items-center justify-center gap-1 rounded-3xl bg-emeraude-nuit px-6 py-2 text-center" data-testid="who-answer">
            <span className="text-lg text-encre-2">La réponse</span>
            <span className="font-display text-[clamp(2rem,min(4.5vw,8vh),4rem)] font-bold leading-tight text-or-clair">{q.choices[reveal.correct]}</span>
            <span className="text-lg text-encre-2">{winner ? `Trouvé par ${winner.nickname}, +${fr(reveal.results[winner.id].points)} points` : 'Personne n’a trouvé.'}</span>
          </div>
        ) : (
          <WhoBuzzPanel pub={pub} state={state} />
        )}
      </div>
    </div>
  );
}

/** Qui suis-je ? : qui a la parole, et qui ne peut plus buzzer. */
function WhoBuzzPanel({ pub, state }: { pub: PublicState; state: ClassicState }) {
  const c = pub.classic!;
  const buzzer = c.buzz.current ? pub.players.find(p => p.id === c.buzz.current) : null;
  const teamName = (t: number | null) => (t === null ? null : (pub.teams[t]?.name ?? null));
  const teamGame = state.settings.teamCount > 0;
  const lockedTeams = teamGame ? pub.teams.map((t, i) => ({ ...t, i })).filter(t => t.members > 0 && pub.players.filter(p => p.team === t.i && !p.kicked).every(p => c.buzz.locked.includes(p.id))) : [];
  const lockedPlayers = teamGame ? [] : pub.players.filter(p => c.buzz.locked.includes(p.id));
  const locked = [...lockedTeams.map(t => t.name), ...lockedPlayers.map(p => p.nickname)];
  return (
    <div className="cadre-or flex min-h-[clamp(4.5rem,14vh,8rem)] flex-col items-center justify-center gap-2 rounded-3xl bg-emeraude-nuit px-6 py-2 text-center" data-testid="who-panel">
      {buzzer ? (
        <>
          <span className="flex items-center gap-3">
            <Avatar avatar={buzzer.avatar} team={buzzer.team} size={56} />
            <span className="font-display text-[clamp(1.75rem,min(3.6vw,6vh),3rem)] font-bold text-or-clair">{buzzer.nickname} répond</span>
          </span>
          {teamName(buzzer.team) && <span className="text-xl text-encre-2">pour {teamName(buzzer.team)}</span>}
        </>
      ) : (
        <span className="font-display text-[clamp(1.75rem,min(3.6vw,6vh),3rem)] font-bold text-or-clair">Buzzez dès que vous avez trouvé !</span>
      )}
      {locked.length > 0 && <span className="text-lg text-rouge">Ne peut plus buzzer : {locked.join(', ')}</span>}
    </div>
  );
}

function Tag({ children, tone }: { children: ReactNode; tone?: 'gold' | 'red' }) {
  return <span className={cx('rounded-full px-3.5 py-1 text-base font-semibold', tone === 'gold' ? 'bg-or-voile text-or-clair ring-1 ring-or/40' : tone === 'red' ? 'bg-rouge-voile text-rouge ring-1 ring-rouge/40' : 'bg-surface text-encre ring-1 ring-ligne')}>{children}</span>;
}

function Leaderboard({ pub, title }: { pub: PublicState; title: string }) {
  const top = ranking(pub.players).slice(0, 8);
  const teams = teamRanking(pub.teams);
  return (
    <div className={cx('mx-auto grid w-full flex-1 content-center gap-10', pub.teams.length ? 'max-w-6xl lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : 'max-w-3xl')}>
      <div>
        <h2 className="mb-5 font-display text-4xl font-bold text-or-clair">{title}</h2>
        <ol className="grid gap-2">
          {top.map((p, i) => (
            <li key={p.id} className={cx('flex animate-in items-center gap-4 rounded-xl px-5 py-3 text-2xl ring-1', i === 0 ? 'bg-or-voile ring-or/50' : 'bg-surface/90 ring-ligne')} style={{ animationDelay: `${i * 50}ms` }}>
              <span className="w-8 text-center font-bold text-encre-2">{i + 1}</span>
              <Avatar avatar={p.avatar} team={p.team} size={40} />
              <span className={cx('flex-1 truncate font-semibold', p.eliminated && 'text-encre-3 line-through')}>{p.nickname}</span>
              <span className="font-display font-bold tabular-nums text-or-clair">{fr(p.score)}</span>
            </li>
          ))}
        </ol>
      </div>
      {pub.teams.length > 0 && (
        <div>
          <h2 className="mb-5 font-display text-4xl font-bold text-or-clair">Équipes</h2>
          <ol className="grid gap-2">
            {teams.map((t, i) => (
              <li key={t} className="flex animate-in items-center gap-4 rounded-xl px-5 py-3 text-2xl text-white" style={{ background: teamColor(t), animationDelay: `${i * 50}ms` }}>
                <span className="w-6 font-bold text-white/80">{i + 1}</span>
                <span className="flex-1 truncate font-semibold">{pub.teams[t].name}</span>
                <span className="font-display font-bold tabular-nums">{fr(pub.teams[t].score)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-encre-2">Moyenne des points par joueur.</p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Une famille en or ------------------------------ */

function FamilyStage({ state, pub, command }: { state: FamilyState; pub: PublicState; command: (c: HostCommand) => void }) {
  const f = pub.family!;
  const q = state.questions[state.index];
  const judge = canJudge(pub);
  const twoCols = q.answers.length > 4;
  const rows = twoCols ? Math.ceil(q.answers.length / 2) : q.answers.length;
  const showPot = state.phase !== 'ff-round-end';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[clamp(0.5rem,2vh,1.25rem)]">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-lg">
        <span className="font-display text-xl font-semibold text-or">
          Manche {state.index + 1} sur {state.questions.length}
        </span>
        <span className="rounded-full bg-or-voile px-5 py-1.5 text-xl font-semibold text-or-clair ring-1 ring-or/40" data-testid="ff-status">
          {statusLine(state, pub)}
        </span>
        <span className="flex items-center justify-end gap-3">
          {f.multiplier > 1 && <Tag tone="gold">Points × {f.multiplier}</Tag>}
          <Strikes count={state.strikes} max={state.settings.maxStrikes} />
        </span>
      </div>

      <h2 className="text-center text-[clamp(1.75rem,min(4.2vw,7vh),3.5rem)] font-bold leading-tight tracking-tight text-balance" data-testid="question-prompt">
        {q.prompt}
      </h2>

      <div className="cadre-or mx-auto mb-2 flex min-h-0 w-full max-w-6xl flex-1 flex-col rounded-3xl bg-emeraude-nuit p-[clamp(0.75rem,2vh,1.25rem)]" style={{ maxHeight: `${rows * 5 + 5}rem` }}>
        <ol className={cx('grid min-h-0 flex-1 gap-[clamp(0.4rem,1.2vh,0.65rem)]', twoCols && 'grid-cols-2')} style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
          {f.slots.map((slot, i) => {
            const shown = slot.text !== null;
            return (
              <li key={i} className="min-h-0" style={{ perspective: 900, ['--flip-delay' as string]: state.phase === 'ff-round-end' && !slot.earned ? `${i * 110}ms` : '0ms' }}>
                <button
                  type="button"
                  onClick={() => command({ type: 'ff-reveal', index: i })}
                  disabled={shown || !(judge || state.phase === 'ff-round-end')}
                  title={shown ? undefined : `Valider la réponse ${i + 1} (touche ${i + 1})`}
                  className={cx(
                    'flex h-full min-h-10 w-full items-center gap-4 rounded-xl px-4 text-left text-[clamp(1.25rem,3.6vh,2rem)] font-semibold transition',
                    shown ? cx('animate-flip [animation-delay:var(--flip-delay)]', slot.earned ? 'bg-ivoire text-sombre' : 'bg-white/5 text-encre-2') : 'bg-gradient-to-b from-emeraude to-[#0a3a2c] text-white ring-1 ring-inset ring-or/15 enabled:hover:ring-or/60',
                  )}
                  data-testid={`slot-${i}`}
                >
                  <span className={cx('grid aspect-square h-[min(2.75rem,80%)] shrink-0 place-items-center rounded-full text-[clamp(1rem,2.4vh,1.25rem)] font-bold', shown ? (slot.earned ? 'bg-sombre/10 text-sombre' : 'bg-white/10') : 'or-brosse text-sombre')}>{i + 1}</span>
                  <span className="flex-1 truncate">{slot.text ?? ''}</span>
                  {slot.points !== null && <span className={cx('w-16 rounded-lg py-1 text-center text-2xl font-bold tabular-nums', slot.earned ? 'or-brosse font-display text-sombre' : 'font-display text-encre-2')}>{slot.points}</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-[clamp(0.5rem,1.5vh,1rem)] flex shrink-0 items-center justify-between px-1 text-white/80">
          <span className="text-base">{judge ? 'Cliquez une réponse donnée à l’oral pour la valider.' : ' '}</span>
          <span className="text-lg" data-testid="pot">
            {showPot ? (
              <>
                Cagnotte <b className="ml-1 font-display text-4xl text-or-clair tabular-nums">{f.pot}</b>
              </>
            ) : (
              f.roundWinner !== null && (
                <>
                  {pub.teams[f.roundWinner]?.name} <b className="ml-1 font-display text-4xl text-or-clair tabular-nums">+{f.roundPoints}</b>
                </>
              )
            )}
          </span>
        </div>
      </div>

    </div>
  );
}

function statusLine(state: FamilyState, pub: PublicState): string {
  const f = pub.family!;
  const name = (t: number | null | undefined) => (t === null || t === undefined ? '' : state.settings.teamNames[t]);
  const buzzer = state.buzzWinner ? state.players[state.buzzWinner] : null;
  if (state.phase === 'ff-faceoff') {
    if (buzzer) return `${buzzer.nickname} (${name(buzzer.team)}) a buzzé en premier`;
    if (f.buzzOpen) return f.faceoffTried.length ? 'Raté ! Les autres équipes peuvent buzzer' : 'Buzzez !';
    return 'Face-à-face : préparez-vous à buzzer';
  }
  if (state.phase === 'ff-play') return `${name(state.control)} a la main`;
  if (state.phase === 'ff-steal') return state.stealTeam === null ? 'Vol ! La première équipe qui buzze peut voler la cagnotte' : `Vol ! ${name(state.stealTeam)} a une seule chance`;
  return state.roundWinner !== null ? `${name(state.roundWinner)} remporte la manche` : '';
}

function Strikes({ count, max }: { count: number; max: number }) {
  const total = max || Math.max(count, 3);
  return (
    <span className="flex gap-1.5" aria-label={`${count} erreur${count > 1 ? 's' : ''} sur ${total}`} data-testid="strikes">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx('grid h-10 w-10 place-items-center rounded-lg', i < count ? 'animate-shake bg-rouge text-white' : 'bg-surface text-ligne ring-1 ring-ligne')}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </span>
      ))}
    </span>
  );
}

/* --------------------------------- Podium --------------------------------- */

function Podium({ state, pub }: { state: GameState; pub: PublicState }) {
  const players = ranking(pub.players);
  const teams = teamRanking(pub.teams);
  const teamsFirst = state.settings.teamCount > 0;
  const top = teamsFirst
    ? teams.slice(0, 3).map(t => ({ key: `t${t}`, label: pub.teams[t].name, score: pub.teams[t].score, color: teamColor(t), avatars: players.filter(p => p.team === t).slice(0, 6) }))
    : players.slice(0, 3).map(p => ({ key: p.id, label: p.nickname, score: p.score, color: teamColor(p.team), avatars: [p] }));
  const order = [top[1], top[0], top[2]];
  const rank = [2, 1, 3];
  // Mise en scène : 3e, puis 2e, puis 1er.
  const delay = [1100, 2100, 300];
  const heights = ['h-[clamp(4.5rem,16vh,11rem)]', 'h-[clamp(6rem,23vh,15rem)]', 'h-[clamp(3.5rem,11vh,8rem)]'];
  const others = teamsFirst ? teams.slice(3).map(t => ({ key: `t${t}`, label: pub.teams[t].name, score: pub.teams[t].score })) : players.slice(3, 11).map(p => ({ key: p.id, label: p.nickname, score: p.score }));

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-[clamp(0.5rem,2.2vh,1.75rem)] overflow-hidden">
      <GoldDust />
      <h2 className="animate-in text-center font-display text-[clamp(2.25rem,min(6vw,9vh),5.5rem)] font-bold leading-tight text-or-clair" style={{ animationDelay: '2.8s' }} data-testid="podium-title">
        {top[0] ? `${top[0].label} l’emporte` : 'Bravo à tous'}
      </h2>
      <div className="flex items-end gap-[clamp(0.5rem,1.5vw,1.25rem)]">
        {order.map((p, i) =>
          p ? (
            <div key={p.key} className="flex w-[clamp(11rem,19vw,16rem)] flex-col items-center gap-2">
              <div className="flex animate-in flex-col items-center gap-1 text-center" style={{ animationDelay: `${delay[i] + 350}ms` }}>
                <span className="flex -space-x-2">
                  {p.avatars.map(a => (
                    <Avatar key={a.id} avatar={a.avatar} team={a.team} size={teamsFirst ? 32 : i === 1 ? 60 : 48} className="ring-2 ring-fond" />
                  ))}
                </span>
                <span className="max-w-full truncate font-display text-[clamp(1.25rem,min(2.4vw,4vh),2rem)] font-bold leading-tight">{p.label}</span>
                <span className="font-display text-[clamp(1rem,2.6vh,1.25rem)] tabular-nums text-or-clair">{fr(p.score)} points</span>
              </div>
              <div
                className={cx('arche grid w-full origin-bottom place-items-center pt-[2vh] font-display text-[clamp(2.25rem,min(6vw,9vh),5rem)] font-bold text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.3),0_30px_60px_-30px_rgb(0_0_0/0.9)]', heights[i], i === 1 && 'ring-2 ring-or-clair')}
                style={{ background: i === 1 ? `linear-gradient(180deg, color-mix(in srgb, ${p.color} 85%, white), ${p.color})` : p.color, animation: `podium-rise 0.7s cubic-bezier(0.2,0.9,0.3,1.15) ${delay[i]}ms both` }}
              >
                {rank[i]}
              </div>
            </div>
          ) : (
            <div key={i} className="w-[clamp(11rem,19vw,16rem)]" />
          ),
        )}
      </div>
      {others.length > 0 && (
        <ol className="flex max-w-5xl animate-in flex-wrap justify-center gap-2" style={{ animationDelay: '3.2s' }}>
          {others.map((o, i) => (
            <li key={o.key} className="rounded-full bg-surface/90 px-4 py-1.5 text-lg ring-1 ring-ligne">
              <span className="font-display text-or">{i + 4}e</span> <b>{o.label}</b> <span className="tabular-nums text-encre-2">{fr(o.score)}</span>
            </li>
          ))}
        </ol>
      )}
      {teamsFirst && players[0] && state.mode === 'classic' && (
        <p className="animate-in text-xl text-encre-2" style={{ animationDelay: '3.2s' }}>
          Meilleur joueur : <b className="text-encre">{players[0].nickname}</b>, {fr(players[0].score)} points
        </p>
      )}
      <p className="animate-in font-arabic text-[clamp(1.5rem,4.5vh,3rem)] leading-normal text-or" dir="rtl" lang="ar" style={{ animationDelay: '3.4s' }}>
        بَارَكَ اللَّهُ فِيكُمْ
      </p>
      <style>{'@keyframes podium-rise{from{transform:scaleY(0);opacity:0}to{transform:scaleY(1);opacity:1}}'}</style>
    </div>
  );
}

/** Paillettes dorées qui tombent doucement derrière le podium (désactivées si l'animation est réduite). */
function GoldDust() {
  const bits = Array.from({ length: 36 }, (_, i) => {
    const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
    return { left: `${r(1) * 100}%`, size: 4 + r(2) * 7, delay: r(3) * 6, duration: 6 + r(4) * 6, round: r(5) > 0.5, gold: r(6) > 0.25 };
  });
  return (
    <div className="pointer-events-none absolute inset-0 motion-reduce:hidden" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className={cx('absolute -top-4 block', b.round ? 'rounded-full' : 'rotate-45')}
          style={{ left: b.left, width: b.size, height: b.size, background: b.gold ? 'var(--color-or-clair)' : 'var(--color-vert)', opacity: 0.75, animation: `dust-fall ${b.duration}s linear ${b.delay + 2}s infinite both` }}
        />
      ))}
      <style>{'@keyframes dust-fall{from{transform:translateY(-2vh) rotate(0)}to{transform:translateY(105vh) rotate(540deg)}}'}</style>
    </div>
  );
}

/* ------------------------------ Pupitre de l'animateur ------------------------------ */

function ControlBar({ state, pub, command, onRemote }: { state: GameState; pub: PublicState; command: (c: HostCommand) => void; onRemote: () => void }) {
  const paused = state.pausedAt !== null;
  const main = mainAction(pub);
  const playing = state.phase !== 'lobby' && state.phase !== 'podium';
  const judge = canJudge(pub);
  return (
    <footer className="relative z-[60] flex shrink-0 items-center gap-4 border-t border-or/20 bg-nuit/80 px-6 py-3 lg:px-10">
      <div className="flex shrink-0 items-center gap-1">
        {playing && (
          <Button variant="secondary" size="sm" onClick={() => command(paused ? { type: 'resume' } : { type: 'pause' })}>
            {paused ? 'Reprendre' : 'Pause'} <Kbd>P</Kbd>
          </Button>
        )}
        <Button variant="quiet" size="sm" onClick={onRemote}>
          Télécommande
        </Button>
        {playing && (
          <Button variant="quiet" size="sm" onClick={() => confirm('Terminer la partie maintenant ?') && command({ type: 'end' })}>
            Terminer
          </Button>
        )}
      </div>
      <p className="min-w-0 flex-1 text-center text-sm text-encre-2" data-testid="host-hint">
        {hostHint(pub)}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        {judge && (
          <Button variant="danger" size="lg" onClick={() => command({ type: 'ff-strike' })}>
            Erreur <Kbd onDark>X</Kbd>
          </Button>
        )}
        {main?.command.type === 'next-clue' && (
          <Button variant="secondary" size="lg" onClick={() => command({ type: 'reveal' })}>
            Révéler la réponse <Kbd>R</Kbd>
          </Button>
        )}
        {main && (
          <Button size="lg" onClick={() => command(main.command)} data-testid="main-action" disabled={state.phase === 'lobby' && state.questions.length === 0}>
            {main.label} <Kbd onDark>{main.key}</Kbd>
          </Button>
        )}
        {state.phase === 'podium' && (
          <Link href="/animer">
            <Button size="lg">Nouvelle partie</Button>
          </Link>
        )}
      </div>
    </footer>
  );
}

function RemoteDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  const demo = getBackend().kind === 'demo';
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="remote-title" onClick={onClose}>
      <div className="w-full max-w-lg" onClick={e => e.stopPropagation()}>
        <Card>
          <h2 id="remote-title" className="font-display text-3xl font-bold text-or-clair">
            Télécommande sur téléphone
          </h2>
          <p className="mt-2 text-encre-2">Pilotez la partie depuis votre téléphone : réponses attendues, validation, erreurs, buzzers et passage à la suite. Ce lien donne le contrôle de la partie : ne le partagez pas.</p>
          {demo ? (
            <p className="mt-4 rounded-xl bg-or-voile p-3 text-sm">En mode démo, la télécommande s’ouvre dans un autre onglet de ce navigateur.</p>
          ) : shown ? (
            <div className="mt-5 grid place-items-center gap-3">
              <div className="rounded-2xl bg-white p-3">
                <QRCodeSVG value={url} size={220} marginSize={0} fgColor="#061b15" />
              </div>
              <p className="text-sm text-encre-2">Scannez, puis fermez cette fenêtre.</p>
            </div>
          ) : (
            <div className="mt-5 rounded-xl bg-rouge-voile p-4 text-sm">
              Le QR code sera visible par toute la salle si l’écran est projeté. Coupez l’image du vidéoprojecteur avant de l’afficher.
              <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => setShown(true)}>
                Afficher le QR code
              </Button>
            </div>
          )}
          <div className="mt-5 flex justify-between gap-3">
            <a href={url} target="_blank" rel="noopener" className="inline-flex h-11 items-center rounded-xl px-3 font-semibold text-or-clair hover:bg-vert-voile">
              Ouvrir dans un onglet
            </a>
            <Button variant="secondary" onClick={onClose}>
              Fermer
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

function subtitle(state: GameState): string {
  const mode = state.mode === 'family-feud' ? 'Une famille en or' : state.settings.format === 'vrai-faux' ? 'Vrai ou faux' : state.settings.format === 'qui-suis-je' ? 'Qui suis-je ?' : 'Quiz';
  const level = DIFFICULTY_RULES[state.settings.difficulty].label.toLowerCase();
  return state.title === mode ? `Niveau ${level}` : `${mode}, niveau ${level}`;
}
