'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ANSWER_COLORS, Button, cx, Shape } from '@/components/ui';
import { autoPoints, CUSTOM_LIMITS, validateQuiz, validateSurvey, type CustomMode, type CustomQuiz, type CustomSurvey } from '@/features/content/custom';

type Item = CustomQuiz | CustomSurvey;
type Items = CustomQuiz[] | CustomSurvey[];

const newId = () => globalThis.crypto.randomUUID().slice(0, 8);
const field = 'min-w-0 rounded-xl bg-nuit/60 px-3.5 ring-1 ring-ligne ring-inset placeholder:text-encre-3';

/**
 * « Mes questions » : à gauche la liste, à droite la question en cours.
 * Les questions restent sur cet ordinateur ; l'export permet de les reprendre ailleurs.
 */
export function CustomEditor({ mode, items, onChange, onClose }: { mode: CustomMode; items: Items; onChange: (items: Items) => void; onClose: () => void }) {
  const list = items as Item[];
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = list.find(q => q.id === selected) ?? null;
  const label = mode === 'classic' ? 'question' : 'sondage';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function save(item: Item) {
    const exists = list.some(q => q.id === item.id);
    onChange((exists ? list.map(q => (q.id === item.id ? item : q)) : [...list, item]) as Items);
    setSelected(null);
    setRound(r => r + 1);
    setNotice(exists ? 'Modifications enregistrées.' : 'Question ajoutée. Tu peux écrire la suivante.');
  }

  function remove(id: string) {
    onChange(list.filter(q => q.id !== id) as Items);
    if (selected === id) setSelected(null);
  }

  function exportFile() {
    const blob = new Blob([JSON.stringify({ app: 'quiz-cimg', mode, questions: list }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = mode === 'classic' ? 'mes-questions-quiz.json' : 'mes-sondages-famille-en-or.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importFile(file: File) {
    try {
      const data = JSON.parse(await file.text());
      if (data?.mode && data.mode !== mode) return setNotice(mode === 'classic' ? 'Ce fichier contient des sondages : ouvre « Une famille en or » pour l’importer.' : 'Ce fichier contient des questions de quiz : ouvre « Quiz » pour l’importer.');
      const raw: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.questions) ? data.questions : [];
      const valid = raw.filter(q => (mode === 'classic' ? !validateQuiz(q as CustomQuiz) : !validateSurvey(q as CustomSurvey))).map(q => ({ ...(q as Item), id: newId() }));
      const known = new Set(list.map(q => q.prompt.trim().toLowerCase()));
      const fresh = valid.filter(q => !known.has(q.prompt.trim().toLowerCase()));
      onChange([...list, ...fresh].slice(0, CUSTOM_LIMITS.maxItems) as Items);
      setNotice(fresh.length ? `${fresh.length} ${label}${fresh.length > 1 ? 's' : ''} importé${mode === 'classic' ? 'e' : ''}${fresh.length > 1 ? 's' : ''}.` : 'Rien de nouveau dans ce fichier.');
    } catch {
      setNotice('Ce fichier n’est pas un export de « Mes questions ».');
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="custom-title" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-surface ring-1 ring-ligne" onClick={e => e.stopPropagation()}>
        <header className="flex items-center justify-between gap-4 border-b border-ligne px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="custom-title" className="font-display text-3xl font-bold text-or-clair">
              Mes questions
            </h2>
            <p className="text-sm text-encre-2">{mode === 'classic' ? 'Questions à choix pour le quiz.' : 'Sondages pour Une famille en or.'} Enregistrées sur cet ordinateur.</p>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Terminé
          </Button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[18rem_1fr] md:overflow-hidden">
          <aside className="flex min-h-0 flex-col border-b border-ligne md:border-b-0 md:border-r">
            <div className="p-4">
              <Button className="w-full" onClick={() => {
                  setSelected(null);
                  setRound(r => r + 1);
                  setNotice(null);
                }}
                data-testid="custom-new"
              >
                {mode === 'classic' ? 'Nouvelle question' : 'Nouveau sondage'}
              </Button>
            </div>
            <ol className="grid min-h-0 flex-1 content-start gap-1 overflow-y-auto px-3 pb-3" data-testid="custom-list">
              {list.length === 0 && <li className="px-2 py-6 text-center text-sm text-encre-3">Ta liste est vide pour l’instant.</li>}
              {list.map((q, i) => (
                <li key={q.id} className={cx('group flex items-center gap-1 rounded-xl', selected === q.id ? 'bg-or-voile ring-1 ring-or/50' : 'hover:bg-white/5')}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(q.id);
                      setNotice(null);
                    }}
                    className="flex min-w-0 flex-1 items-start gap-2 px-3 py-2.5 text-left">
                    <span className="font-display text-sm text-or">{i + 1}</span>
                    <span className="line-clamp-2 text-sm font-semibold">{q.prompt}</span>
                  </button>
                  <button type="button" onClick={() => remove(q.id)} aria-label={`Supprimer « ${q.prompt} »`} title="Supprimer" className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-encre-3 hover:bg-rouge-voile hover:text-rouge">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                    </svg>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex gap-2 border-t border-ligne p-3">
              <Button variant="quiet" size="sm" className="flex-1" onClick={exportFile} disabled={!list.length}>
                Exporter
              </Button>
              <Button variant="quiet" size="sm" className="flex-1" onClick={() => fileRef.current?.click()}>
                Importer
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) void importFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          </aside>

          <section className="min-h-0 overflow-y-auto p-5 sm:p-6">
            {notice && (
              <p className="mb-4 rounded-xl bg-vert-voile px-4 py-2.5 text-sm font-semibold text-vert-clair" role="status">
                {notice}
              </p>
            )}
            {mode === 'classic' ? (
              <QuizForm key={`${selected ?? 'new'}-${round}`} initial={current as CustomQuiz | null} onSave={save} onEdit={() => setNotice(null)} />
            ) : (
              <SurveyForm key={`${selected ?? 'new'}-${round}`} initial={current as CustomSurvey | null} onSave={save} onEdit={() => setNotice(null)} />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function PromptField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="grid gap-2">
      <span className="font-semibold">La question</span>
      <textarea autoFocus rows={2} value={value} onChange={e => onChange(e.target.value.replace(/\n/g, ' '))} maxLength={CUSTOM_LIMITS.prompt} placeholder={placeholder} className={cx(field, 'w-full resize-none py-3 text-lg leading-snug')} data-testid="custom-prompt" />
      <span className="justify-self-end text-xs text-encre-3">
        {value.length} / {CUSTOM_LIMITS.prompt}
      </span>
    </label>
  );
}

function QuizForm({ initial, onSave, onEdit }: { initial: CustomQuiz | null; onSave: (q: CustomQuiz) => void; onEdit: () => void }) {
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  const [choices, setChoices] = useState(() => [...(initial?.choices ?? []), '', '', '', ''].slice(0, 4));
  const [correct, setCorrect] = useState(initial?.correct ?? 0);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const filled = choices.map((c, i) => ({ c: c.trim(), i })).filter(x => x.c);
    const q: CustomQuiz = { id: initial?.id ?? newId(), prompt: prompt.trim(), choices: filled.map(x => x.c), correct: filled.findIndex(x => x.i === correct) };
    const err = validateQuiz(q);
    if (err) return setError(err);
    onSave(q);
  }

  return (
    <form onSubmit={submit} onChange={onEdit} className="grid gap-5" data-testid="custom-form">
      <PromptField value={prompt} onChange={setPrompt} placeholder="Ex. : En quelle année l’association a-t-elle été fondée ?" />
      <fieldset className="grid gap-2.5">
        <legend className="mb-2 font-semibold">
          Les réponses <span className="font-normal text-encre-2">: touche le rond de la bonne réponse</span>
        </legend>
        {choices.map((c, i) => {
          const good = correct === i;
          return (
            <div key={i} className={cx('flex items-center gap-3 rounded-2xl p-1.5 pr-2 ring-1 transition', good ? 'bg-vert-voile ring-vert' : 'ring-ligne')}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: ANSWER_COLORS[i] }}>
                <Shape index={i} className="h-5 w-5" />
              </span>
              <input value={c} onChange={e => setChoices(choices.map((x, j) => (j === i ? e.target.value : x)))} maxLength={CUSTOM_LIMITS.answer} placeholder={i < 2 ? `Réponse ${i + 1}` : `Réponse ${i + 1} (facultative)`} className="h-11 min-w-0 flex-1 bg-transparent text-lg placeholder:text-encre-3 focus-visible:shadow-none" aria-label={`Réponse ${i + 1}`} />
              <button
                type="button"
                onClick={() => setCorrect(i)}
                aria-pressed={good}
                aria-label={`Réponse ${i + 1} : bonne réponse`}
                className={cx('flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold transition', good ? 'bg-vert text-white' : 'text-encre-3 ring-1 ring-ligne hover:text-encre')}
                data-testid={`custom-correct-${i}`}
              >
                <span className={cx('grid h-5 w-5 place-items-center rounded-full', good ? 'bg-white text-vert' : 'ring-2 ring-current')}>
                  {good && (
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                  )}
                </span>
                <span className="hidden sm:inline">{good ? 'Bonne réponse' : 'Choisir'}</span>
              </button>
            </div>
          );
        })}
      </fieldset>
      <Footer error={error} editing={!!initial} />
    </form>
  );
}

function SurveyForm({ initial, onSave, onEdit }: { initial: CustomSurvey | null; onSave: (q: CustomSurvey) => void; onEdit: () => void }) {
  const start = initial?.answers.map(a => ({ text: a.text, points: String(a.points) })) ?? [];
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  const [rows, setRows] = useState(() => [...start, ...Array.from({ length: Math.max(0, 5 - start.length) }, () => ({ text: '', points: '' }))]);
  const [auto, setAuto] = useState(() => !initial || initial.answers.every((a, i, all) => a.points === autoPoints(all.length)[i]));
  const [error, setError] = useState<string | null>(null);
  const filled = rows.filter(r => r.text.trim());
  const computed = autoPoints(filled.length);
  const pointsOf = (i: number) => {
    if (!rows[i].text.trim()) return '';
    return auto ? String(computed[rows.slice(0, i).filter(r => r.text.trim()).length]) : rows[i].points;
  };
  const total = rows.reduce((s, _, i) => s + (Number(pointsOf(i)) || 0), 0);

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const answers = rows.map((r, i) => ({ text: r.text.trim(), points: Number(pointsOf(i)) })).filter(a => a.text);
    const q: CustomSurvey = { id: initial?.id ?? newId(), prompt: prompt.trim(), answers };
    const err = validateSurvey(q);
    if (err) return setError(err);
    onSave(q);
  }

  return (
    <form onSubmit={submit} onChange={onEdit} className="grid gap-5" data-testid="custom-form">
      <PromptField value={prompt} onChange={setPrompt} placeholder="Ex. : Citez une boisson servie après la prière du vendredi" />
      <fieldset className="grid gap-2">
        <legend className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 font-semibold">
          <span>
            Les réponses <span className="font-normal text-encre-2">: de la plus citée à la moins citée</span>
          </span>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-normal text-encre-2">
            <input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="h-5 w-5 accent-[var(--color-or)]" />
            Points automatiques
          </label>
        </legend>
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full or-brosse font-display text-lg font-bold text-sombre">{i + 1}</span>
            <input value={r.text} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} maxLength={CUSTOM_LIMITS.answer} placeholder={i < 2 ? `Réponse ${i + 1}` : `Réponse ${i + 1} (facultative)`} aria-label={`Réponse ${i + 1}`} className={cx(field, 'h-11 flex-1 text-lg')} />
            <input
              value={pointsOf(i)}
              readOnly={auto}
              onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, points: e.target.value.replace(/\D/g, '').slice(0, 3) } : x)))}
              inputMode="numeric"
              placeholder="pts"
              aria-label={`Points de la réponse ${i + 1}`}
              className={cx(field, 'h-11 w-16 shrink-0 px-1 text-center font-display text-lg tabular-nums', auto && 'text-or-clair')}
            />
            <span className="hidden flex-col sm:flex">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter" className="h-5 w-7 rounded text-encre-3 hover:text-encre disabled:opacity-20">
                ▲
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Descendre" className="h-5 w-7 rounded text-encre-3 hover:text-encre disabled:opacity-20">
                ▼
              </button>
            </span>
          </div>
        ))}
        <div className="mt-1 flex items-center justify-between text-sm">
          {rows.length < CUSTOM_LIMITS.maxSurveyAnswers ? (
            <button type="button" onClick={() => setRows([...rows, { text: '', points: '' }])} className="font-semibold text-or-clair hover:underline">
              Ajouter une réponse
            </button>
          ) : (
            <span />
          )}
          <span className="text-encre-2">
            Total : <b className="text-encre">{total}</b> points{auto ? ' (réparti automatiquement)' : ''}
          </span>
        </div>
      </fieldset>
      <Footer error={error} editing={!!initial} />
    </form>
  );
}

function Footer({ error, editing }: { error: string | null; editing: boolean }) {
  return (
    <div className="grid gap-3">
      {error && (
        <p className="rounded-xl bg-rouge-voile px-4 py-2.5 text-sm font-semibold text-rouge" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="justify-self-start" data-testid="custom-save">
        {editing ? 'Enregistrer les modifications' : 'Ajouter à ma liste'}
      </Button>
    </div>
  );
}
