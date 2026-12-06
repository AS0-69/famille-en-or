'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ANSWER_COLORS, Button, Countdown, cx, DemoBanner, edge, ordinal, PausedOverlay, Pin, Shape, SHAPE_NAMES, Spinner, TeamBadge, teamColor, useNow } from '@/components/ui';
import type { PlayerSession } from '@/features/backend';
import { getBackend } from '@/features/backend';
import { BUZZ_ANSWER_MS, ranking, remainingMs, teamRanking } from '@/features/game/engine';
import { AVATARS, checkNickname, NICKNAME_MAX } from '@/features/game/nickname';
import { DIFFICULTY_RULES, type PublicPlayer, type PublicState } from '@/features/game/types';
import { usePlayerGame } from './usePlayerGame';

export function PlayerApp({ pin }: { pin: string }) {
  const { status, error, pub, session, join } = usePlayerGame(pin);
  useWakeLock(status.kind === 'playing');

  if (status.kind === 'resuming') return <Spinner label="Connexion…" />;
  if (status.kind === 'join' || status.kind === 'joining') return <JoinForm pin={pin} error={error} busy={status.kind === 'joining'} onJoin={join} />;
  if (!session || !pub) return <Spinner label="Connexion à la partie…" />;
  return <Playing pub={pub} session={session} />;
}

type Me = Pick<PublicPlayer, 'nickname' | 'avatar' | 'team'> & { score?: number };

function Frame({ children, pub, me }: { children: ReactNode; pub?: PublicState; me?: Me }) {
  const teamName = pub && me && me.team !== null ? pub.teams[me.team]?.name : null;
  const showScore = pub && me?.score !== undefined && (pub.mode === 'classic' || pub.phase === 'podium');
  return (
    <div className="flex min-h-dvh flex-col">
      {getBackend().kind === 'demo' && <DemoBanner />}
      {me && (
        <header className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="inline-flex min-w-0 items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl ring-2 ring-white/20" style={{ background: teamColor(me.team) }}>
              {me.avatar}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-display text-lg font-extrabold">{me.nickname}</span>
              {teamName && <span className="block truncate text-sm text-ivoire/70">{teamName}</span>}
            </span>
          </span>
          {showScore && (
            <span className="rounded-full bg-plateau-2 px-3.5 py-1.5 font-display text-lg font-extrabold tabular-nums" data-testid="my-score">
              {me.score!.toLocaleString('fr-FR')} pts
            </span>
          )}
        </header>
      )}
      <main className="flex flex-1 flex-col px-4 pb-6">{children}</main>
    </div>
  );
}

/* --------------------------------- Entrée --------------------------------- */

function JoinForm({ pin, error, busy, onJoin }: { pin: string; error: string | null; busy: boolean; onJoin: (n: string, a: string) => void }) {
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(() => AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [local, setLocal] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const check = checkNickname(nickname);
    if (!check.ok) return setLocal(check.reason);
    setLocal(null);
    onJoin(check.value, avatar);
  }

  return (
    <Frame>
      <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-8">
        <div className="text-center">
          <p className="text-ivoire/70">Partie</p>
          <Pin pin={pin} className="text-5xl" />
        </div>
        <label className="block">
          <span className="mb-2 block font-display text-xl font-extrabold">Ton pseudo</span>
          <input autoFocus required maxLength={NICKNAME_MAX} autoComplete="nickname" value={nickname} onChange={e => setNickname(e.target.value)} className="w-full rounded-2xl bg-ivoire px-5 py-4 text-2xl font-bold text-encre focus:outline-4 focus:outline-lanterne-2" placeholder="Ex. : Yasmine" />
        </label>
        <fieldset>
          <legend className="mb-2 font-display text-xl font-extrabold">Ton symbole</legend>
          <div className="grid grid-cols-8 gap-2">
            {AVATARS.map(a => (
              <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={`Symbole ${a}`} className={cx('grid aspect-square place-items-center rounded-xl text-2xl transition', avatar === a ? 'scale-110 bg-lanterne ring-2 ring-ivoire' : 'bg-plateau-2 hover:bg-plateau-3')}>
                {a}
              </button>
            ))}
          </div>
        </fieldset>
        {(local || error) && (
          <p className="rounded-xl bg-corail/20 p-3 font-bold ring-1 ring-corail/60" role="alert">
            {local || error}
          </p>
        )}
        <Button type="submit" size="xl" variant="gold" disabled={busy || nickname.trim().length < 2}>
          {busy ? 'Connexion…' : 'C’est parti !'}
        </Button>
        <Link href="/" className="text-center text-ivoire/60 hover:text-ivoire">
          Changer de code
        </Link>
      </form>
    </Frame>
  );
}

