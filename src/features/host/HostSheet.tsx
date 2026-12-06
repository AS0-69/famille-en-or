'use client';
import { useEffect, useState } from 'react';
import { Plaque, Spinner } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { GameState } from '@/features/game/types';

/** Fiche des réponses : à ouvrir sur un téléphone ou un écran que le public ne voit pas. */
export function HostSheet({ roomId }: { roomId: string }) {
  const [state, setState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const secret = new URLSearchParams(window.location.hash.slice(1)).get('k') ?? undefined;
    getBackend().readSnapshot(roomId, secret).then(setState).catch((e: Error) => setError(e.message));
  }, [roomId]);
  if (error) return <p className="p-8 text-center text-lg">{error}</p>;
  if (!state) return <Spinner label="Chargement de la fiche…" />;
  return (
    <main className="mx-auto max-w-2xl p-5">
      <h1 className="font-display text-3xl font-extrabold">Fiche des réponses</h1>
      <p className="mb-6 mt-1 text-ivoire/70">
        {state.title}, code {state.pin}. À ne pas projeter.{state.mode === 'family-feud' ? ' Sur l’écran de la salle, les touches 1 à 9 valident une réponse donnée à l’oral.' : ''}
      </p>
      <ol className="grid gap-4">
        {state.mode === 'family-feud'
          ? state.questions.map((q, i) => (
              <li key={q.id}>
                <Plaque className="p-4">
                  <p className="font-display text-lg font-extrabold">
                    Manche {i + 1} : {q.prompt}
                  </p>
                  <ol className="mt-2 grid gap-1">
                    {q.answers.map((a, j) => (
                      <li key={j} className="flex justify-between gap-3 border-b border-white/5 py-1">
                        <span>
                          <b className="text-lanterne">{j + 1}.</b> {a.text}
                          {a.variants?.length ? <span className="text-sm text-ivoire/50"> ({a.variants.join(', ')})</span> : null}
                        </span>
                        <span className="tabular-nums text-lanterne-2">{a.points}</span>
                      </li>
                    ))}
                  </ol>
                </Plaque>
              </li>
            ))
          : state.questions.map((q, i) => (
              <li key={q.id}>
                <Plaque className="p-4">
                  <p className="font-display text-lg font-extrabold">
                    Question {i + 1} : {q.prompt}
                  </p>
                  {q.clues && <p className="mt-1 text-sm text-ivoire/60">Indices : {q.clues.join(' / ')}</p>}
                  <p className="mt-1 font-bold text-vert-2">Réponse : {q.choices[q.correct]}</p>
                  {q.source && <p className="text-sm text-ivoire/60">{q.source.label}</p>}
                </Plaque>
              </li>
            ))}
      </ol>
    </main>
  );
}
