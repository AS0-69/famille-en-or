'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Card, cx, DemoBanner, Logo, SoundToggle, Spinner, teamColor } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { HostAccess } from '@/features/backend/types';
import type { ContentSelection } from '@/features/content/catalog';
import { DIFFICULTIES, type CatalogEntry, type Difficulty } from '@/features/content/types';
import { DEFAULT_TEAM_NAMES, DIFFICULTY_RULES, MAX_TEAMS, type Format } from '@/features/game/types';
import { unlockAudio } from '@/features/sound/sfx';

type Mode = 'classic' | 'family-feud';

const MODES: Array<{ id: Mode; title: string; text: string }> = [
  { id: 'family-feud', title: 'Une famille en or', text: 'Les équipes retrouvent les réponses d’un sondage, à l’oral.' },
  { id: 'classic', title: 'Quiz', text: 'Questions à choix sur les téléphones, classement en direct.' },
];

const FORMATS: Array<{ id: Format; title: string }> = [
  { id: 'standard', title: 'Classique' },
  { id: 'mixte', title: 'Parcours mixte' },
  { id: 'rapide', title: 'Manche rapide' },
  { id: 'buzzer', title: 'Duel de buzzers' },
  { id: 'indices', title: 'Indices progressifs' },
  { id: 'mort-subite', title: 'Mort subite' },
];

const fr = (n: number) => n.toLocaleString('fr-FR');

function scoringText(mode: Mode, difficulty: Difficulty, format: Format, teams: number, strikes: number, finalDouble: boolean): string[] {
  const r = DIFFICULTY_RULES[difficulty];
  if (mode === 'family-feud') {
    return [
      'Chaque réponse trouvée ajoute ses points du sondage à la cagnotte de la manche (100 points en tout).',
      strikes > 0 ? `Après ${strikes} erreur${strikes > 1 ? 's' : ''}, une autre équipe peut voler la cagnotte en une seule réponse.` : 'Erreurs illimitées : pas de vol.',
      `L’équipe qui gagne la manche empoche la cagnotte.${finalDouble ? ' La dernière manche compte double.' : ''}`,
    ];
  }
  const lines = [`Bonne réponse : ${fr(r.base)} points en répondant tout de suite, ${fr(r.base / 2)} à la dernière seconde. ${r.seconds} secondes par question.`];
  if (format === 'rapide' || format === 'mixte') lines.push(`Manche rapide : temps réduit, points × 1,5.`);
  if (format === 'buzzer' || format === 'mixte') lines.push(`Duel de buzzers : ${fr(r.base)} points pour le premier qui répond juste.`);
  if (format === 'indices' || format === 'mixte') lines.push('Indices : chaque indice dévoilé retire un tiers des points.');
  if (format === 'mort-subite') lines.push('Mort subite : une erreur et on est éliminé.');
  if (teams > 0) lines.push('Score d’équipe : moyenne des joueurs, pour qu’une équipe nombreuse ne soit pas avantagée.');
  return lines;
}

