'use client';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { ANSWER_COLORS, Button, Countdown, cx, edge, Logo, PausedOverlay, Pin, Plaque, Shape, Spinner, teamColor, useNow } from '@/components/ui';
import { getBackend } from '@/features/backend';
import { BUZZ_ANSWER_MS, INTRO_MS, pointsFor, ranking, remainingMs, teamRanking, toPublic } from '@/features/game/engine';
import { DIFFICULTY_RULES, type ClassicState, type FamilyState, type GameState, type HostCommand, type PublicPlayer, type PublicState } from '@/features/game/types';
import { useHostGame } from './useHostGame';

const noopSubscribe = () => () => {};
const VARIANT_LABEL = { standard: null, rapide: 'Manche rapide, points × 1,5', buzzer: 'Duel de buzzers', indices: 'Indices progressifs' } as const;

export function HostScreen({ roomId }: { roomId: string }) {
  const { status, state, command, now } = useHostGame(roomId);
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => '');

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (!state || ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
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
        <Plaque className="max-w-md text-center">
          <p className="font-display text-2xl font-extrabold">Partie indisponible</p>
          <p className="mt-2 text-ivoire/75">{status.kind === 'error' ? status.message : ''}</p>
          <Link href="/animer">
            <Button className="mt-6">Créer une nouvelle partie</Button>
          </Link>
        </Plaque>
      </div>
    );

  const pub = toPublic(state);
  const active = pub.players.filter(p => !p.kicked).length;
  const showScoreboard = state.settings.teamCount > 0 && state.phase !== 'lobby' && state.phase !== 'podium';

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-6 px-6 py-3 lg:px-10">
        <Logo size={44} />
        <div className="min-w-0 text-center">
          <p className="truncate font-display text-2xl font-extrabold">{state.title}</p>
          <p className="text-sm text-lanterne-2/90">{subtitle(state)}</p>
        </div>
        <div className="min-w-32 text-right">
          {state.phase !== 'lobby' && (
            <>
              <p className="text-sm text-ivoire/65">Code de la partie</p>
              <Pin pin={state.pin} className="text-2xl" />
              <p className="text-sm text-ivoire/65">
                {active} joueur{active > 1 ? 's' : ''}
              </p>
            </>
          )}
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-3 lg:px-10">
        {state.phase === 'lobby' ? (
          <Lobby state={state} pub={pub} joinUrl={`${origin}/jouer/${state.pin}`} command={command} />
        ) : state.phase === 'podium' ? (
          <Podium state={state} pub={pub} />
        ) : state.mode === 'classic' ? (
          <ClassicStage state={state} pub={pub} now={now} />
        ) : (
          <FamilyStage state={state} pub={pub} command={command} />
        )}
      </main>

      {showScoreboard && <Scoreboard state={state} pub={pub} command={command} />}
      <ControlBar state={state} command={command} roomId={roomId} />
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
    <div className="grid flex-1 gap-8 py-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      <Plaque className="flex flex-col items-center justify-center gap-4 text-center">
        <p className="text-2xl">
          Allez sur <span className="font-bold text-lanterne-2">{host}</span>
          <br />
          et entrez le code
        </p>
        <div className="rounded-3xl bg-ivoire px-6 py-3 text-encre shadow-[0_8px_0_0_color-mix(in_srgb,var(--color-ivoire)_55%,black)]" data-testid="room-pin">
          <Pin pin={state.pin} className="text-7xl xl:text-8xl" />
        </div>
        <div className="mt-2 rounded-3xl bg-white p-4">{joinUrl && <QRCodeSVG value={joinUrl} size={210} marginSize={0} fgColor="#0b1230" />}</div>
        <p className="text-ivoire/70">ou scannez le QR code</p>
      </Plaque>

      <div className="flex min-h-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="font-display text-4xl font-extrabold">
            {players.length} joueur{players.length > 1 ? 's' : ''}
          </p>
          <Button size="xl" variant="gold" onClick={() => command({ type: 'start' })} disabled={state.questions.length === 0}>
            Lancer la partie
          </Button>
        </div>
        {teams > 0 ? (
          <div className={cx('grid flex-1 content-start gap-3', teams <= 2 ? 'md:grid-cols-2' : 'grid-cols-2 xl:grid-cols-4')}>
            {Array.from({ length: teams }, (_, t) => (
              <div key={t} className="rounded-3xl bg-plateau/80 p-4 ring-2" style={{ ['--tw-ring-color' as string]: teamColor(t) }}>
                <p className="mb-3 flex items-center justify-between gap-2 font-display text-xl font-extrabold" style={{ color: teamColor(t) }}>
                  <span className="truncate">{state.settings.teamNames[t]}</span>
                  <span className="text-ivoire/60">{players.filter(p => p.team === t).length}</span>
                </p>
                <ul className="flex flex-wrap gap-2">
                  {players
                    .filter(p => p.team === t)
                    .map(p => (
                      <li key={p.id}>
                        <PlayerChip player={p} onClick={() => command({ type: 'set-team', playerId: p.id, team: (t + 1) % teams })} onKick={() => command({ type: 'kick', playerId: p.id })} hint="Cliquer pour changer d’équipe" />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 rounded-3xl bg-plateau/60 p-5 ring-1 ring-white/10">
            {players.length === 0 ? (
              <p className="grid h-full min-h-40 place-items-center text-2xl text-ivoire/55">Les joueurs apparaîtront ici dès qu’ils entreront le code.</p>
            ) : (
              <ul className="flex flex-wrap gap-2.5">
                {players.map(p => (
                  <li key={p.id}>
                    <PlayerChip player={p} onKick={() => command({ type: 'kick', playerId: p.id })} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function PlayerChip({ player, onClick, onKick, hint }: { player: PublicPlayer; onClick?: () => void; onKick?: () => void; hint?: string }) {
  return (
    <span className="group inline-flex animate-pop items-center rounded-full bg-nuit-2/80 py-1 pl-1 pr-1 text-lg ring-1 ring-white/15">
      <button type="button" onClick={onClick} title={hint} className={cx('inline-flex items-center gap-2 rounded-full px-2 py-0.5', onClick && 'hover:bg-white/10')}>
        <span className="grid h-8 w-8 place-items-center rounded-full text-lg" style={{ background: teamColor(player.team) }}>
          {player.avatar}
        </span>
        <span className="font-bold">{player.nickname}</span>
      </button>
      {onKick && (
        <button type="button" onClick={onKick} aria-label={`Exclure ${player.nickname}`} title="Exclure" className="grid h-7 w-7 place-items-center rounded-full text-sm text-ivoire/40 opacity-0 transition hover:bg-corail hover:text-encre focus:opacity-100 group-hover:opacity-100">
          ✕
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
  return (
    <div className="grid shrink-0 gap-2.5 px-6 pb-3 lg:px-10" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {pub.teams.map((t, i) => {
        const inControl = fam && (fam.phase === 'ff-play' || fam.phase === 'ff-steal') && fam.control === i && fam.stealTeam !== i;
        const stealing = fam?.phase === 'ff-steal' && fam.stealTeam === i;
        const tried = fam?.phase === 'ff-faceoff' && fam.faceoffTried.includes(i);
        const winner = fam?.phase === 'ff-round-end' && fam.roundWinner === i;
        const lit = Boolean(inControl || stealing || buzzTeam === i || winner);
        const canGive = Boolean(fam && (fam.phase === 'ff-faceoff' || fam.phase === 'ff-play'));
        const compact = n > 4;
        return (
          <button
            key={i}
            type="button"
            disabled={!canGive}
            onClick={() => canGive && command({ type: 'ff-give-control', team: i })}
            title={canGive ? `Donner la main à ${t.name}` : undefined}
            className={cx('relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl text-left transition', compact ? 'flex-col items-start gap-0 px-3 py-2' : 'px-4 py-2.5', lit ? '-translate-y-1 animate-glow text-encre' : 'bg-plateau/90 text-ivoire', tried && 'opacity-40')}
            style={lit ? { background: teamColor(i) } : { boxShadow: `inset 6px 0 0 ${teamColor(i)}` }}
            data-testid={`team-score-${i}`}
          >
            <span className="min-w-0 flex-1">
              <span className={cx('block truncate font-display font-extrabold leading-tight', compact ? 'text-base' : 'text-lg')}>{t.name}</span>
              <span className={cx('block text-xs', lit ? 'text-encre/75' : 'text-ivoire/60')}>{stealing ? 'Tente le vol' : inControl ? 'A la main' : winner ? 'Gagne la manche' : buzzTeam === i ? 'A buzzé' : `${t.members} joueur${t.members > 1 ? 's' : ''}`}</span>
            </span>
            <span className={cx('font-display font-extrabold tabular-nums', compact ? 'text-3xl' : 'text-4xl')} data-score>
              {t.score.toLocaleString('fr-FR')}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ Quiz classique ------------------------------ */

function ClassicStage({ state, pub, now: clock }: { state: ClassicState; pub: PublicState; now: () => number }) {
  const now = useNow(clock, 200);
  const c = pub.classic!;
  const q = state.questions[state.index];
  const reveal = c.reveal;
  const remaining = remainingMs(pub, now) ?? 0;
  const variant = c.variant;
  const contenders = pub.players.filter(p => !p.kicked && !p.eliminated).length;
  const buzzer = c.buzz.current ? pub.players.find(p => p.id === c.buzz.current) : null;

  if (state.phase === 'leaderboard') return <Leaderboard pub={pub} title={`Classement après ${state.index + 1} question${state.index ? 's' : ''}`} />;

  return (
    <div className="flex flex-1 flex-col gap-5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xl">
        <span className="font-display font-extrabold text-ivoire/80">
          Question {state.index + 1} sur {state.questions.length}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {VARIANT_LABEL[variant] && <Tag tone="gold">{VARIANT_LABEL[variant]}</Tag>}
          {state.settings.format === 'mort-subite' && <Tag tone="coral">Mort subite : {contenders} en jeu</Tag>}
          {state.phase === 'open' && variant !== 'buzzer' && (
            <Tag>
              <span data-testid="answered-count">
                {c.answeredCount} / {contenders}
              </span>{' '}
              réponses
            </Tag>
          )}
          {state.phase === 'open' && variant === 'indices' && <Tag>Vaut {pointsFor(state, now).toLocaleString('fr-FR')} points</Tag>}
        </span>
      </div>

      <Plaque className="flex min-h-36 animate-rise items-center justify-center text-center">
        <h2 className="font-display text-5xl font-extrabold leading-tight xl:text-6xl" data-testid="question-prompt">
          {q.prompt}
        </h2>
      </Plaque>

      {state.phase === 'intro' && (
        <div className="mx-auto mt-8 h-4 w-full max-w-2xl overflow-hidden rounded-full bg-white/10">
          <div className="h-full origin-left bg-lanterne" style={{ animation: `grow ${INTRO_MS}ms linear forwards` }} />
          <style>{'@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}'}</style>
        </div>
      )}

      {variant === 'indices' && state.phase !== 'intro' && (
        <ol className="mx-auto grid w-full max-w-5xl gap-2">
          {Array.from({ length: c.question?.clueCount ?? 0 }, (_, i) => {
            const text = c.question?.clues[i];
            return (
              <li key={i} className={cx('flex items-center gap-4 rounded-2xl px-5 py-3 text-2xl', text ? 'animate-rise bg-ivoire font-bold text-encre' : 'bg-plateau/50 text-ivoire/40')}>
                <span className="font-display font-extrabold">Indice {i + 1}</span>
                <span>{text ?? '…'}</span>
              </li>
            );
          })}
        </ol>
      )}

      {state.phase !== 'intro' && (
        <div className="grid flex-1 grid-cols-[auto_1fr] items-center gap-8">
          <div className="flex w-[160px] flex-col items-center gap-3">
            {state.phase === 'open' && <Countdown remaining={remaining} total={c.question?.timeLimitMs ?? 1} size={160} />}
            {state.phase === 'open' && variant === 'buzzer' && (
              <p className="text-center text-xl font-bold" data-testid="buzz-status">
                {buzzer ? (
                  <>
                    {buzzer.avatar} {buzzer.nickname} répond
                    <span className="block text-base text-ivoire/70">
                      {Math.max(0, Math.ceil(((c.buzz.deadline ?? now) - now) / 1000))} s sur {BUZZ_ANSWER_MS / 1000}
                    </span>
                  </>
                ) : (
                  'Buzzers ouverts'
                )}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {q.choices.map((choice, i) => {
              const isCorrect = reveal && i === reveal.correct;
              const dim = reveal && !isCorrect;
              return (
                <div key={i} className={cx('piece relative flex min-h-28 items-center gap-4 rounded-3xl px-6 py-5 font-display text-3xl font-extrabold text-encre transition duration-500 xl:text-4xl', dim && 'opacity-25 saturate-50', isCorrect && 'scale-[1.03] ring-8 ring-ivoire')} style={{ background: ANSWER_COLORS[i], ...edge(ANSWER_COLORS[i]) }}>
                  <Shape index={i} className="h-11 w-11 shrink-0" />
                  <span className="flex-1">{choice}</span>
                  {reveal && <span className="rounded-full bg-encre/80 px-3.5 py-1 text-2xl text-ivoire tabular-nums">{reveal.counts[i]}</span>}
                  {isCorrect && (
                    <span className="text-5xl" aria-label="Bonne réponse">
                      ✓
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {reveal && (reveal.hadith || reveal.source || reveal.explanation || state.settings.format === 'mort-subite') && (
        <div className="mx-auto grid w-full max-w-6xl animate-rise gap-3">
          {(reveal.hadith || reveal.source || reveal.explanation) && (
            <Plaque className="py-5">
              {reveal.hadith && (
                <>
                  <p className="line-clamp-2 font-arabic text-3xl leading-loose text-lanterne-2" dir="rtl" lang="ar">
                    {reveal.hadith.textAr}
                  </p>
                  <p className="mt-2 line-clamp-3 text-2xl leading-relaxed">{reveal.hadith.textFr}</p>
                </>
              )}
              {reveal.explanation && <p className="text-2xl">{reveal.explanation}</p>}
              {reveal.source && <p className="mt-2 text-xl font-bold text-lanterne">{reveal.source.label}</p>}
            </Plaque>
          )}
          {state.settings.format === 'mort-subite' && (
            <p className="text-center text-2xl font-bold text-corail">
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

function Tag({ children, tone }: { children: ReactNode; tone?: 'gold' | 'coral' }) {
  return <span className={cx('rounded-full px-4 py-1.5 font-bold', tone === 'gold' ? 'bg-lanterne text-encre' : tone === 'coral' ? 'bg-corail text-encre' : 'bg-plateau-2 text-ivoire')}>{children}</span>;
}

function Leaderboard({ pub, title }: { pub: PublicState; title: string }) {
  const top = ranking(pub.players).slice(0, 8);
  const teams = teamRanking(pub.teams);
  return (
    <div className={cx('mx-auto grid w-full flex-1 content-center gap-8 py-2', pub.teams.length ? 'max-w-6xl lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : 'max-w-3xl')}>
      <div>
        <h2 className="mb-5 font-display text-4xl font-extrabold">{title}</h2>
        <ol className="grid gap-2.5">
          {top.map((p, i) => (
            <li key={p.id} className={cx('flex animate-rise items-center gap-4 rounded-2xl px-5 py-3 text-2xl', i === 0 ? 'bg-lanterne text-encre' : 'bg-plateau/90')} style={{ animationDelay: `${i * 60}ms` }}>
              <span className="w-10 text-center font-display font-extrabold">{i + 1}</span>
              <span className="grid h-10 w-10 place-items-center rounded-full text-2xl" style={{ background: teamColor(p.team) }}>
                {p.avatar}
              </span>
              <span className={cx('flex-1 truncate font-bold', p.eliminated && 'line-through opacity-60')}>{p.nickname}</span>
              <span className="font-display font-extrabold tabular-nums">{p.score.toLocaleString('fr-FR')}</span>
            </li>
          ))}
        </ol>
      </div>
      {pub.teams.length > 0 && (
        <div>
          <h2 className="mb-5 font-display text-4xl font-extrabold">Équipes</h2>
          <ol className="grid gap-2.5">
            {teams.map((t, i) => (
              <li key={t} className="flex animate-rise items-center gap-4 rounded-2xl px-5 py-3 text-2xl text-encre" style={{ background: teamColor(t), animationDelay: `${i * 60}ms` }}>
                <span className="w-8 font-display font-extrabold">{i + 1}</span>
                <span className="flex-1 truncate font-bold">{pub.teams[t].name}</span>
                <span className="font-display font-extrabold tabular-nums">{pub.teams[t].score.toLocaleString('fr-FR')}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Famille en or ------------------------------ */

function FamilyStage({ state, pub, command }: { state: FamilyState; pub: PublicState; command: (c: HostCommand) => void }) {
  const f = pub.family!;
  const q = state.questions[state.index];
  const buzzer = state.buzzWinner ? state.players[state.buzzWinner] : null;
  const last = state.lastGuess;
  const lastPlayer = last?.playerId ? state.players[last.playerId] : null;
  const name = (t: number | null | undefined) => (t === null || t === undefined ? '' : state.settings.teamNames[t]);
  const twoCols = q.answers.length > 5;

  let status: string;
  if (state.phase === 'ff-faceoff') status = buzzer ? `${buzzer.nickname} (${name(buzzer.team)}) a buzzé en premier` : state.faceoffTried.length ? 'Raté ! Les autres équipes peuvent buzzer' : 'Face-à-face : le premier qui buzze a la parole';
  else if (state.phase === 'ff-play') status = `${name(state.control)} a la main`;
  else if (state.phase === 'ff-steal') status = state.stealTeam === null ? 'Vol ! La première équipe qui buzze peut voler les points' : `Vol ! ${name(state.stealTeam)} a une seule chance`;
  else status = state.roundWinner !== null ? `${name(state.roundWinner)} remporte ${state.roundPoints} points` : '';

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xl">
        <span className="font-display font-extrabold text-ivoire/80">
          Manche {state.index + 1} sur {state.questions.length}
        </span>
        <span className="flex items-center gap-3">
          {f.multiplier > 1 && <Tag tone="gold">Points × {f.multiplier}</Tag>}
          <Strikes count={state.strikes} max={state.settings.maxStrikes} />
        </span>
      </div>
      <Plaque className="py-5 text-center">
        <h2 className="font-display text-5xl font-extrabold leading-tight" data-testid="question-prompt">
          {q.prompt}
        </h2>
      </Plaque>
      <ol className={cx('mx-auto grid w-full max-w-6xl content-start gap-3', twoCols && 'grid-cols-2')}>
        {f.slots.map((slot, i) => {
          const shown = slot.text !== null;
          return (
            <li key={i} style={{ perspective: 900, ['--flip-delay' as string]: state.phase === 'ff-round-end' && !slot.earned ? `${i * 110}ms` : '0ms' }}>
              <button
                type="button"
                onClick={() => command({ type: 'ff-reveal', index: i })}
                disabled={shown}
                title={shown ? undefined : `Valider la réponse n° ${i + 1} (touche ${i + 1})`}
                className={cx('flex w-full items-center gap-4 rounded-2xl px-5 py-3.5 text-left font-display text-3xl font-extrabold ring-2 transition', shown ? cx('animate-flip [animation-delay:var(--flip-delay)]', slot.earned ? 'bg-ivoire text-encre ring-lanterne' : 'bg-plateau-2 text-ivoire/75 ring-white/10') : 'piece bg-gradient-to-b from-plateau-3 to-plateau-2 text-ivoire ring-white/10 hover:brightness-110')}
                data-testid={`slot-${i}`}
              >
                <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl', shown ? 'bg-encre/10' : 'bg-lanterne text-encre')}>{i + 1}</span>
                <span className="flex-1 truncate">{slot.text ?? ''}</span>
                {slot.points !== null && <span className="rounded-xl bg-lanterne px-3 py-1 text-2xl text-encre tabular-nums">{slot.points}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-auto min-h-20 text-center">
        <p className="font-display text-3xl font-extrabold text-lanterne-2" data-testid="ff-status">
          {status}
        </p>
        {last && lastPlayer && state.phase !== 'ff-round-end' && (
          <p className={cx('mt-2 text-2xl font-bold', last.result === 'hit' ? 'animate-pop text-vert-2' : 'animate-shake text-corail')} key={`${last.text}-${state.seq}`}>
            {lastPlayer.avatar} {lastPlayer.nickname} : « {last.text} » {last.result === 'hit' ? '✓' : '✗'}
          </p>
        )}
      </div>
    </div>
  );
}

function Strikes({ count, max }: { count: number; max: number }) {
  const total = max || Math.max(count, 3);
  return (
    <span className="flex gap-2" aria-label={`${count} erreur${count > 1 ? 's' : ''}`} data-testid="strikes">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx('grid h-11 w-11 place-items-center rounded-xl font-display text-3xl font-extrabold', i < count ? 'animate-pop bg-corail text-encre' : 'bg-white/8 text-white/20')}>
          ✗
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
    ? teams.slice(0, 3).map(t => ({ key: `t${t}`, label: pub.teams[t].name, score: pub.teams[t].score, color: teamColor(t), avatar: null as string | null }))
    : players.slice(0, 3).map(p => ({ key: p.id, label: p.nickname, score: p.score, color: teamColor(p.team), avatar: p.avatar as string | null }));
  const order = [top[1], top[0], top[2]];
  const heights = ['h-44', 'h-60', 'h-32'];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4">
      <h2 className="text-center font-display text-6xl font-extrabold">{top[0] ? `${top[0].label} l’emporte !` : 'Fin de la partie'}</h2>
      <div className="flex items-end gap-5">
        {order.map((p, i) =>
          p ? (
            <div key={p.key} className="flex w-56 animate-rise flex-col items-center gap-2" style={{ animationDelay: `${[150, 300, 0][i]}ms` }}>
              {p.avatar && <span className="text-6xl">{p.avatar}</span>}
              <span className="max-w-full truncate font-display text-3xl font-extrabold">{p.label}</span>
              <span className="text-xl tabular-nums text-lanterne-2">{p.score.toLocaleString('fr-FR')} pts</span>
              <div className={cx('grid w-full place-items-center rounded-t-3xl font-display text-6xl font-extrabold text-encre', heights[i])} style={{ background: p.color }}>
                {[2, 1, 3][i]}
              </div>
            </div>
          ) : (
            <div key={i} className="w-56" />
          ),
        )}
      </div>
      {teamsFirst && players[0] && (
        <p className="text-2xl text-ivoire/80">
          Meilleur joueur : {players[0].avatar} {players[0].nickname}, {players[0].score.toLocaleString('fr-FR')} points
        </p>
      )}
      <p className="font-arabic text-4xl text-lanterne-2" dir="rtl" lang="ar">
        بَارَكَ اللَّهُ فِيكُمْ
      </p>
    </div>
  );
}

/* ------------------------------ Pupitre de l'animateur ------------------------------ */

function ControlBar({ state, command, roomId }: { state: GameState; command: (c: HostCommand) => void; roomId: string }) {
  const paused = state.pausedAt !== null;
  const next = nextLabel(state);
  const playing = state.phase !== 'lobby' && state.phase !== 'podium';
  return (
    <footer className="relative z-[60] flex shrink-0 flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-nuit-2/95 px-6 py-3">
      {playing && (
        <Button variant="ghost" onClick={() => command(paused ? { type: 'resume' } : { type: 'pause' })} title="Touche P">
          {paused ? 'Reprendre' : 'Pause prière'}
        </Button>
      )}
      {state.mode === 'classic' && state.phase === 'open' && (
        <Button variant="ghost" onClick={() => command({ type: 'reveal' })} title="Touche R">
          Révéler maintenant
        </Button>
      )}
      {state.mode === 'family-feud' && ['ff-faceoff', 'ff-play', 'ff-steal'].includes(state.phase) && (
        <Button variant="danger" onClick={() => command({ type: 'ff-strike' })} title="Touche X">
          Erreur
        </Button>
      )}
      {next && (
        <Button variant="gold" onClick={() => command({ type: 'next' })} title="Espace">
          {next}
        </Button>
      )}
      {playing && (
        <a href={getBackend().sheetUrl(roomId)} target="_blank" rel="noopener" className="rounded-xl px-3 py-2 text-sm font-bold text-lanterne-2 hover:bg-white/5">
          Fiche des réponses
        </a>
      )}
      {playing && (
        <Button variant="ghost" size="sm" onClick={() => confirm('Terminer la partie maintenant ?') && command({ type: 'end' })}>
          Terminer
        </Button>
      )}
      {state.phase === 'podium' && (
        <Link href="/animer">
          <Button variant="gold">Nouvelle partie</Button>
        </Link>
      )}
      <span className="hidden text-xs text-ivoire/45 2xl:inline">
        Espace : suivant, P : pause, F : plein écran{state.mode === 'family-feud' ? ', 1 à 9 : valider une réponse, X : erreur' : ''}
      </span>
    </footer>
  );
}

function subtitle(state: GameState): string {
  const mode = state.mode === 'classic' ? 'Quiz' : 'Une famille en or';
  const level = DIFFICULTY_RULES[state.settings.difficulty].label.toLowerCase();
  return state.title === mode ? `Niveau ${level}` : `${mode}, niveau ${level}`;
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
