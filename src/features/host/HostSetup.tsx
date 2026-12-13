'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Card, cx, DemoBanner, Logo, SoundToggle, Spinner, teamColor } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { HostAccess } from '@/features/backend/types';
import type { ContentSelection } from '@/features/content/catalog';
import { DIFFICULTIES, type CatalogEntry, type Difficulty } from '@/features/content/types';
import { customToClassic, customToSurvey, loadCustom, saveCustom, type CustomQuiz, type CustomSurvey } from '@/features/content/custom';
import { DEFAULT_TEAM_NAMES, DIFFICULTY_RULES, MAX_TEAMS, type Format } from '@/features/game/types';
import { unlockAudio } from '@/features/sound/sfx';
import { ThemeIcon } from '@/components/theme-icons';
import { CustomEditor } from './CustomEditor';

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
  const [picked, setPicked] = useState<Record<Mode, string[]>>({ 'family-feud': [], classic: [] });
  const [allThemes, setAllThemes] = useState<Record<Mode, boolean>>({ 'family-feud': true, classic: true });
  const [withMine, setWithMine] = useState<Record<Mode, boolean>>({ 'family-feud': false, classic: false });
  const [mine, setMine] = useState<{ classic: CustomQuiz[]; 'family-feud': CustomSurvey[] }>(() => ({ classic: loadCustom('classic'), 'family-feud': loadCustom('family-feud') }));
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);

  // L'écran reste en mémoire quand on navigue (retour, « Nouvelle partie ») : on repart d'un état prêt.
  useEffect(() => () => setCreating(false), []);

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

  const unit = mode === 'family-feud' ? 'sondages' : 'questions';
  const available = (c: CatalogEntry) => (mode === 'classic' && format === 'indices' ? c.clues : DIFFICULTIES.reduce((n, d) => n + c.counts[d], 0));
  const all = allThemes[mode];
  const chosen = all ? categories : categories.filter(c => picked[mode].includes(c.id));
  const myItems = mine[mode];
  const useMine = withMine[mode] && myItems.length > 0;
  const fromCatalog = chosen.reduce((s, c) => s + available(c), 0);
  const ready = fromCatalog + (useMine ? myItems.length : 0) > 0;
  const length = mode === 'classic' ? count : rounds;

  function toggleTheme(id: string) {
    const current = allThemes[mode] ? [] : picked[mode];
    const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
    setPicked({ ...picked, [mode]: next });
    setAllThemes({ ...allThemes, [mode]: false });
  }

  function saveMine(items: CustomQuiz[] | CustomSurvey[]) {
    saveCustom(mode, items as never);
    setMine({ ...mine, [mode]: items });
    if (items.length && !withMine[mode]) setWithMine({ ...withMine, [mode]: true });
  }

  async function launch() {
    unlockAudio();
    setError(null);
    setCreating(true);
    const categoryIds = all ? [] : chosen.map(c => c.id);
    const selection: ContentSelection = mode === 'classic' ? { mode, categories: categoryIds, difficulty, count, format } : { mode, categories: categoryIds, difficulty, rounds };
    const custom = useMine
      ? { questions: mode === 'classic' ? mine.classic.map(q => customToClassic(q, difficulty)) : mine['family-feud'].map(q => customToSurvey(q, difficulty)), only: !all && chosen.length === 0 }
      : undefined;
    try {
      const { roomId } = await backend.createRoom({
        selection,
        custom,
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
      setCreating(false);
    }
  }

  const summary = [all ? 'Tous les thèmes' : chosen.length ? `${chosen.length} thème${chosen.length > 1 ? 's' : ''}` : null, useMine ? `${myItems.length} question${myItems.length > 1 ? 's' : ''} perso` : null].filter(Boolean).join(' + ');

  return (
    <Shell>
      <div className="mx-auto grid max-w-6xl gap-8 pb-28">
        <div className="grid gap-3 sm:grid-cols-2" role="tablist" aria-label="Choix du jeu">
          {MODES.map(m => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={cx('flex items-center gap-5 rounded-2xl p-5 text-left transition', mode === m.id ? 'cadre-or bg-emeraude-nuit' : 'bg-surface/70 ring-1 ring-ligne hover:ring-or/50')}
              data-testid={`mode-${m.id}`}
            >
              <span className={cx('grid h-16 w-16 shrink-0 place-items-center rounded-2xl p-3.5', mode === m.id ? 'or-brosse text-sombre' : 'bg-surface-2 text-or-clair ring-1 ring-ligne')}>
                <ThemeIcon id={m.id} />
              </span>
              <span className="min-w-0">
                <span className={cx('block font-display text-3xl font-bold', mode === m.id ? 'text-or-clair' : 'text-encre')}>{m.title}</span>
                <span className="mt-1 block text-encre-2">{m.text}</span>
              </span>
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
            <Field label={mode === 'family-feud' ? 'Manches' : 'Questions'}>
              {mode === 'family-feud' ? (
                <Segmented value={rounds} onChange={setRounds} options={[3, 5, 8, 10].map(n => ({ value: n, label: String(n) }))} testId="length" />
              ) : (
                <Segmented value={count} onChange={setCount} options={[5, 10, 15, 20].map(n => ({ value: n, label: String(n) }))} testId="length" />
              )}
            </Field>
          </div>

          {mode === 'classic' && (
            <Field label="Déroulé">
              <Segmented value={format} onChange={setFormat} options={FORMATS.map(f => ({ value: f.id, label: f.title }))} testId="format" />
            </Field>
          )}

          <div className="grid gap-5 border-t border-ligne pt-5 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-sm font-semibold text-or-clair">Barème</p>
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
                  <select value={strikes ?? ''} onChange={e => setStrikes(e.target.value === '' ? null : Number(e.target.value))} className="h-10 rounded-xl bg-surface-2 px-3 font-normal ring-1 ring-ligne ring-inset">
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
                  <input type="checkbox" checked={finalDouble} onChange={e => setFinalDouble(e.target.checked)} className="h-5 w-5 accent-[var(--color-or)]" />
                  Dernière manche doublée
                </label>
              </div>
            )}
          </div>

          {teams > 0 && (
            <details className="group border-t border-ligne pt-5">
              <summary className="cursor-pointer list-none text-sm font-semibold text-or-clair hover:underline">
                <span className="group-open:hidden">Renommer les équipes</span>
                <span className="hidden group-open:inline">Masquer les noms des équipes</span>
              </summary>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: teams }, (_, i) => (
                  <label key={i} className="flex h-11 items-center gap-2.5 rounded-xl bg-nuit/60 pl-3 ring-1 ring-ligne ring-inset focus-within:ring-2 focus-within:ring-or">
                    <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: teamColor(i) }} aria-hidden />
                    <span className="sr-only">Nom de l’équipe {i + 1}</span>
                    <input value={teamNames[i]} maxLength={24} onChange={e => setTeamNames(teamNames.map((n, j) => (j === i ? e.target.value : n)))} className="h-full w-full min-w-0 bg-transparent pr-3 font-semibold focus-visible:shadow-none" />
                  </label>
                ))}
              </div>
            </details>
          )}
        </Card>

        <section aria-labelledby="themes">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="themes" className="font-display text-3xl font-bold text-or-clair">
              Thèmes
            </h2>
            <p className="text-sm text-encre-2">Choisis un ou plusieurs thèmes, et ajoute tes propres questions si tu veux.</p>
          </div>
          {!catalog && !error ? (
            <p className="text-encre-2">Chargement des thèmes…</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <ThemeCard
                title="Tous les thèmes"
                detail={`${fr(categories.reduce((s, c) => s + available(c), 0))} ${unit} mélangés`}
                selected={all}
                onClick={() => {
                  setAllThemes({ ...allThemes, [mode]: !all });
                  setPicked({ ...picked, [mode]: [] });
                }}
                icon="all"
                testId="theme-all"
              />
              <ThemeCard
                title="Mes questions"
                detail={myItems.length ? `${myItems.length} ${mode === 'family-feud' ? 'sondage' : 'question'}${myItems.length > 1 ? 's' : ''} ${mode === 'family-feud' ? 'écrit' : 'écrite'}${myItems.length > 1 ? 's' : ''} par toi` : 'Écris tes propres questions'}
                selected={useMine}
                onClick={() => (myItems.length ? setWithMine({ ...withMine, [mode]: !withMine[mode] }) : setEditing(true))}
                action={{ label: myItems.length ? 'Modifier' : 'Créer', onClick: () => setEditing(true) }}
                icon="mine"
                testId="theme-mine"
              />
              {categories.map(c => {
                const n = available(c);
                return (
                  <ThemeCard
                    key={c.id}
                    title={c.title}
                    detail={mode === 'classic' && format === 'indices' ? `${n} questions à indices` : `${n} ${unit}, dont ${c.counts[difficulty]} en ${DIFFICULTY_RULES[difficulty].label.toLowerCase()}`}
                    selected={!all && picked[mode].includes(c.id)}
                    disabled={n === 0}
                    onClick={() => toggleTheme(c.id)}
                    icon={c.id}
                    testId={`theme-${c.id}`}
                  />
                );
              })}
            </div>
          )}
          <p className="mt-4 text-sm text-encre-3">S’il manque des questions du niveau choisi, la partie se complète avec le niveau voisin. Tes questions perso sont toutes jouées en premier choix, puis complétées par les thèmes choisis.</p>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-or/25 bg-nuit/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="min-w-0">
            <p className="font-display text-xl font-bold text-or-clair" data-testid="launch-summary">
              {MODES.find(m => m.id === mode)!.title} : {summary || 'aucun thème choisi'}
            </p>
            <p className="text-sm text-encre-2">
              {length} {mode === 'family-feud' ? 'manches' : 'questions'}, niveau {DIFFICULTY_RULES[difficulty].label.toLowerCase()}, {teams ? `${teams} équipes` : 'chacun pour soi'}
            </p>
          </div>
          {error && (
            <p className="rounded-xl bg-rouge-voile px-4 py-2 font-semibold text-rouge" role="alert">
              {error}
            </p>
          )}
          <Button size="xl" onClick={launch} disabled={creating || !ready} data-testid="launch">
            {creating ? 'Création…' : 'Lancer la partie'}
          </Button>
        </div>
      </div>

      {editing && <CustomEditor mode={mode} items={myItems} onChange={saveMine} onClose={() => setEditing(false)} />}
    </Shell>
  );
}

