'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, cx } from '@/components/ui';
import { CUSTOM_LIMITS, validateQuiz, validateSurvey, type CustomMode, type CustomQuiz, type CustomSurvey } from '@/features/content/custom';

type Items = CustomQuiz[] | CustomSurvey[];

const newId = () => globalThis.crypto.randomUUID().slice(0, 8);
const field = 'h-11 w-full min-w-0 rounded-xl bg-nuit/60 px-3 ring-1 ring-ligne ring-inset placeholder:text-encre-3';

/** Fenêtre « Mes questions » : l'animateur écrit ses propres questions, gardées sur cet appareil. */
export function CustomEditor({ mode, items, onChange, onClose }: { mode: CustomMode; items: Items; onChange: (items: Items) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="custom-title" onClick={onClose}>
      <div className="w-full max-w-3xl" onClick={e => e.stopPropagation()}>
        <Card className="grid gap-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="custom-title" className="font-display text-3xl font-bold text-or-clair">
                Mes questions
              </h2>
              <p className="mt-1 text-encre-2">{mode === 'classic' ? 'Questions à choix pour le quiz.' : 'Sondages pour Une famille en or.'} Elles restent enregistrées sur cet ordinateur.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={onClose}>
              Fermer
            </Button>
          </div>

          {mode === 'classic' ? <QuizForm onAdd={q => onChange([...(items as CustomQuiz[]), q])} /> : <SurveyForm onAdd={q => onChange([...(items as CustomSurvey[]), q])} />}

          <div>
            <p className="mb-2 font-semibold">
              {items.length} question{items.length > 1 ? 's' : ''} enregistrée{items.length > 1 ? 's' : ''}
            </p>
            {items.length === 0 ? (
              <p className="rounded-xl bg-white/5 p-4 text-encre-2">Aucune question pour l’instant. Écris la première ci-dessus.</p>
            ) : (
              <ol className="grid max-h-72 gap-2 overflow-y-auto pr-1">
                {items.map(q => (
                  <li key={q.id} className="flex items-start gap-3 rounded-xl bg-white/5 p-3 ring-1 ring-ligne">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{q.prompt}</p>
                      <p className="mt-0.5 truncate text-sm text-encre-2">
                        {'choices' in q ? q.choices.map((c, i) => (i === q.correct ? `${c} (bonne réponse)` : c)).join(', ') : q.answers.map(a => `${a.text} ${a.points}`).join(', ')}
                      </p>
                    </div>
                    <button type="button" onClick={() => onChange((items as Array<CustomQuiz | CustomSurvey>).filter(x => x.id !== q.id) as Items)} className="rounded-lg px-2 py-1 text-sm font-semibold text-rouge hover:bg-rouge-voile">
                      Supprimer
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function QuizForm({ onAdd }: { onAdd: (q: CustomQuiz) => void }) {
  const [prompt, setPrompt] = useState('');
  const [choices, setChoices] = useState(['', '', '', '']);
  const [correct, setCorrect] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const filled = choices.map((c, i) => ({ c: c.trim(), i })).filter(x => x.c);
    const q: CustomQuiz = { id: newId(), prompt: prompt.trim(), choices: filled.map(x => x.c), correct: filled.findIndex(x => x.i === correct) };
    const err = validateQuiz(q);
    if (err) return setError(err);
    onAdd(q);
    setPrompt('');
    setChoices(['', '', '', '']);
    setCorrect(0);
    setError(null);
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-ligne" data-testid="custom-form">
      <label className="grid gap-1.5 text-sm font-semibold">
        Question
        <input value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={CUSTOM_LIMITS.prompt} placeholder="Ex. : En quelle année l’association a-t-elle été fondée ?" className={cx(field, 'font-normal')} />
      </label>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-1.5 text-sm font-semibold">Réponses (coche la bonne)</legend>
        {choices.map((c, i) => (
          <label key={i} className={cx('flex items-center gap-2 rounded-xl pl-2 ring-1 ring-inset', correct === i ? 'bg-vert-voile ring-vert' : 'ring-transparent')}>
            <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} className="h-5 w-5 accent-[var(--color-vert)]" aria-label={`Réponse ${i + 1} correcte`} />
            <input value={c} onChange={e => setChoices(choices.map((x, j) => (j === i ? e.target.value : x)))} maxLength={CUSTOM_LIMITS.answer} placeholder={i < 2 ? `Réponse ${i + 1}` : `Réponse ${i + 1} (facultative)`} className={field} />
          </label>
        ))}
      </fieldset>
      {error && (
        <p className="text-sm font-semibold text-rouge" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" className="justify-self-start">
        Ajouter la question
      </Button>
    </form>
  );
}

function SurveyForm({ onAdd }: { onAdd: (q: CustomSurvey) => void }) {
  const empty = () => Array.from({ length: 6 }, () => ({ text: '', points: '' }));
  const [prompt, setPrompt] = useState('');
  const [rows, setRows] = useState(empty);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const answers = rows.filter(r => r.text.trim()).map(r => ({ text: r.text.trim(), points: Number(r.points) }));
    const q: CustomSurvey = { id: newId(), prompt: prompt.trim(), answers };
    const err = validateSurvey(q);
    if (err) return setError(err);
    onAdd(q);
    setPrompt('');
    setRows(empty());
    setError(null);
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-ligne" data-testid="custom-form">
      <label className="grid gap-1.5 text-sm font-semibold">
        Question du sondage
        <input value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={CUSTOM_LIMITS.prompt} placeholder="Ex. : Citez une boisson servie après la prière du vendredi" className={cx(field, 'font-normal')} />
      </label>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-1.5 text-sm font-semibold">Réponses et points (de 2 à 8 réponses)</legend>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_5.5rem] gap-2">
            <input value={r.text} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} maxLength={CUSTOM_LIMITS.answer} placeholder={`Réponse ${i + 1}`} aria-label={`Réponse ${i + 1}`} className={field} />
            <input value={r.points} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, points: e.target.value.replace(/\D/g, '').slice(0, 3) } : x)))} inputMode="numeric" placeholder="Points" aria-label={`Points de la réponse ${i + 1}`} className={cx(field, 'text-center tabular-nums')} />
          </div>
        ))}
      </fieldset>
      {rows.length < CUSTOM_LIMITS.maxSurveyAnswers && (
        <button type="button" onClick={() => setRows([...rows, { text: '', points: '' }])} className="justify-self-start text-sm font-semibold text-or-clair hover:underline">
          Ajouter une ligne
        </button>
      )}
      {error && (
        <p className="text-sm font-semibold text-rouge" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" className="justify-self-start">
        Ajouter la question
      </Button>
    </form>
  );
}