/* --------------------------------- En jeu --------------------------------- */

function Playing({ pub, session }: { pub: PublicState; session: PlayerSession }) {
  const me = pub.players.find(p => p.id === session.playerId);

  if (me?.kicked)
    return (
      <Frame>
        <Centered emoji="🚪" title="Tu as été retiré de la partie" text="L’animateur t’a retiré de cette partie." />
      </Frame>
    );

  return (
    <Frame pub={pub} me={me ?? { nickname: session.nickname, avatar: session.avatar, team: null }}>
      {!me ? (
        <Centered title="Connexion…" text="L’écran de la salle valide ton entrée." spinner />
      ) : pub.phase === 'lobby' ? (
        <Lobby pub={pub} me={me} />
      ) : pub.phase === 'podium' ? (
        <FinalRank pub={pub} me={me} />
      ) : pub.mode === 'classic' ? (
        <ClassicPlayer pub={pub} session={session} me={me} />
      ) : (
        <FamilyPlayer pub={pub} session={session} me={me} />
      )}
      {pub.paused && <PausedOverlay />}
    </Frame>
  );
}

function Centered({ title, text, emoji, spinner, children }: { title: string; text?: string; emoji?: string; spinner?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-1 animate-pop flex-col items-center justify-center gap-3 text-center">
      {spinner && <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/15 border-t-lanterne" />}
      {emoji && (
        <div className="text-7xl" aria-hidden>
          {emoji}
        </div>
      )}
      <p className="font-display text-3xl font-extrabold">{title}</p>
      {text && <p className="max-w-xs text-lg text-ivoire/75">{text}</p>}
      {children}
    </div>
  );
}

function Lobby({ pub, me }: { pub: PublicState; me: PublicPlayer }) {
  const count = pub.players.filter(p => !p.kicked).length;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center" data-testid="player-lobby">
      <div className="grid h-28 w-28 animate-pop place-items-center rounded-full text-6xl ring-4 ring-white/20" style={{ background: teamColor(me.team) }}>
        {me.avatar}
      </div>
      <p className="font-display text-4xl font-extrabold">Tu es dans la partie !</p>
      {me.team !== null && pub.teams[me.team] && <TeamBadge team={me.team} name={pub.teams[me.team].name} size="lg" />}
      <p className="max-w-xs text-lg text-ivoire/75">Regarde l’écran de la salle : la partie commence bientôt.</p>
      <p className="text-ivoire/55">
        {count} joueur{count > 1 ? 's' : ''} connecté{count > 1 ? 's' : ''}, niveau {DIFFICULTY_RULES[pub.difficulty].label.toLowerCase()}
      </p>
    </div>
  );
}

function BuzzButton({ onBuzz, label = 'BUZZ !' }: { onBuzz: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onBuzz}
      className="piece mx-auto my-4 grid aspect-square w-72 max-w-full place-items-center rounded-full font-display text-6xl font-extrabold text-encre"
      style={{ background: 'var(--color-corail)', ...edge('var(--color-corail)') }}
      data-testid="buzz"
    >
      {label}
    </button>
  );
}

function ChoiceGrid({ choices, onChoose }: { choices: string[]; onChoose: (i: number) => void }) {
  return (
    <div className={cx('grid flex-1 gap-3', choices.length === 2 ? 'grid-rows-2' : choices.length === 3 ? 'grid-rows-3' : 'grid-cols-2 grid-rows-2')}>
      {choices.map((choice, i) => (
        <button key={i} type="button" onClick={() => onChoose(i)} className="piece flex min-h-28 flex-col items-center justify-center gap-2 rounded-3xl p-3 text-center font-display text-2xl font-extrabold text-encre" style={{ background: ANSWER_COLORS[i], ...edge(ANSWER_COLORS[i]) }} aria-label={`${SHAPE_NAMES[i]} : ${choice}`} data-testid={`choice-${i}`}>
          <Shape index={i} className="h-10 w-10" />
          <span className="leading-tight">{choice}</span>
        </button>
      ))}
    </div>
  );
}