function ThemeCard({ title, detail, selected, disabled, onClick, action, icon, testId }: { title: string; detail: string; selected: boolean; disabled?: boolean; onClick: () => void; action?: { label: string; onClick: () => void }; icon: string; testId: string }) {
  return (
    <div className={cx('relative flex min-h-28 flex-col rounded-2xl transition', selected ? 'bg-or-voile ring-2 ring-or' : 'bg-surface/80 ring-1 ring-ligne hover:ring-or/50', disabled && 'opacity-40')}>
      <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected} className="flex flex-1 flex-col justify-between rounded-2xl p-5 pr-12 text-left disabled:cursor-not-allowed" data-testid={testId}>
        <span className="flex items-center gap-3">
          <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-xl p-2.5 transition', selected ? 'or-brosse text-sombre' : 'bg-surface-2 text-or-clair ring-1 ring-ligne')}>
            <ThemeIcon id={icon} />
          </span>
          <span className="font-display text-xl font-bold leading-snug">{title}</span>
        </span>
        <span className={cx('mt-3 text-sm text-encre-2', action && 'pr-16')}>{detail}</span>
      </button>
      <span className={cx('pointer-events-none absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full', selected ? 'or-brosse text-sombre' : 'ring-1 ring-ligne')} aria-hidden>
        {selected && (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12 5 5 9-10" />
          </svg>
        )}
      </span>
      {action && (
        <button type="button" onClick={action.onClick} className="absolute bottom-4 right-4 rounded-lg bg-white/10 px-2.5 py-1 text-sm font-semibold text-or-clair hover:bg-white/15" data-testid={`${testId}-edit`}>
          {action.label}
        </button>
      )}
    </div>
  );
}