export function HostSetup() {
  const backend = getBackend();
  const router = useRouter();
  const [access, setAccess] = useState<HostAccess | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('family-feud');
  const [difficulty, setDifficulty] = useState<Difficulty>('moyen');
  const [format, setFormat] = useState<Format>('standard');
  const [count, setCount] = useState(10);
  const [rounds, setRounds] = useState(5);
  const [teamCount, setTeamCount] = useState<Record<Mode, number>>({ 'family-feud': 2, classic: 0 });
  const [teamNames, setTeamNames] = useState<string[]>(DEFAULT_TEAM_NAMES);
  const [strikes, setStrikes] = useState<number | null>(null);
  const [finalDouble, setFinalDouble] = useState(true);
  const [creating, setCreating] = useState<string | null>(null);

  useEffect(() => {
    backend.getHostAccess().then(setAccess);
  }, [backend]);

  useEffect(() => {
    if (!access?.allowed) return;
    backend.getCatalog().then(setCatalog).catch((e: Error) => setError(e.message));
  }, [backend, access?.allowed]);

  const categories = useMemo(() => catalog?.filter(c => c.mode === mode) ?? [], [catalog, mode]);
  const teams = teamCount[mode];
  const effectiveStrikes = strikes ?? DIFFICULTY_RULES[difficulty].strikes;

  if (!access) return <Spinner label="Chargement…" />;
  if (!access.serverReady) return <SetupNeeded />;
  if (!access.allowed) return <Unlock onDone={() => backend.getHostAccess().then(setAccess)} />;

  const available = (c: CatalogEntry) => (mode === 'classic' && format === 'indices' ? c.clues : DIFFICULTIES.reduce((n, d) => n + c.counts[d], 0));
  const total = categories.reduce((s, c) => s + available(c), 0);

  async function launch(id: string, categoryIds: string[]) {
    unlockAudio();
    setError(null);
    setCreating(id);
    const selection: ContentSelection = mode === 'classic' ? { mode, categories: categoryIds, difficulty, count, format } : { mode, categories: categoryIds, difficulty, rounds };
    try {
      const { roomId } = await backend.createRoom({
        selection,
        settings: {
          difficulty,
          format: mode === 'classic' ? format : 'standard',
          teamCount: teams,
          teamNames: teamNames.slice(0, teams).map((n, i) => n.trim() || DEFAULT_TEAM_NAMES[i]),
          finalDouble,
          ...(strikes !== null ? { maxStrikes: strikes } : {}),
        },
      });
      router.push(`/animer/salon/${roomId}`);
    } catch (err) {
      setError((err as Error).message);
      setCreating(null);
    }
  }

  return (
    <Shell>
      <div className="mx-auto grid max-w-6xl gap-8">
        <div className="grid gap-2 sm:grid-cols-2" role="tablist" aria-label="Choix du jeu">
          {MODES.map(m => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={cx('rounded-2xl p-5 text-left transition', mode === m.id ? 'bg-vert text-white shadow-[0_10px_30px_-14px_var(--color-vert)]' : 'bg-surface ring-1 ring-ligne hover:ring-encre-3')}
              data-testid={`mode-${m.id}`}
            >
              <span className="block text-2xl font-bold tracking-tight">{m.title}</span>
              <span className={cx('mt-1 block', mode === m.id ? 'text-white/85' : 'text-encre-2')}>{m.text}</span>
            </button>
          ))}
        </div>

        <Card className="grid gap-6 p-5 sm:p-6">
          <div className="grid gap-6 lg:grid-cols-[auto_1fr_auto]">
            <Field label="Niveau">
              <Segmented value={difficulty} onChange={setDifficulty} options={DIFFICULTIES.map(d => ({ value: d, label: DIFFICULTY_RULES[d].label }))} testId="difficulty" />
            </Field>
            <Field label="Équipes">
              <Segmented
                value={teams}
                onChange={n => setTeamCount({ ...teamCount, [mode]: n })}
                options={[...(mode === 'classic' ? [{ value: 0, label: 'Chacun pour soi' }] : []), ...Array.from({ length: MAX_TEAMS - 1 }, (_, i) => ({ value: i + 2, label: String(i + 2) }))]}
                testId="teams"
              />
            </Field>
            {mode === 'family-feud' ? (
              <Field label="Manches">
                <Segmented value={rounds} onChange={setRounds} options={[3, 5, 8, 10].map(n => ({ value: n, label: String(n) }))} testId="length" />
              </Field>
            ) : (
              <Field label="Questions">
                <Segmented value={count} onChange={setCount} options={[5, 10, 15, 20].map(n => ({ value: n, label: String(n) }))} testId="length" />
              </Field>
            )}
          </div>

          {mode === 'classic' && (
            <Field label="Déroulé">
              <Segmented value={format} onChange={setFormat} options={FORMATS.map(f => ({ value: f.id, label: f.title }))} testId="format" />
            </Field>
          )}

          <div className="grid gap-5 border-t border-ligne pt-5 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-sm font-semibold">Barème</p>
              <ul className="mt-1.5 grid gap-1 text-sm text-encre-2" data-testid="scoring">
                {scoringText(mode, difficulty, format, teams, effectiveStrikes, finalDouble).map(l => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
            {mode === 'family-feud' && (
              <div className="flex flex-wrap items-end gap-4">
                <label className="grid gap-1.5 text-sm font-semibold">
                  Erreurs avant le vol
                  <select value={strikes ?? ''} onChange={e => setStrikes(e.target.value === '' ? null : Number(e.target.value))} className="h-10 rounded-xl bg-surface px-3 font-normal ring-1 ring-ligne ring-inset">
                    <option value="">Selon le niveau ({DIFFICULTY_RULES[difficulty].strikes})</option>
                    {[1, 2, 3, 4, 5].map(n => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                    <option value={0}>Illimitées</option>
                  </select>
                </label>
                <label className="flex h-10 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                  <input type="checkbox" checked={finalDouble} onChange={e => setFinalDouble(e.target.checked)} className="h-5 w-5 accent-[var(--color-vert)]" />
                  Dernière manche doublée
                </label>
              </div>
            )}
          </div>

          {teams > 0 && (
            <details className="group border-t border-ligne pt-5">
              <summary className="cursor-pointer list-none text-sm font-semibold text-vert hover:underline">
                <span className="group-open:hidden">Renommer les équipes</span>
                <span className="hidden group-open:inline">Masquer les noms des équipes</span>
              </summary>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: teams }, (_, i) => (
                  <label key={i} className="flex h-11 items-center gap-2.5 rounded-xl bg-fond pl-3 ring-1 ring-ligne ring-inset focus-within:ring-2 focus-within:ring-vert">
                    <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: teamColor(i) }} aria-hidden />
                    <span className="sr-only">Nom de l’équipe {i + 1}</span>
                    <input value={teamNames[i]} maxLength={24} onChange={e => setTeamNames(teamNames.map((n, j) => (j === i ? e.target.value : n)))} className="h-full w-full min-w-0 bg-transparent pr-3 font-semibold outline-none" />
                  </label>
                ))}
              </div>
            </details>
          )}
        </Card>

        <section aria-labelledby="themes">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="themes" className="text-xl font-bold tracking-tight">
              Choisis un thème pour lancer la partie
            </h2>
            <p className="text-sm text-encre-2">Les joueurs rejoignent ensuite avec un code et un QR code.</p>
          </div>
          {error && (
            <p className="mb-4 rounded-xl bg-rouge-pale p-4 font-semibold text-rouge" role="alert">
              {error}
            </p>
          )}
          {!catalog && !error ? (
            <p className="text-encre-2">Chargement des thèmes…</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <ThemeCard title="Tous les thèmes" detail={`${fr(total)} ${mode === 'family-feud' ? 'sondages' : 'questions'} mélangés`} featured busy={creating === '*'} disabled={!!creating || total === 0} onClick={() => launch('*', [])} testId="theme-all" />
              {categories.map(c => {
                const n = available(c);
                const level = c.counts[difficulty];
                return (
                  <ThemeCard
                    key={c.id}
                    title={c.title}
                    detail={mode === 'classic' && format === 'indices' ? `${n} questions à indices` : `${n} ${mode === 'family-feud' ? 'sondages' : 'questions'}, dont ${level} en ${DIFFICULTY_RULES[difficulty].label.toLowerCase()}`}
                    busy={creating === c.id}
                    disabled={!!creating || n === 0}
                    onClick={() => launch(c.id, [c.id])}
                    testId={`theme-${c.id}`}
                  />
                );
              })}
            </div>
          )}
          <p className="mt-4 text-sm text-encre-3">S’il manque des questions du niveau choisi, la partie se complète avec le niveau voisin.</p>
        </section>
      </div>
    </Shell>
  );
}

