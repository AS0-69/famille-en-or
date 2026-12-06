'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { answerBg, Button, Countdown, cx, DemoBanner, PausedOverlay, Shape, SHAPE_NAMES, Spinner, useNow } from '@/components/ui';
import type { PlayerSession } from '@/features/backend';
import { getBackend } from '@/features/backend';
import { ranking, remainingMs } from '@/features/game/engine';
import { AVATARS, checkNickname, NICKNAME_MAX } from '@/features/game/nickname';
import type { PublicState } from '@/features/game/types';
import { usePlayerGame } from './usePlayerGame';

export function PlayerApp({ pin }: { pin: string }) {
  const { status, error, pub, session, join } = usePlayerGame(pin);
  useWakeLock(status.kind === 'playing');

  if (status.kind === 'resuming') return <Spinner label="Connexion…" />;
  if (status.kind === 'join' || status.kind === 'joining') return <JoinForm pin={pin} error={error} busy={status.kind === 'joining'} onJoin={join} />;
  if (!session || !pub) return <Spinner label="Connexion à la partie…" />;
  return <Playing pub={pub} session={session} />;
}

function Frame({ children, pub, me }: { children: React.ReactNode; pub?: PublicState; me?: { nickname: string; avatar: string; score?: number } }) {
  return (
    <div className="bg-pattern flex min-h-dvh flex-col">
      {getBackend().kind === 'demo' && <DemoBanner />}
      {me && (
        <header className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-night-700 text-lg">{me.avatar}</span>
            {me.nickname}
          </span>
          {pub && <span className="text-ivory/60">Code {pub.pin}</span>}
          {me.score !== undefined && <span className="rounded-full bg-white/10 px-3 py-1 font-bold tabular-nums" data-testid="my-score">{me.score.toLocaleString('fr-FR')} pts</span>}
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
      <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-5 py-8">
        <div className="text-center">
          <p className="text-sm uppercase tracking-widest text-gold-300">Partie</p>
          <p className="text-4xl font-black tracking-[0.15em]">{pin}</p>
        </div>
        <label className="block">
          <span className="mb-2 block text-lg font-semibold">Ton pseudo</span>
          <input
            autoFocus
            required
            maxLength={NICKNAME_MAX}
            autoComplete="nickname"
            value={nickname}
            onChange={e => setNickname(e.target.value)}
            className="w-full rounded-2xl bg-white px-5 py-4 text-2xl font-semibold text-night focus:outline-3 focus:outline-gold"
            placeholder="Ex. : Yasmine"
          />
        </label>
        <fieldset>
          <legend className="mb-2 text-lg font-semibold">Ton symbole</legend>
          <div className="grid grid-cols-8 gap-2">
            {AVATARS.map(a => (
              <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={`Symbole ${a}`} className={cx('grid aspect-square place-items-center rounded-xl text-2xl transition', avatar === a ? 'bg-gold ring-2 ring-white' : 'bg-white/10 hover:bg-white/20')}>
                {a}
              </button>
            ))}
          </div>
        </fieldset>
        {(local || error) && <p className="rounded-xl bg-ans-3/20 p-3 ring-1 ring-ans-3/50" role="alert">{local || error}</p>}
        <Button type="submit" size="xl" disabled={busy || nickname.trim().length < 2}>
          {busy ? 'Connexion…' : 'C’est parti !'}
        </Button>
        <Link href="/" className="text-center text-sm text-ivory/50 hover:text-ivory">Changer de code</Link>
      </form>
    </Frame>
  );
}

/* --------------------------------- En jeu --------------------------------- */

function Playing({ pub, session }: { pub: PublicState; session: PlayerSession }) {
  const me = pub.players.find(p => p.id === session.playerId);
  const meInfo = { nickname: me?.nickname ?? session.nickname, avatar: me?.avatar ?? session.avatar, score: pub.mode === 'classic' || pub.phase === 'podium' ? me?.score : undefined };

  if (me?.kicked)
    return (
      <Frame>
        <Centered title="Tu as été retiré de la partie" text="L’animateur t’a retiré de cette partie." />
      </Frame>
    );

  return (
    <Frame pub={pub} me={meInfo}>
      {!me ? (
        <Centered title="Connexion…" text="Ton entrée est en cours de validation par l’écran de la salle." spinner />
      ) : pub.phase === 'lobby' ? (
        <Lobby pub={pub} meTeam={me.team} />
      ) : pub.phase === 'podium' ? (
        <FinalRank pub={pub} playerId={session.playerId} />
      ) : pub.mode === 'classic' ? (
        <ClassicPlayer pub={pub} session={session} />
      ) : (
        <FamilyPlayer pub={pub} session={session} />
      )}
      {pub.paused && <PausedOverlay />}
    </Frame>
  );
}

function Centered({ title, text, emoji, spinner }: { title: string; text?: string; emoji?: string; spinner?: boolean }) {
  return (
    <div className="animate-pop flex flex-1 flex-col items-center justify-center gap-3 text-center">
      {spinner && <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/15 border-t-gold" />}
      {emoji && <div className="text-7xl">{emoji}</div>}
      <p className="text-3xl font-bold">{title}</p>
      {text && <p className="max-w-xs text-lg text-ivory/70">{text}</p>}
    </div>
  );
}

function Lobby({ pub, meTeam }: { pub: PublicState; meTeam: 0 | 1 | null }) {
  const count = pub.players.filter(p => !p.kicked).length;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="player-lobby">
      <div className="text-7xl">✅</div>
      <p className="text-3xl font-bold">Tu es dans la partie !</p>
      {pub.mode === 'family-feud' && meTeam !== null && (
        <p className={cx('rounded-full px-5 py-2 text-xl font-bold', meTeam === 0 ? 'bg-brand text-white' : 'bg-gold text-night')}>{pub.settings.teamNames[meTeam]}</p>
      )}
      <p className="text-lg text-ivory/70">Regarde l’écran de la salle. La partie commence bientôt.</p>
      <p className="text-ivory/50">{count} joueur{count > 1 ? 's' : ''} connecté{count > 1 ? 's' : ''}</p>
    </div>
  );
}

function ClassicPlayer({ pub, session }: { pub: PublicState; session: PlayerSession }) {
  const c = pub.classic!;
  const now = useNow(useCallback(() => session.now(), [session]), 250);
  const [sent, setSent] = useState<{ index: number; choice: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answered = c.answeredIds.includes(session.playerId) || sent?.index === c.index;
  const remaining = remainingMs(pub, now) ?? 0;

  async function choose(choice: number) {
    if (answered) return;
    setSent({ index: c.index, choice });
    navigator.vibrate?.(30);
    try {
      await session.answer(choice);
    } catch (e) {
      setSent(null);
      setError((e as Error).message);
    }
  }

  if (!c.question) return <Centered title="…" />;

  if (pub.phase === 'intro')
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p className="text-gold-300">Question {c.index + 1} / {c.total}</p>
        <p className="text-2xl font-bold leading-snug">{c.question.prompt}</p>
        <p className="text-ivory/60">Prépare-toi…</p>
      </div>
    );

  if (pub.phase === 'open') {
    if (answered)
      return <Centered emoji="📨" title="Réponse envoyée" text="Attends la révélation sur l’écran de la salle." />;
    return (
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-sm text-ivory/70">Question {c.index + 1} / {c.total}</p>
          <Countdown remaining={remaining} total={c.question.timeLimitMs} size={52} />
        </div>
        <p className="text-lg font-semibold leading-snug">{c.question.prompt}</p>
        <div className={cx('grid flex-1 gap-3', c.question.choices.length === 2 ? 'grid-rows-2' : 'grid-cols-2 grid-rows-2')}>
          {c.question.choices.map((choice, i) => (
            <button key={i} type="button" onClick={() => choose(i)} className={cx('flex flex-col items-center justify-center gap-2 rounded-3xl p-3 text-center text-xl font-bold shadow-lg active:scale-95', answerBg(i))} aria-label={`${SHAPE_NAMES[i]} : ${choice}`} data-testid={`choice-${i}`}>
              <Shape index={i} className="h-10 w-10" />
              <span className="leading-tight">{choice}</span>
            </button>
          ))}
        </div>
        {error && <p className="text-center text-ans-3" role="alert">{error}</p>}
      </div>
    );
  }

  const result = c.reveal?.results[session.playerId];
  if (pub.phase === 'reveal')
    return result ? (
      <div className={cx('animate-pop -mx-4 -mb-6 flex flex-1 flex-col items-center justify-center gap-3 text-center', result.correct ? 'bg-brand' : 'bg-ans-3')} data-testid="player-result">
        <div className="text-8xl">{result.correct ? '✓' : '✗'}</div>
        <p className="text-4xl font-black">{result.correct ? 'Bonne réponse !' : 'Raté !'}</p>
        {result.correct && <p className="text-3xl font-bold">+{result.points}</p>}
        {!result.correct && c.reveal && c.question && <p className="text-xl">Réponse : {c.question.choices[c.reveal.correct]}</p>}
      </div>
    ) : (
      <Centered emoji="⏰" title="Temps écoulé" text={c.reveal && c.question ? `Réponse : ${c.question.choices[c.reveal.correct]}` : undefined} />
    );

  // classement
  const rank = ranking(pub.players).findIndex(p => p.id === session.playerId) + 1;
  return <Centered emoji="📊" title={rank ? `${rank}${rank === 1 ? 'er' : 'e'} sur ${ranking(pub.players).length}` : 'Classement'} text="Regarde le classement sur l’écran." />;
}

function FamilyPlayer({ pub, session }: { pub: PublicState; session: PlayerSession }) {
  const f = pub.family!;
  const me = pub.players.find(p => p.id === session.playerId)!;
  const myTeam = me.team;
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buzzer = f.buzzWinner ? pub.players.find(p => p.id === f.buzzWinner) : null;
  const other = (t: 0 | 1) => (t === 0 ? 1 : 0);

  const canGuess =
    myTeam !== null &&
    ((pub.phase === 'ff-faceoff' && f.buzzWinner === me.id) ||
      (pub.phase === 'ff-play' && f.control === myTeam) ||
      (pub.phase === 'ff-steal' && f.control !== null && myTeam === other(f.control)));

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

  const teamBadge = myTeam !== null && (
    <p className={cx('mx-auto rounded-full px-4 py-1 text-sm font-bold', myTeam === 0 ? 'bg-brand text-white' : 'bg-gold text-night')}>{pub.settings.teamNames[myTeam]}</p>
  );
  const last = f.lastGuess && pub.players.find(p => p.id === f.lastGuess!.playerId);

  return (
    <div className="flex flex-1 flex-col gap-4">
      {teamBadge}
      <p className="text-center text-sm text-ivory/60">Manche {f.index + 1} / {f.total}</p>
      <p className="text-center text-xl font-bold leading-snug">{f.prompt}</p>

      {pub.phase === 'ff-faceoff' && !f.buzzWinner && myTeam !== null && (
        <button type="button" onClick={buzz} className="mx-auto my-4 grid aspect-square w-64 max-w-full place-items-center rounded-full bg-ans-3 text-5xl font-black text-white shadow-[0_12px_0_#7d2c1f] transition active:translate-y-2 active:shadow-[0_4px_0_#7d2c1f]" data-testid="buzz">
          BUZZ !
        </button>
      )}
      {pub.phase === 'ff-faceoff' && buzzer && buzzer.id !== me.id && <Centered emoji="🔔" title={`${buzzer.nickname} a buzzé`} text="Écoute sa réponse." />}

      {canGuess && (
        <form onSubmit={send} className="mt-2 flex flex-col gap-3">
          <p className="text-center text-lg font-semibold text-gold">
            {pub.phase === 'ff-faceoff' ? 'À toi ! Quelle est ta réponse ?' : pub.phase === 'ff-steal' ? 'Vol ! Une seule proposition pour ton équipe.' : 'Ton équipe a la main : propose une réponse.'}
          </p>
          <input ref={inputRef} value={text} maxLength={60} onChange={e => setText(e.target.value)} placeholder="Ta réponse" className="w-full rounded-2xl bg-white px-5 py-4 text-2xl text-night focus:outline-3 focus:outline-gold" data-testid="guess-input" enterKeyHint="send" autoComplete="off" />
          <Button type="submit" size="lg" disabled={pending || !text.trim()}>Envoyer</Button>
        </form>
      )}

      {pub.phase === 'ff-play' && !canGuess && f.control !== null && <Centered emoji="⏳" title={`${pub.settings.teamNames[f.control]} joue`} text="Écoute et attends ton tour." />}
      {pub.phase === 'ff-steal' && !canGuess && <Centered emoji="🕵️" title="Tentative de vol" text="L’équipe adverse peut voler les points." />}
      {pub.phase === 'ff-round-end' && f.roundWinner !== null && (
        <Centered emoji={f.roundWinner === myTeam ? '🎉' : '👏'} title={`${pub.settings.teamNames[f.roundWinner]} : +${f.roundPoints}`} text={`${f.teams[0].name} ${f.teams[0].score} · ${f.teams[1].name} ${f.teams[1].score}`} />
      )}

      {last && pub.phase !== 'ff-round-end' && (
        <p className={cx('text-center text-lg', f.lastGuess!.result === 'hit' ? 'text-brand' : 'text-ans-3')}>
          {last.nickname} : « {f.lastGuess!.text} » {f.lastGuess!.result === 'hit' ? '✓' : '✗'}
        </p>
      )}
      {f.strikes > 0 && pub.phase !== 'ff-round-end' && <p className="text-center text-2xl tracking-widest text-ans-3" aria-label={`${f.strikes} erreurs`}>{'✗'.repeat(f.strikes)}</p>}
      {error && <p className="text-center text-ans-3" role="alert">{error}</p>}
    </div>
  );
}

function FinalRank({ pub, playerId }: { pub: PublicState; playerId: string }) {
  if (pub.mode === 'family-feud' && pub.family) {
    const [a, b] = pub.family.teams;
    const winner = a.score === b.score ? null : a.score > b.score ? a.name : b.name;
    return <Centered emoji="🏆" title={winner ? `${winner} gagne !` : 'Égalité !'} text={`${a.name} ${a.score} · ${b.name} ${b.score}`} />;
  }
  const list = ranking(pub.players);
  const rank = list.findIndex(p => p.id === playerId) + 1;
  return <Centered emoji={rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🎉'} title={`${rank}${rank === 1 ? 'er' : 'e'} sur ${list.length}`} text="Merci d’avoir joué ! Barak Allahou fikoum." />;
}

/** Garde l'écran du téléphone allumé pendant la partie (si le navigateur le permet). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const request = () => navigator.wakeLock.request('screen').then(l => (lock = l)).catch(() => {});
    void request();
    const onVisible = () => document.visibilityState === 'visible' && void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [active]);
}
