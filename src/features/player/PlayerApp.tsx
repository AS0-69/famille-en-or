'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AVATAR_ART, AvatarArt } from '@/components/avatars';
import { ANSWER_COLORS, Avatar, Button, Countdown, cx, DemoBanner, formatSeconds, ordinal, PausedOverlay, Pin, Shape, SHAPE_NAMES, Spinner, teamColor, TRUE_FALSE_COLORS, TrueFalseMark, useNow } from '@/components/ui';
import type { PlayerSession } from '@/features/backend';
import { getBackend } from '@/features/backend';
import { BUZZ_ANSWER_MS, isBuzzVariant, ranking, remainingMs, teamRanking } from '@/features/game/engine';
import { AVATARS, checkNickname, NICKNAME_MAX } from '@/features/game/nickname';
import { DIFFICULTY_RULES, type PublicPlayer, type PublicState } from '@/features/game/types';
import { usePlayerGame } from './usePlayerGame';

const fr = (n: number) => n.toLocaleString('fr-FR');

export function PlayerApp({ pin }: { pin: string }) {
  const { status, error, pub, session, join } = usePlayerGame(pin);
  useWakeLock(status.kind === 'playing');

  if (status.kind === 'resuming') return <Spinner label="Connexion…" />;
  if (status.kind === 'join' || status.kind === 'joining') return <JoinForm pin={pin} error={error} busy={status.kind === 'joining'} onJoin={join} />;
  if (!session || !pub) return <Spinner label="Connexion à la partie…" />;
  return <Playing pub={pub} session={session} />;
}

type Me = Pick<PublicPlayer, 'nickname' | 'team' | 'avatar'> & { score?: number };