function ThemeCard({ title, detail, featured, busy, disabled, onClick, testId }: { title: string; detail: string; featured?: boolean; busy: boolean; disabled: boolean; onClick: () => void; testId: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'group flex min-h-28 flex-col justify-between rounded-2xl p-5 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
        featured ? 'bg-vert-nuit text-white hover:bg-vert-fonce' : 'bg-surface ring-1 ring-ligne hover:ring-2 hover:ring-vert',
      )}
      data-testid={testId}
    >
      <span className="text-lg font-bold leading-snug tracking-tight">{title}</span>
      <span className="mt-3 flex items-end justify-between gap-3">
        <span className={cx('text-sm', featured ? 'text-white/75' : 'text-encre-2')}>{detail}</span>
        <span className={cx('shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold transition', featured ? 'bg-white/15' : 'bg-vert-pale text-vert group-hover:bg-vert group-hover:text-white')}>{busy ? 'Création…' : 'Lancer'}</span>
      </span>
    </button>
  );
}

function Segmented<T extends string | number>({ value, onChange, options, testId }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }>; testId?: string }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-fond p-1 ring-1 ring-ligne ring-inset" role="radiogroup" data-testid={testId}>
      {options.map(o => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('h-9 min-w-10 flex-auto whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition', value === o.value ? 'bg-surface text-encre shadow-[0_1px_3px_rgb(20_35_29/0.15)] ring-1 ring-ligne' : 'text-encre-2 hover:text-encre')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      {getBackend().kind === 'demo' && <DemoBanner />}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Link href="/" aria-label="Accueil">
          <Logo />
        </Link>
        <SoundToggle />
      </header>
      <main className="px-5 pb-20">{children}</main>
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
      <Card className="mx-auto max-w-sm">
        <form onSubmit={submit} className="grid gap-4">
          <h1 className="text-2xl font-bold tracking-tight">Espace animateur</h1>
          <p className="text-encre-2">Saisis le code animateur de la CIMG. Il reste mémorisé sur cet appareil pendant 30 jours.</p>
          <input type="password" required autoFocus autoComplete="current-password" value={code} onChange={e => setCode(e.target.value)} aria-label="Code animateur" className="h-12 rounded-xl bg-surface px-4 text-lg ring-1 ring-ligne ring-inset outline-none focus:ring-2 focus:ring-vert" />
          {error && (
            <p className="font-semibold text-rouge" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? 'Vérification…' : 'Entrer'}
          </Button>
        </form>
      </Card>
    </Shell>
  );
}

function SetupNeeded() {
  return (
    <Shell>
      <Card className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight">La base de données n’est pas encore reliée</h1>
        <p className="mt-3 text-encre-2">Les variables publiques de Supabase sont présentes, mais le serveur ne trouve pas la connexion Postgres.</p>
        <ol className="mt-5 grid list-decimal gap-2 pl-6">
          <li>Dans Vercel, ouvrez le projet, onglet Storage, et vérifiez que la base Supabase est bien connectée à ce projet.</li>
          <li>Vérifiez que la variable POSTGRES_URL existe dans Settings, Environment Variables.</li>
          <li>Relancez un déploiement (Deployments, Redeploy). Le reste se configure tout seul.</li>
        </ol>
      </Card>
    </Shell>
  );
}