function ClassicPlayer({ pub, session, me }: { pub: PublicState; session: PlayerSession; me: PublicPlayer }) {
  const c = pub.classic!;
  const now = useNow(useCallback(() => session.now(), [session]), 250);
  const [sent, setSent] = useState<{ index: number; choice: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answered = c.answeredIds.includes(session.playerId) || sent?.index === c.index;
  const remaining = remainingMs(pub, now) ?? 0;
  const q = c.question;
  const myTurn = c.buzz.current === me.id;

  async function choose(choice: number) {
    if (c.variant !== 'buzzer' && answered) return;
    setSent({ index: c.index, choice });
    navigator.vibrate?.(30);
    try {
      await session.answer(choice);
    } catch (e) {
      setSent(null);
      setError((e as Error).message);
    }
  }
  async function buzz() {
    navigator.vibrate?.(80);
    try {
      await session.buzz();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!q) return <Centered title="…" />;
  const header = (
    <div className="flex items-center justify-between gap-3">
      <p className="text-ivoire/70">
        Question {c.index + 1} sur {c.total}
        {c.variant === 'rapide' && <span className="ml-2 rounded-full bg-lanterne px-2.5 py-0.5 text-sm font-bold text-encre">Rapide</span>}
      </p>
      {pub.phase === 'open' && <Countdown remaining={myTurn && c.buzz.deadline ? Math.max(0, c.buzz.deadline - now) : remaining} total={myTurn ? BUZZ_ANSWER_MS : q.timeLimitMs} size={56} />}
    </div>
  );
  const err = error && (
    <p className="text-center font-bold text-corail" role="alert">
      {error}
    </p>
  );

  if (pub.phase === 'intro')
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p className="text-lanterne-2">
          Question {c.index + 1} sur {c.total}
        </p>
        <p className="font-display text-3xl font-extrabold leading-snug">{q.prompt}</p>
        <p className="text-ivoire/65">Prépare-toi…</p>
      </div>
    );

  if (pub.phase === 'open') {
    if (me.eliminated) return <Centered emoji="👀" title="Éliminé" text="Tu ne joues plus, mais tu peux suivre la partie sur l’écran." />;
    if (c.variant === 'buzzer') {
      const current = c.buzz.current ? pub.players.find(p => p.id === c.buzz.current) : null;
      return (
        <div className="flex flex-1 flex-col gap-3">
          {header}
          <p className="font-display text-xl font-extrabold leading-snug">{q.prompt}</p>
          {myTurn ? (
            <>
              <p className="text-center font-display text-2xl font-extrabold text-lanterne-2">À toi ! Choisis vite.</p>
              <ChoiceGrid choices={q.choices} onChoose={choose} />
            </>
          ) : c.buzz.locked.includes(me.id) ? (
            <Centered emoji="🙊" title="Raté pour cette fois" text="Les autres joueurs peuvent encore buzzer." />
          ) : current ? (
            <Centered emoji="🔔" title={`${current.nickname} répond`} text="Si c’est faux, les buzzers se rouvrent." />
          ) : (
            <BuzzButton onBuzz={buzz} />
          )}
          {err}
        </div>
      );
    }
    if (answered) return <Centered emoji="📨" title="Réponse envoyée" text="Attends la révélation sur l’écran de la salle." />;
    return (
      <div className="flex flex-1 flex-col gap-3">
        {header}
        <p className="font-display text-xl font-extrabold leading-snug">{q.prompt}</p>
        {c.variant === 'indices' && (
          <ol className="grid gap-1.5">
            {q.clues.map((clue, i) => (
              <li key={i} className="animate-rise rounded-xl bg-ivoire px-3 py-2 font-bold text-encre">
                {i + 1}. {clue}
              </li>
            ))}
            <li className="text-sm text-ivoire/65">
              Indice {q.clues.length} sur {q.clueCount} : réponds tôt pour gagner plus.
            </li>
          </ol>
        )}
        <ChoiceGrid choices={q.choices} onChoose={choose} />
        {err}
      </div>
    );
  }

  const result = c.reveal?.results[session.playerId];
  const correctText = c.reveal ? q.choices[c.reveal.correct] : '';
  if (pub.phase === 'reveal') {
    const nowOut = pub.format === 'mort-subite' && c.reveal?.eliminated.includes(me.id);
    if (result && result.choice >= 0)
      return (
        <div className={cx('-mx-4 -mb-6 flex flex-1 animate-pop flex-col items-center justify-center gap-3 px-4 text-center text-encre', result.correct ? 'bg-vert-2' : 'bg-corail')} data-testid="player-result">
          <div className="font-display text-9xl font-extrabold">{result.correct ? '✓' : '✗'}</div>
          <p className="font-display text-5xl font-extrabold">{result.correct ? 'Bonne réponse !' : 'Raté !'}</p>
          {result.correct && <p className="font-display text-4xl font-extrabold">+{result.points.toLocaleString('fr-FR')}</p>}
          {!result.correct && <p className="text-2xl font-bold">Réponse : {correctText}</p>}
          {nowOut && <p className="mt-2 rounded-full bg-encre px-4 py-1.5 text-lg font-bold text-ivoire">Tu es éliminé</p>}
        </div>
      );
    return <Centered emoji={c.variant === 'buzzer' ? '🔔' : '⏰'} title={c.variant === 'buzzer' ? 'Manche terminée' : 'Temps écoulé'} text={`Réponse : ${correctText}`} />;
  }

  const list = ranking(pub.players);
  const rank = list.findIndex(p => p.id === me.id) + 1;
  const teamRank = me.team !== null ? teamRanking(pub.teams).indexOf(me.team) + 1 : 0;
  return <Centered emoji="📊" title={rank ? `${ordinal(rank)} sur ${list.length}` : 'Classement'} text={teamRank ? `Ton équipe est ${ordinal(teamRank)}.` : 'Regarde le classement sur l’écran.'} />;
}

function FamilyPlayer({ pub, session, me }: { pub: PublicState; session: PlayerSession; me: PublicPlayer }) {
  const f = pub.family!;
  const myTeam = me.team;
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buzzer = f.buzzWinner ? pub.players.find(p => p.id === f.buzzWinner) : null;
  const teamName = (t: number | null) => (t === null ? '' : (pub.teams[t]?.name ?? ''));

  const canGuess =
    myTeam !== null &&
    ((pub.phase === 'ff-faceoff' && f.buzzWinner === me.id) ||
      (pub.phase === 'ff-play' && f.control === myTeam) ||
      (pub.phase === 'ff-steal' && f.stealTeam === myTeam && (f.buzzWinner === null || f.buzzWinner === me.id)));
  const canBuzz = myTeam !== null && !f.buzzWinner && ((pub.phase === 'ff-faceoff' && !f.faceoffTried.includes(myTeam)) || (pub.phase === 'ff-steal' && f.stealTeam === null && myTeam !== f.control));

  useEffect(() => {
    if (canGuess) inputRef.current?.focus();
  }, [canGuess, pub.phase]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setPending(true);
    setError(null);
    try {
      await session.guess(value);
      setText('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }
  async function buzz() {
    navigator.vibrate?.(80);
    try {
      await session.buzz();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const last = f.lastGuess && pub.players.find(p => p.id === f.lastGuess!.playerId);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <p className="text-sm text-ivoire/65">
          Manche {f.index + 1} sur {f.total}
          {f.multiplier > 1 && <span className="ml-2 rounded-full bg-lanterne px-2.5 py-0.5 font-bold text-encre">Points × {f.multiplier}</span>}
        </p>
        <p className="mt-1 font-display text-2xl font-extrabold leading-snug">{f.prompt}</p>
      </div>

      {canBuzz && <BuzzButton onBuzz={buzz} label={pub.phase === 'ff-steal' ? 'VOLER !' : 'BUZZ !'} />}
      {pub.phase === 'ff-faceoff' && !canBuzz && !canGuess && (
        <Centered emoji="🔔" title={buzzer ? `${buzzer.nickname} a buzzé` : 'Ton équipe a déjà tenté'} text={buzzer ? `Écoute la réponse de ${teamName(buzzer.team)}.` : 'Les autres équipes peuvent encore buzzer.'} />
      )}

      {canGuess && (
        <form onSubmit={send} className="mt-2 flex flex-col gap-3">
          <p className="text-center font-display text-xl font-extrabold text-lanterne-2">
            {pub.phase === 'ff-faceoff' ? 'À toi ! Quelle est ta réponse ?' : pub.phase === 'ff-steal' ? 'Vol ! Une seule proposition pour ton équipe.' : 'Ton équipe a la main : propose une réponse.'}
          </p>
          <input ref={inputRef} value={text} maxLength={60} onChange={e => setText(e.target.value)} placeholder="Ta réponse" className="w-full rounded-2xl bg-ivoire px-5 py-4 text-2xl font-bold text-encre focus:outline-4 focus:outline-lanterne-2" data-testid="guess-input" enterKeyHint="send" autoComplete="off" />
          <Button type="submit" size="lg" variant="gold" disabled={pending || !text.trim()}>
            Envoyer
          </Button>
        </form>
      )}

      {pub.phase === 'ff-play' && !canGuess && f.control !== null && <Centered emoji="⏳" title={`${teamName(f.control)} joue`} text="Écoute et attends ton tour." />}
      {pub.phase === 'ff-steal' && !canGuess && !canBuzz && <Centered emoji="🕵️" title="Tentative de vol" text={f.stealTeam !== null ? `${teamName(f.stealTeam)} tente de voler les points.` : 'Les autres équipes peuvent voler les points.'} />}
      {pub.phase === 'ff-round-end' && f.roundWinner !== null && (
        <Centered emoji={f.roundWinner === myTeam ? '🎉' : '👏'} title={`${teamName(f.roundWinner)} : +${f.roundPoints}`}>
          <ol className="mt-2 grid w-full max-w-xs gap-1.5">
            {teamRanking(pub.teams).map(t => (
              <li key={t} className="flex items-center justify-between rounded-xl px-3 py-1.5 font-bold text-encre" style={{ background: teamColor(t) }}>
                <span className="truncate">{pub.teams[t].name}</span>
                <span className="tabular-nums">{pub.teams[t].score}</span>
              </li>
            ))}
          </ol>
        </Centered>
      )}

      {last && pub.phase !== 'ff-round-end' && (
        <p className={cx('text-center text-lg font-bold', f.lastGuess!.result === 'hit' ? 'text-vert-2' : 'text-corail')}>
          {last.nickname} : « {f.lastGuess!.text} » {f.lastGuess!.result === 'hit' ? '✓' : '✗'}
        </p>
      )}
      {f.strikes > 0 && pub.phase !== 'ff-round-end' && (
        <p className="text-center font-display text-3xl tracking-widest text-corail" aria-label={`${f.strikes} erreurs`}>
          {'✗'.repeat(f.strikes)}
        </p>
      )}
      {error && (
        <p className="text-center font-bold text-corail" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function FinalRank({ pub, me }: { pub: PublicState; me: PublicPlayer }) {
  if (pub.teams.length > 0) {
    const order = teamRanking(pub.teams);
    const myRank = me.team !== null ? order.indexOf(me.team) + 1 : 0;
    return (
      <Centered emoji={myRank === 1 ? '🏆' : '👏'} title={`${pub.teams[order[0]].name} gagne !`} text={myRank ? `Ton équipe termine ${ordinal(myRank)}.` : undefined}>
        <p className="mt-2 text-ivoire/70">Merci d’avoir joué ! Barak Allahou fikoum.</p>
      </Centered>
    );
  }
  const list = ranking(pub.players);
  const rank = list.findIndex(p => p.id === me.id) + 1;
  return <Centered emoji={rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🎉'} title={`${ordinal(rank)} sur ${list.length}`} text="Merci d’avoir joué ! Barak Allahou fikoum." />;
}

/** Garde l'écran du téléphone allumé pendant la partie (si le navigateur le permet). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const request = () =>
      navigator.wakeLock
        .request('screen')
        .then(l => (lock = l))
        .catch(() => {});
    void request();
    const onVisible = () => document.visibilityState === 'visible' && void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [active]);
}
