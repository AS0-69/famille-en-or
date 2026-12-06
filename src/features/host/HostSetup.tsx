'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, Card, cx, DemoBanner, Logo, Spinner } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { HostIdentity } from '@/features/backend/types';
import type { ContentSelection } from '@/features/content/catalog';
import type { CatalogEntry } from '@/features/content/types';
import { DEFAULT_SETTINGS } from '@/features/game/types';

type Mode = 'classic' | 'family-feud';

const MODES: Array<{ id: Mode; title: string; text: string; icon: string }> = [
  { id: 'family-feud', title: 'Une famille en or', text: 'Deux équipes, buzzer au face-à-face, réponses du sondage à deviner.', icon: '🏆' },
  { id: 'classic', title: 'Quiz classique', text: 'Questions à choix, minuteur, points selon la rapidité, classement.', icon: '⏱️' },
];

export function HostSetup() {
  const backend = getBackend();
  const router = useRouter();
  const [identity, setIdentity] = useState<HostIdentity | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('family-feud');
  const [quizId, setQuizId] = useState<string>('');
  const [categories, setCategories] = useState<string[]>([]);
  const [rounds, setRounds] = useState(5);
  const [maxStrikes, setMaxStrikes] = useState(DEFAULT_SETTINGS.maxStrikes);
  const [teamA, setTeamA] = useState(DEFAULT_SETTINGS.teamNames[0]);
  const [teamB, setTeamB] = useState(DEFAULT_SETTINGS.teamNames[1]);
  const [count, setCount] = useState<number | null>(null);
  const [timeLimit, setTimeLimit] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    backend.getHostIdentity().then(setIdentity);
  }, [backend]);

  useEffect(() => {
    if (!identity?.canHost) return;
    backend
      .getCatalog()
      .then(c => {
        setCatalog(c);
        const firstQuiz = c.find(e => e.mode === 'classic' && e.playable > 0);
        if (firstQuiz) setQuizId(firstQuiz.id);
      })
      .catch((e: Error) => setError(e.message));
  }, [backend, identity?.canHost]);

  const ffCats = useMemo(() => catalog?.filter(e => e.mode === 'family-feud') ?? [], [catalog]);
  const quizzes = useMemo(() => catalog?.filter(e => e.mode === 'classic') ?? [], [catalog]);
  const selectedCats = categories.length ? categories : ffCats.filter(c => c.playable > 0).map(c => c.id);
  const availableRounds = ffCats.filter(c => selectedCats.includes(c.id)).reduce((s, c) => s + c.playable, 0);

  if (!identity) return <Spinner label="Chargement…" />;
  if (!identity.signedIn) return <SignIn onDone={() => backend.getHostIdentity().then(setIdentity)} />;
  if (!identity.canHost)
    return (
      <Shell>
        <Card className="mx-auto max-w-lg text-center">
          <h1 className="text-2xl font-bold">Compte en attente</h1>
          <p className="mt-3 text-ivory/75">Ton compte ({identity.email}) n’est pas encore autorisé à animer. Un administrateur de la CIMG doit te donner le rôle « animateur ».</p>
          <Button variant="ghost" className="mt-6" onClick={() => backend.signOut().then(() => backend.getHostIdentity().then(setIdentity))}>
            Changer de compte
          </Button>
        </Card>
      </Shell>
    );

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    const selection: ContentSelection =
      mode === 'classic' ? { mode, quizId, count, shuffle: false } : { mode, categories: selectedCats, rounds: Math.min(rounds, availableRounds) };
    try {
      const { roomId } = await backend.createRoom({
        selection,
        settings: { maxStrikes, teamNames: [teamA.trim() || DEFAULT_SETTINGS.teamNames[0], teamB.trim() || DEFAULT_SETTINGS.teamNames[1]], timeLimit },
      });
      router.push(`/animer/salon/${roomId}`);
    } catch (err) {
      setError((err as Error).message);
      setCreating(false);
    }
  }

  return (
    <Shell>
      <form onSubmit={create} className="mx-auto grid max-w-4xl gap-6">
        <h1 className="text-3xl font-bold sm:text-4xl">Préparer une partie</h1>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold uppercase tracking-wider text-gold-300">1 · Mode de jeu</legend>
          {MODES.map(m => (
            <label key={m.id} className={cx('cursor-pointer rounded-3xl p-5 ring-2 transition', mode === m.id ? 'bg-brand/15 ring-brand' : 'bg-night-800 ring-white/10 hover:ring-white/25')}>
              <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="sr-only" />
              <span className="text-3xl">{m.icon}</span>
              <span className="mt-2 block text-xl font-bold">{m.title}</span>
              <span className="mt-1 block text-ivory/70">{m.text}</span>
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-sm font-semibold uppercase tracking-wider text-gold-300">2 · Questions</legend>
          {!catalog && !error && <p className="text-ivory/60">Chargement du catalogue…</p>}
          {mode === 'classic' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {quizzes.map(q => (
                <CatalogOption key={q.id} entry={q} type="radio" checked={quizId === q.id} onChange={() => setQuizId(q.id)} />
              ))}
            </div>
          )}
          {mode === 'family-feud' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {ffCats.map(c => (
                  <CatalogOption
                    key={c.id}
                    entry={c}
                    type="checkbox"
                    checked={selectedCats.includes(c.id) && c.playable > 0}
                    onChange={() => {
                      const base = categories.length ? categories : ffCats.filter(x => x.playable > 0).map(x => x.id);
                      setCategories(base.includes(c.id) ? base.filter(x => x !== c.id) : [...base, c.id]);
                    }}
                  />
                ))}
              </div>
              <p className="mt-3 text-sm text-ivory/60">{availableRounds} questions jouables dans cette sélection.</p>
            </>
          )}
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold uppercase tracking-wider text-gold-300">3 · Réglages</legend>
          {mode === 'family-feud' ? (
            <>
              <Field label="Nombre de manches">
                <select value={rounds} onChange={e => setRounds(Number(e.target.value))} className={selectClass}>
                  {[3, 5, 8, 10, 15].map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </Field>
              <Field label="Erreurs avant le vol">
                <select value={maxStrikes} onChange={e => setMaxStrikes(Number(e.target.value))} className={selectClass}>
                  {[1, 2, 3, 4, 5].map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                  <option value={0}>Illimité (pas de vol)</option>
                </select>
              </Field>
              <Field label="Nom de l’équipe 1">
                <input value={teamA} maxLength={24} onChange={e => setTeamA(e.target.value)} className={selectClass} />
              </Field>
              <Field label="Nom de l’équipe 2">
                <input value={teamB} maxLength={24} onChange={e => setTeamB(e.target.value)} className={selectClass} />
              </Field>
            </>
          ) : (
            <>
              <Field label="Nombre de questions">
                <select value={count ?? 0} onChange={e => setCount(Number(e.target.value) || null)} className={selectClass}>
                  <option value={0}>Toutes</option>
                  {[5, 10].map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </Field>
              <Field label="Temps par question">
                <select value={timeLimit ?? 0} onChange={e => setTimeLimit(Number(e.target.value) || null)} className={selectClass}>
                  <option value={0}>Celui de chaque question</option>
                  {[10, 20, 30, 45].map(n => (
                    <option key={n} value={n}>{n} secondes</option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </fieldset>

        {error && <p className="rounded-2xl bg-ans-3/20 p-4 text-ivory ring-1 ring-ans-3/50" role="alert">{error}</p>}

        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={creating || (mode === 'classic' ? !quizId : availableRounds === 0)}>
            {creating ? 'Création…' : 'Créer la partie'}
          </Button>
          <p className="text-sm text-ivory/60">Les joueurs rejoindront avec un code à 6 chiffres ou un QR code.</p>
        </div>
      </form>
    </Shell>
  );
}

const selectClass = 'w-full rounded-xl bg-white px-4 py-3 text-night focus:outline-3 focus:outline-gold';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-medium">{label}</span>
      {children}
    </label>
  );
}

function CatalogOption({ entry, type, checked, onChange }: { entry: CatalogEntry; type: 'radio' | 'checkbox'; checked: boolean; onChange: () => void }) {
  const disabled = entry.playable === 0;
  return (
    <label className={cx('flex gap-3 rounded-2xl p-4 ring-2 transition', disabled ? 'cursor-not-allowed bg-night-800/60 opacity-70 ring-white/5' : 'cursor-pointer', !disabled && (checked ? 'bg-brand/15 ring-brand' : 'bg-night-800 ring-white/10 hover:ring-white/25'))}>
      <input type={type} checked={checked} disabled={disabled} onChange={onChange} className="mt-1 h-5 w-5 accent-[var(--color-brand)]" />
      <span>
        <span className="block font-semibold">
          {entry.emoji} {entry.title}
        </span>
        <span className="block text-sm text-ivory/65">{disabled ? 'En attente de relecture' : `${entry.playable} question${entry.playable > 1 ? 's' : ''} jouable${entry.playable > 1 ? 's' : ''}`}</span>
        {entry.pending > 0 && <span className="mt-1 inline-block rounded-full bg-gold/20 px-2 py-0.5 text-xs text-gold-300">{entry.pending} en relecture</span>}
      </span>
    </label>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-pattern min-h-dvh">
      {getBackend().kind === 'demo' && <DemoBanner />}
      <header className="flex items-center justify-between p-5 sm:p-8">
        <Link href="/">
          <Logo />
        </Link>
      </header>
      <main className="px-5 pb-16 sm:px-8">{children}</main>
    </div>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await getBackend().signIn(email, password);
    setBusy(false);
    if (r.ok) onDone();
    else setError(r.reason);
  }
  return (
    <Shell>
      <Card className="mx-auto max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <h1 className="text-2xl font-bold">Espace animateur</h1>
          <p className="text-ivory/70">Connecte-toi avec le compte animateur fourni par la CIMG.</p>
          <Field label="E-mail">
            <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={selectClass} />
          </Field>
          <Field label="Mot de passe">
            <input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={selectClass} />
          </Field>
          {error && <p className="text-ans-3" role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</Button>
        </form>
      </Card>
    </Shell>
  );
}