function Segmented<T extends string | number>({ value, onChange, options, testId }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }>; testId?: string }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-nuit/60 p-1 ring-1 ring-ligne ring-inset" role="radiogroup" data-testid={testId}>
      {options.map(o => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('h-9 min-w-10 flex-auto whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition', value === o.value ? 'or-brosse text-sombre shadow-[0_6px_14px_-8px_var(--color-or)]' : 'text-encre-2 hover:bg-white/5 hover:text-encre')}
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
        <div className="flex items-center gap-2">
          <Link href="/" className="rounded-xl px-3 py-2 text-sm font-semibold text-encre-2 hover:bg-white/5 hover:text-encre">
            Accueil
          </Link>
          <SoundToggle />
        </div>
      </header>
      <main className="px-5 pb-10">{children}</main>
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
          <h1 className="font-display text-3xl font-bold text-or-clair">Espace animateur</h1>
          <p className="text-encre-2">Saisis le code animateur de la CIMG. Il reste mémorisé sur cet appareil pendant 30 jours.</p>
          <input type="password" required autoFocus autoComplete="current-password" value={code} onChange={e => setCode(e.target.value)} aria-label="Code animateur" className="h-12 rounded-xl bg-nuit/60 px-4 text-lg ring-1 ring-ligne ring-inset" />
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
        <h1 className="font-display text-3xl font-bold text-or-clair">La base de données n’est pas encore reliée</h1>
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
