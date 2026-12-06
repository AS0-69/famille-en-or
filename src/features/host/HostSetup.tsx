'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Button, cx, DemoBanner, edge, Logo, Plaque, Spinner, teamColor } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { HostAccess } from '@/features/backend/types';
import type { ContentSelection } from '@/features/content/catalog';
import { DIFFICULTIES, type CatalogEntry, type Difficulty } from '@/features/content/types';
import { DEFAULT_TEAM_NAMES, DIFFICULTY_RULES, MAX_TEAMS, type Format } from '@/features/game/types';

type Mode = 'classic' | 'family-feud';

const MODES: Array<{ id: Mode; title: string; text: string; icon: string }> = [
  { id: 'family-feud', title: 'Une famille en or', text: 'Les équipes devinent les réponses d’un sondage. Face-à-face au buzzer, vol après les erreurs.', icon: '🏆' },
  { id: 'classic', title: 'Quiz', text: 'Questions à choix sur les téléphones, minuteur, points selon la rapidité et classement.', icon: '⏱️' },
];

const FORMATS: Array<{ id: Format; title: string; text: string }> = [
  { id: 'standard', title: 'Classique', text: 'Tout le monde répond, les plus rapides marquent le plus.' },
  { id: 'mixte', title: 'Parcours mixte', text: 'Alterne questions classiques, manches rapides, duels de buzzers et indices.' },
  { id: 'rapide', title: 'Manche rapide', text: 'Très peu de temps par question, points × 1,5.' },
  { id: 'mort-subite', title: 'Mort subite', text: 'Une erreur et on est éliminé. Le dernier en jeu gagne.' },
  { id: 'buzzer', title: 'Duel de buzzers', text: 'Le premier qui buzze répond seul. S’il se trompe, les autres peuvent buzzer.' },
  { id: 'indices', title: 'Indices progressifs', text: 'Un indice toutes les quelques secondes. Moins il en faut, plus ça rapporte.' },
];