function Frame({ children, pub, me }: { children: ReactNode; pub?: PublicState; me?: Me }) {
  const teamName = pub && me && me.team !== null ? pub.teams[me.team]?.name : null;
  const showScore = pub && me?.score !== undefined && pub.mode === 'classic';
  return (
    <div className="flex min-h-dvh flex-col">
      {getBackend().kind === 'demo' && <DemoBanner />}
      {me && (
        <header className="flex items-center justify-between gap-3 border-b border-or/20 bg-nuit/60 px-4 py-3">
          <span className="inline-flex min-w-0 items-center gap-2.5">
            <Avatar avatar={me.avatar} team={me.team} size={38} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-semibold">{me.nickname}</span>
              {teamName && (
                <span className="block truncate text-sm font-semibold" style={{ color: teamColor(me.team) }}>
                  {teamName}
                </span>
              )}
            </span>
          </span>
          {showScore && (
            <span className="rounded-lg bg-or-voile px-3 py-1.5 font-display text-lg font-bold tabular-nums text-or-clair ring-1 ring-or/40" data-testid="my-score">
              {fr(me.score!)} pts
            </span>
          )}
        </header>
      )}
      <main className="flex flex-1 flex-col px-4 py-5">{children}</main>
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
      <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-5 pb-10">
        <div className="text-center">
          <p className="text-sm text-encre-2">Partie</p>
          <Pin pin={pin} className="text-5xl text-or-clair" />
        </div>
        <label className="grid gap-2">
          <span className="font-semibold">Ton prénom ou pseudo</span>
          <input autoFocus required maxLength={NICKNAME_MAX} autoComplete="nickname" value={nickname} onChange={e => setNickname(e.target.value)} className="h-14 w-full rounded-xl bg-surface px-4 text-xl ring-1 ring-ligne ring-inset placeholder:text-encre-3" placeholder="Ex. : Hamza" />
        </label>
        <fieldset>
          <legend className="mb-2 font-semibold">Ton emblème</legend>
          <div className="grid grid-cols-6 gap-2">
            {AVATARS.map(a => (
              <button key={a} type="button" onClick={() => setAvatar(a)} aria-pressed={avatar === a} aria-label={AVATAR_ART[a].label} title={AVATAR_ART[a].label} className={cx('grid aspect-square place-items-center rounded-full p-2.5 transition', avatar === a ? 'or-brosse text-sombre ring-2 ring-or-clair ring-offset-2 ring-offset-fond' : 'bg-surface-2 text-encre-2 ring-1 ring-ligne hover:text-encre')} data-testid={`avatar-${a}`}>
                <AvatarArt id={a} />
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-encre-3">{AVATAR_ART[avatar as keyof typeof AVATAR_ART]?.label}</p>
        </fieldset>
        {(local || error) && (
          <p className="rounded-xl bg-rouge-voile p-3 font-semibold text-rouge" role="alert">
            {local || error}
          </p>
        )}
        <Button type="submit" size="xl" disabled={busy || nickname.trim().length < 2}>
          {busy ? 'Connexion…' : 'Entrer dans la partie'}
        </Button>
        <Link href="/" className="text-center text-sm text-encre-2 hover:text-encre">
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
        <Centered title="Tu as été retiré de la partie" text="L’animateur t’a retiré de cette partie." />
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

function Centered({ title, text, spinner, tone, children, testId }: { title: string; text?: string; spinner?: boolean; tone?: 'good' | 'bad'; children?: ReactNode; testId?: string }) {
  return (
    <div className="flex flex-1 animate-in flex-col items-center justify-center gap-3 text-center" data-testid={testId}>
      {spinner && <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-ligne border-t-vert" />}
      <p className={cx('font-display text-4xl font-bold', tone === 'good' ? 'text-or-clair' : tone === 'bad' ? 'text-rouge' : 'text-encre')}>{title}</p>
      {text && <p className="max-w-xs text-lg text-encre-2">{text}</p>}
      {children}
    </div>
  );
}

function Lobby({ pub, me }: { pub: PublicState; me: PublicPlayer }) {
  const count = pub.players.filter(p => !p.kicked).length;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="player-lobby">
      <div className="arche cadre-or grid place-items-center bg-emeraude-nuit px-8 pb-6 pt-10">
        <Avatar avatar={me.avatar} team={me.team} size={104} />
      </div>
      <p className="font-display text-4xl font-bold text-or-clair">Tu es dans la partie</p>
      {me.team !== null && pub.teams[me.team] && (
        <span className="rounded-full px-5 py-2 text-xl font-semibold text-white" style={{ background: teamColor(me.team) }}>
          {pub.teams[me.team].name}
        </span>
      )}
      <p className="max-w-xs text-lg text-encre-2">Regarde l’écran de la salle : la partie commence bientôt.</p>
      <p className="text-sm text-encre-3">
        {count} joueur{count > 1 ? 's' : ''} connecté{count > 1 ? 's' : ''}, niveau {DIFFICULTY_RULES[pub.difficulty].label.toLowerCase()}
      </p>
    </div>
  );
}

function BuzzButton({ onBuzz, label = 'Buzzer' }: { onBuzz: () => void; label?: string }) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onClick={onBuzz}
      className={cx('mx-auto my-4 grid aspect-square w-72 max-w-full place-items-center rounded-full bg-rouge text-5xl font-bold text-white transition-transform duration-75', pressed ? 'scale-95 shadow-[0_6px_14px_-6px_var(--color-rouge)]' : 'shadow-[0_18px_40px_-12px_var(--color-rouge)]')}
      data-testid="buzz"
    >
      {label}
    </button>
  );
}

function ChoiceGrid({ choices, onChoose, trueFalse }: { choices: string[]; onChoose: (i: number) => void; trueFalse?: boolean }) {
  if (trueFalse)
    return (
      <div className="grid flex-1 grid-rows-2 gap-3">
        {choices.map((choice, i) => (
          <button key={i} type="button" onClick={() => onChoose(i)} className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-3xl font-display text-4xl font-bold text-white transition active:scale-[0.98]" style={{ background: TRUE_FALSE_COLORS[i] }} data-testid={`choice-${i}`}>
            <TrueFalseMark index={i} className="h-12 w-12" />
            {choice}
          </button>
        ))}
      </div>
    );
  return (
    <div className={cx('grid flex-1 gap-3', choices.length === 2 ? 'grid-rows-2' : choices.length === 3 ? 'grid-rows-3' : 'grid-cols-2 grid-rows-2')}>
      {choices.map((choice, i) => (
        <button key={i} type="button" onClick={() => onChoose(i)} className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center text-xl font-semibold text-white transition active:scale-[0.98]" style={{ background: ANSWER_COLORS[i] }} aria-label={`${SHAPE_NAMES[i]} : ${choice}`} data-testid={`choice-${i}`}>
          <Shape index={i} className="h-8 w-8 opacity-90" />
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
    if (!isBuzzVariant(c.variant) && answered) return;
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
      <p className="text-sm text-encre-2">
        Question {c.index + 1} sur {c.total}
        {c.variant === 'rapide' && <span className="ml-2 rounded-md bg-or-voile px-2 py-0.5 font-semibold text-or-clair">Rapide × 1,5</span>}
      </p>
      {pub.phase === 'open' && (myTurn || pub.phaseEndsAt !== null || pub.paused) && <Countdown remaining={myTurn && c.buzz.deadline ? Math.max(0, c.buzz.deadline - now) : remaining} total={myTurn ? BUZZ_ANSWER_MS : q.timeLimitMs} size={52} />}
    </div>
  );
  const err = error && (
    <p className="text-center font-semibold text-rouge" role="alert">
      {error}
    </p>
  );

  if (pub.phase === 'intro')
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p className="text-sm text-encre-2">
          Question {c.index + 1} sur {c.total}
        </p>
        <p className="text-2xl font-bold leading-snug tracking-tight">{q.prompt}</p>
        <p className="text-encre-3">{c.variant === 'qui-suis-je' ? 'Le premier indice arrive…' : c.variant === 'vrai-faux' ? 'Vrai ou faux ? Prépare-toi.' : 'Les réponses arrivent…'}</p>
      </div>
    );

  if (pub.phase === 'open') {
    if (me.eliminated) return <Centered title="Éliminé" text="Tu ne joues plus, mais tu peux suivre la partie sur l’écran." />;
    if (isBuzzVariant(c.variant)) {
      const current = c.buzz.current ? pub.players.find(p => p.id === c.buzz.current) : null;
      const who = c.variant === 'qui-suis-je';
      const teammate = current && current.team !== null && current.team === me.team && current.id !== me.id;
      const blockedByTeam = who && me.team !== null && !c.answeredIds.includes(me.id);
      return (
        <div className="flex flex-1 flex-col gap-3">
          {header}
          <p className="text-xl font-semibold leading-snug">{q.prompt}</p>
          {who && (
            <ol className="grid gap-1.5" data-testid="phone-clues">
              {q.clues.map((clue, i) => (
                <li key={i} className="animate-in rounded-lg bg-surface px-3 py-2 font-semibold ring-1 ring-ligne">
                  <span className="text-or">{i + 1}.</span> {clue}
                </li>
              ))}
              {!myTurn && q.clues.length < q.clueCount && <li className="text-sm text-encre-2">Plus tu buzzes tôt, plus tu gagnes de points.</li>}
            </ol>
          )}
          {myTurn ? (
            <>
              <p className="text-center text-xl font-bold text-or-clair">À toi ! Choisis vite.</p>
              <ChoiceGrid choices={q.choices} onChoose={choose} />
            </>
          ) : c.buzz.locked.includes(me.id) ? (
            <Centered title="Raté pour cette fois" text={blockedByTeam ? 'Ton équipe s’est trompée : elle ne peut plus buzzer sur cette question.' : 'Les autres peuvent encore buzzer.'} />
          ) : current ? (
            <Centered title={teammate ? `${current.nickname} répond pour ton équipe` : `${current.nickname} répond`} text="Si c’est faux, les buzzers se rouvrent." />
          ) : (
            <BuzzButton onBuzz={buzz} />
          )}
          {err}
        </div>
      );
    }
    if (answered) return <Centered title="Réponse envoyée" text="Attends la révélation sur l’écran de la salle." />;
    return (
      <div className="flex flex-1 flex-col gap-3">
        {header}
        <p className="text-xl font-semibold leading-snug">{q.prompt}</p>
        {c.variant === 'indices' && (
          <ol className="grid gap-1.5">
            {q.clues.map((clue, i) => (
              <li key={i} className="animate-in rounded-lg bg-surface px-3 py-2 font-semibold ring-1 ring-ligne">
                {i + 1}. {clue}
              </li>
            ))}
            <li className="text-sm text-encre-2">
              Indice {q.clues.length} sur {q.clueCount} : réponds tôt pour gagner plus.
            </li>
          </ol>
        )}
        <ChoiceGrid choices={q.choices} onChoose={choose} trueFalse={c.variant === 'vrai-faux'} />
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
        <div className={cx('-mx-4 -my-5 flex flex-1 animate-in flex-col items-center justify-center gap-3 px-6 text-center text-white', result.correct ? 'bg-vert' : 'bg-rouge')} data-testid="player-result">
          <p className="font-display text-5xl font-bold">{result.correct ? 'Bonne réponse' : 'Raté'}</p>
          {result.correct ? (
            <>
              <p className="font-display text-7xl font-bold tabular-nums">+{fr(result.points)}</p>
              {!isBuzzVariant(c.variant) && <p className="text-lg text-white/85">Répondu en {formatSeconds(result.ms)}</p>}
              {c.variant === 'qui-suis-je' && <p className="text-lg text-white/85">Buzz après {formatSeconds(result.ms)}</p>}
            </>
          ) : (
            <p className="text-xl">La réponse était : {correctText}</p>
          )}
          {nowOut && <p className="mt-2 rounded-full bg-white/20 px-4 py-1.5 font-semibold">Tu es éliminé</p>}
        </div>
      );
    return <Centered title={isBuzzVariant(c.variant) ? 'Question terminée' : 'Temps écoulé'} text={`La réponse était : ${correctText}`} />;
  }

  const list = ranking(pub.players);
  const rank = list.findIndex(p => p.id === me.id) + 1;
  const teamRank = me.team !== null ? teamRanking(pub.teams).indexOf(me.team) + 1 : 0;
  return <Centered title={rank ? `${ordinal(rank)} sur ${list.length}` : 'Classement'} text={teamRank ? `Ton équipe est ${ordinal(teamRank, true)}.` : 'Regarde le classement sur l’écran.'} />;
}

function FamilyPlayer({ pub, session, me }: { pub: PublicState; session: PlayerSession; me: PublicPlayer }) {
  const f = pub.family!;
  const myTeam = me.team;
  const [error, setError] = useState<string | null>(null);
  const buzzer = f.buzzWinner ? pub.players.find(p => p.id === f.buzzWinner) : null;
  const teamName = (t: number | null) => (t === null ? '' : (pub.teams[t]?.name ?? ''));

  const canBuzz = myTeam !== null && f.buzzOpen && !f.buzzWinner && ((pub.phase === 'ff-faceoff' && !f.faceoffTried.includes(myTeam)) || (pub.phase === 'ff-steal' && f.stealTeam === null && myTeam !== f.control));

  async function buzz() {
    navigator.vibrate?.(80);
    try {
      await session.buzz();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  let body: ReactNode;
  if (canBuzz) body = <BuzzButton onBuzz={buzz} label={pub.phase === 'ff-steal' ? 'Voler' : 'Buzzer'} />;
  else if (pub.phase === 'ff-faceoff') {
    if (buzzer?.id === me.id) body = <Centered tone="good" title="À toi !" text="Donne ta réponse à voix haute." testId="my-turn" />;
    else if (buzzer) body = <Centered title={`${buzzer.nickname} a buzzé`} text={`Écoute la réponse de ${teamName(buzzer.team)}.`} />;
    else if (myTeam !== null && f.faceoffTried.includes(myTeam)) body = <Centered title="Ton équipe a déjà tenté" text="Les autres équipes peuvent encore buzzer." />;
    else body = <Centered title="Prépare-toi" text="Le buzzer apparaîtra quand l’animateur l’ouvrira." testId="buzz-closed" />;
  } else if (pub.phase === 'ff-play') {
    body = f.control === myTeam ? <Centered tone="good" title="Ton équipe a la main" text="Donnez vos réponses à voix haute, chacun votre tour." /> : <Centered title={`${teamName(f.control)} joue`} text="Écoute et attends ton tour." />;
  } else if (pub.phase === 'ff-steal') {
    if (f.stealTeam === myTeam) body = <Centered tone="good" title="Vol !" text={buzzer?.id === me.id ? 'Donne la réponse de ton équipe à voix haute.' : 'Concertez-vous : une seule réponse pour voler la cagnotte.'} />;
    else if (f.stealTeam !== null) body = <Centered title="Tentative de vol" text={`${teamName(f.stealTeam)} tente de voler la cagnotte.`} />;
    else body = <Centered title="Tentative de vol" text="Les autres équipes peuvent buzzer pour voler." />;
  } else if (pub.phase === 'ff-round-end' && f.roundWinner !== null) {
    body = (
      <Centered tone={f.roundWinner === myTeam ? 'good' : undefined} title={`${teamName(f.roundWinner)} : +${f.roundPoints}`}>
        <ol className="mt-3 grid w-full max-w-xs gap-1.5">
          {teamRanking(pub.teams).map(t => (
            <li key={t} className="flex items-center justify-between rounded-lg px-3 py-2 font-semibold text-white" style={{ background: teamColor(t) }}>
              <span className="truncate">{pub.teams[t].name}</span>
              <span className="tabular-nums">{pub.teams[t].score}</span>
            </li>
          ))}
        </ol>
      </Centered>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <p className="text-sm text-encre-2">
          Manche {f.index + 1} sur {f.total}
          {f.multiplier > 1 && <span className="ml-2 rounded-md bg-or-voile px-2 py-0.5 font-semibold text-or-clair">Points × {f.multiplier}</span>}
        </p>
        <p className="mt-1 text-2xl font-bold leading-snug tracking-tight">{f.prompt}</p>
        {pub.phase !== 'ff-round-end' && (
          <p className="mt-2 text-sm text-encre-2">
            Cagnotte <b className="font-display text-base text-or-clair">{f.pot}</b>
            {f.strikes > 0 && (
              <span className="ml-3 font-semibold text-rouge">
                {f.strikes} erreur{f.strikes > 1 ? 's' : ''}
              </span>
            )}
          </p>
        )}
      </div>
      {body}
      {error && (
        <p className="text-center font-semibold text-rouge" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function FinalRank({ pub, me }: { pub: PublicState; me: PublicPlayer }) {
  let title: string;
  let text: string;
  let place = 0;
  if (pub.teams.length > 0) {
    const order = teamRanking(pub.teams);
    place = me.team !== null ? order.indexOf(me.team) + 1 : 0;
    title = place === 1 ? 'Ton équipe gagne !' : `${pub.teams[order[0]].name} gagne`;
    text = place ? `Ton équipe termine ${ordinal(place, true)} sur ${order.length}.` : '';
  } else {
    const list = ranking(pub.players);
    place = list.findIndex(p => p.id === me.id) + 1;
    title = place === 1 ? 'Tu gagnes !' : `${ordinal(place)} sur ${list.length}`;
    text = `${fr(me.score)} points.`;
  }
  const medal = place >= 1 && place <= 3;
  return (
    <div className="flex flex-1 animate-in flex-col items-center justify-center gap-4 text-center" data-testid="final-rank">
      <div className={cx('arche relative grid place-items-center px-9 pb-6 pt-12', medal ? 'cadre-or bg-emeraude-nuit' : 'bg-surface ring-1 ring-ligne')}>
        <Avatar avatar={me.avatar} team={me.team} size={96} />
        {place > 0 && (
          <span className={cx('absolute -bottom-4 grid h-12 min-w-12 place-items-center rounded-full px-3 font-display text-2xl font-bold', place === 1 ? 'or-brosse text-sombre' : place === 2 ? 'bg-[#d9dfe3] text-sombre' : place === 3 ? 'bg-[#c98a5a] text-sombre' : 'bg-surface-2 text-encre ring-1 ring-ligne')}>
            {place}
          </span>
        )}
      </div>
      <p className={cx('mt-4 font-display text-4xl font-bold', place === 1 ? 'text-or-clair' : 'text-encre')}>{title}</p>
      {text && <p className="text-lg text-encre-2">{text}</p>}
      <p className="font-arabic text-3xl text-or" lang="ar" dir="rtl">
        بَارَكَ اللَّهُ فِيكُمْ
      </p>
      <p className="text-encre-2">Merci d’avoir joué.</p>
      <Link href="/" className="mt-2 w-full max-w-xs">
        <Button size="lg" className="w-full" data-testid="back-home">
          Retour à l’accueil
        </Button>
      </Link>
    </div>
  );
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