export function HostSetup() {
  const backend = getBackend();
  const router = useRouter();
  const [access, setAccess] = useState<HostAccess | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('family-feud');
  const [picked, setPicked] = useState<Record<Mode, string[]>>({ 'family-feud': [], classic: [] });
  const [difficulty, setDifficulty] = useState<Difficulty>('moyen');
  const [format, setFormat] = useState<Format>('standard');
  const [count, setCount] = useState(10);
  const [rounds, setRounds] = useState(5);
  const [teamCount, setTeamCount] = useState<Record<Mode, number>>({ 'family-feud': 2, classic: 0 });
  const [teamNames, setTeamNames] = useState<string[]>(DEFAULT_TEAM_NAMES);
  const [strikes, setStrikes] = useState<number | null>(null);
  const [finalDouble, setFinalDouble] = useState(true);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    backend.getHostAccess().then(setAccess);
  }, [backend]);

  useEffect(() => {
    if (!access?.allowed) return;
    backend.getCatalog().then(setCatalog).catch((e: Error) => setError(e.message));
  }, [backend, access?.allowed]);

  const categories = useMemo(() => catalog?.filter(c => c.mode === mode) ?? [], [catalog, mode]);
  const selected = picked[mode];
  const inSelection = selected.length ? categories.filter(c => selected.includes(c.id)) : categories;
  const available = inSelection.reduce((s, c) => s + (mode === 'classic' && format === 'indices' ? c.clues : DIFFICULTIES.reduce((n, d) => n + c.counts[d], 0)), 0);
  const atLevel = inSelection.reduce((s, c) => s + c.counts[difficulty], 0);
  const teams = teamCount[mode];

  if (!access) return <Spinner label="Chargement…" />;
  if (!access.serverReady) return <SetupNeeded />;
  if (!access.allowed) return <Unlock onDone={() => backend.getHostAccess().then(setAccess)} />;

  function toggle(id: string) {
    const current = picked[mode].length ? picked[mode] : [];
    setPicked({ ...picked, [mode]: current.includes(id) ? current.filter(x => x !== id) : [...current, id] });
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    const selection: ContentSelection = mode === 'classic' ? { mode, categories: selected, difficulty, count, format } : { mode, categories: selected, difficulty, rounds };
    try {
      const { roomId } = await backend.createRoom({
        selection,
        settings: {
          difficulty,
          format: mode === 'classic' ? format : 'standard',
          teamCount: teams,
          teamNames: teamNames.slice(0, teams),
          finalDouble,
          ...(strikes !== null ? { maxStrikes: strikes } : {}),
        },
      });
      router.push(`/animer/salon/${roomId}`);
    } catch (err) {
      setError((err as Error).message);
      setCreating(false);
    }
  }

  return (
    <Shell>
      <form onSubmit={create} className="mx-auto grid max-w-5xl gap-10">
        <h1 className="font-display text-4xl font-extrabold sm:text-5xl">Préparer une partie</h1>

        <Section title="Le jeu">
          <div className="grid gap-4 sm:grid-cols-2">
            {MODES.map(m => (
              <Choice key={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} name="mode" large>
                <span className="text-4xl" aria-hidden>
                  {m.icon}
                </span>
                <span className="mt-2 block font-display text-2xl font-extrabold">{m.title}</span>
                <span className="mt-1 block text-ivoire/75">{m.text}</span>
              </Choice>
            ))}
          </div>
        </Section>

        <Section title="Les questions" aside={catalog ? `${selected.length ? `${selected.length} catégorie${selected.length > 1 ? 's' : ''}` : 'Toutes les catégories'}, ${available} questions` : undefined}>
          {!catalog && !error && <p className="text-ivoire/60">Chargement du catalogue…</p>}
          <div className="flex flex-wrap gap-2.5">
            <Chip active={!selected.length} onClick={() => setPicked({ ...picked, [mode]: [] })}>
              Toutes
            </Chip>
            {categories.map(c => (
              <Chip key={c.id} active={selected.includes(c.id)} onClick={() => toggle(c.id)}>
                <span aria-hidden>{c.emoji}</span> {c.title}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Le niveau">
          <div className="grid gap-3 sm:grid-cols-3">
            {DIFFICULTIES.map(d => (
              <Choice key={d} checked={difficulty === d} onChange={() => setDifficulty(d)} name="difficulty">
                <span className="block font-display text-2xl font-extrabold">{DIFFICULTY_RULES[d].label}</span>
                <span className="mt-1 block text-sm text-ivoire/70">{DIFFICULTY_RULES[d].hint}</span>
              </Choice>
            ))}
          </div>
          <p className="mt-3 text-sm text-ivoire/60">
            {atLevel} questions de ce niveau dans la sélection ; s’il en manque, la partie se complète avec le niveau voisin.
          </p>
        </Section>

        {mode === 'classic' && (
          <Section title="Le déroulé">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FORMATS.map(f => (
                <Choice key={f.id} checked={format === f.id} onChange={() => setFormat(f.id)} name="format">
                  <span className="block font-display text-xl font-extrabold">{f.title}</span>
                  <span className="mt-1 block text-sm text-ivoire/70">{f.text}</span>
                </Choice>
              ))}
            </div>
            <Field label="Nombre de questions" className="mt-5 max-w-xs">
              <Segmented value={count} onChange={setCount} options={[5, 10, 15, 20]} />
            </Field>
          </Section>
        )}

        <Section title="Les équipes">
          <div className="flex flex-wrap gap-2.5">
            {mode === 'classic' && (
              <Chip active={teams === 0} onClick={() => setTeamCount({ ...teamCount, classic: 0 })}>
                Chacun pour soi
              </Chip>
            )}
            {Array.from({ length: MAX_TEAMS - 1 }, (_, i) => i + 2).map(n => (
              <Chip key={n} active={teams === n} onClick={() => setTeamCount({ ...teamCount, [mode]: n })}>
                {n} équipes
              </Chip>
            ))}
          </div>
          {teams > 0 && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: teams }, (_, i) => (
                <label key={i} className="flex items-center gap-3 rounded-2xl bg-nuit-2/60 p-2 pl-3 ring-1 ring-white/10 focus-within:ring-2 focus-within:ring-lanterne-2">
                  <span className="h-8 w-8 shrink-0 rounded-full" style={{ background: teamColor(i) }} aria-hidden />
                  <span className="sr-only">Nom de l’équipe {i + 1}</span>
                  <input value={teamNames[i]} maxLength={24} onChange={e => setTeamNames(teamNames.map((n, j) => (j === i ? e.target.value : n)))} className="w-full bg-transparent py-2 font-display text-lg font-bold outline-none" />
                </label>
              ))}
            </div>
          )}
          {teams > 0 && <p className="mt-3 text-sm text-ivoire/60">Les joueurs sont répartis automatiquement. Dans la salle d’attente, cliquez sur un joueur pour le changer d’équipe.</p>}
        </Section>

        {mode === 'family-feud' && (
          <Section title="Les manches">
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="Nombre de manches">
                <Segmented value={rounds} onChange={setRounds} options={[3, 5, 8, 10]} />
              </Field>
              <Field label="Erreurs avant le vol">
                <select value={strikes ?? ''} onChange={e => setStrikes(e.target.value === '' ? null : Number(e.target.value))} className="w-full rounded-xl bg-ivoire px-4 py-3 font-bold text-encre focus:outline-4 focus:outline-lanterne-2">
                  <option value="">Selon le niveau ({DIFFICULTY_RULES[difficulty].strikes})</option>
                  {[1, 2, 3, 4, 5].map(n => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                  <option value={0}>Illimité (pas de vol)</option>
                </select>
              </Field>
              <label className="flex cursor-pointer items-center gap-3 self-end rounded-2xl bg-nuit-2/60 p-4 ring-1 ring-white/10">
                <input type="checkbox" checked={finalDouble} onChange={e => setFinalDouble(e.target.checked)} className="h-6 w-6 accent-[var(--color-lanterne)]" />
                <span className="font-bold">Dernière manche à points doublés</span>
              </label>
            </div>
          </Section>
        )}

        {error && (
          <p className="rounded-2xl bg-corail/20 p-4 font-bold ring-1 ring-corail/60" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-5">
          <Button type="submit" size="xl" variant="gold" disabled={creating || available === 0}>
            {creating ? 'Création…' : 'Créer la partie'}
          </Button>
          <p className="text-ivoire/65">Un code à 6 chiffres et un QR code s’afficheront pour les joueurs.</p>
        </div>
      </form>
    </Shell>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold text-lanterne-2">{title}</h2>
        {aside && <p className="text-sm text-ivoire/60">{aside}</p>}
      </div>
      {children}
    </section>
  );
}

function Choice({ checked, onChange, name, large, children }: { checked: boolean; onChange: () => void; name: string; large?: boolean; children: ReactNode }) {
  return (
    <label className={cx('relative block cursor-pointer rounded-3xl ring-2 transition focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-lanterne-2', large ? 'p-6' : 'p-4', checked ? 'bg-vert/15 ring-vert-2' : 'bg-plateau/70 ring-white/10 hover:ring-white/30')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {checked && (
        <span className="absolute right-4 top-4 grid h-7 w-7 place-items-center rounded-full bg-vert-2 font-bold text-encre" aria-hidden>
          ✓
        </span>
      )}
      {children}
    </label>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx('piece rounded-full px-4 py-2 font-display font-bold', active ? 'text-encre' : 'text-ivoire ring-1 ring-white/15')}
      style={{ background: active ? 'var(--color-lanterne)' : 'var(--color-plateau-2)', ...edge(active ? 'var(--color-lanterne)' : 'var(--color-plateau-2)') }}
    >
      {children}
    </button>
  );
}

function Segmented<T extends number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: T[] }) {
  return (
    <div className="flex gap-1 rounded-2xl bg-nuit-2/70 p-1 ring-1 ring-white/10" role="radiogroup">
      {options.map(o => (
        <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)} className={cx('flex-1 rounded-xl px-3 py-2.5 font-display text-lg font-extrabold transition', value === o ? 'bg-lanterne text-encre' : 'text-ivoire/80 hover:bg-white/5')}>
          {o}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <span className="mb-2 block font-bold">{label}</span>
      {children}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      {getBackend().kind === 'demo' && <DemoBanner />}
      <header className="flex items-center justify-between px-5 py-5 sm:px-10">
        <Link href="/" aria-label="Accueil">
          <Logo />
        </Link>
      </header>
      <main className="px-5 pb-20 sm:px-10">{children}</main>
    </div>
  );
}

function Unlock({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await getBackend().unlockHost(code);
    setBusy(false);
    if (r.ok) onDone();
    else setError(r.reason);
  }
  return (
    <Shell>
      <Plaque className="mx-auto max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <h1 className="font-display text-3xl font-extrabold">Espace animateur</h1>
          <p className="text-ivoire/75">Saisis le code animateur de la CIMG. Il reste mémorisé sur cet appareil pendant 30 jours.</p>
          <input type="password" required autoFocus autoComplete="current-password" value={code} onChange={e => setCode(e.target.value)} aria-label="Code animateur" className="rounded-xl bg-ivoire px-4 py-3.5 text-xl font-bold text-encre focus:outline-4 focus:outline-lanterne-2" />
          {error && (
            <p className="font-bold text-corail" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? 'Vérification…' : 'Entrer'}
          </Button>
        </form>
      </Plaque>
    </Shell>
  );
}

function SetupNeeded() {
  return (
    <Shell>
      <Plaque className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl font-extrabold">La base de données n’est pas encore reliée</h1>
        <p className="mt-3 text-ivoire/80">Les variables publiques de Supabase sont présentes, mais le serveur ne trouve pas la connexion Postgres.</p>
        <ol className="mt-5 grid list-decimal gap-2 pl-6 text-ivoire/90">
          <li>Dans Vercel, ouvrez le projet, onglet Storage, et vérifiez que la base Supabase est bien connectée à ce projet.</li>
          <li>Vérifiez que la variable POSTGRES_URL existe dans Settings, Environment Variables.</li>
          <li>Relancez un déploiement (Deployments, Redeploy). Le reste se configure tout seul.</li>
        </ol>
      </Plaque>
    </Shell>
  );
}
