'use client';
import { useEffect, useState } from 'react';
import { Card, Spinner } from '@/components/ui';
import { getBackend } from '@/features/backend';
import type { GameState } from '@/features/game/types';

/** Fiche animateur : toutes les réponses, dans l'ordre des manches (à ouvrir sur un écran que le public ne voit pas). */
export function HostSheet({ roomId }: { roomId: string }) {
  const [state, setState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getBackend().readSnapshot(roomId).then(setState).catch((e: Error) => setError(e.message));
  }, [roomId]);
  if (error) return <p className="p-8 text-center">{error}</p>;
  if (!state) return <Spinner label="Chargement de la fiche…" />;
  return (
    <main className="mx-auto max-w-2xl p-5">
      <h1 className="text-2xl font-bold">Fiche animateur · {state.title}</h1>
      <p className="mb-6 text-ivory/60">Code {state.pin}. Ne pas projeter. Touches 1 à 9 sur l’écran principal pour valider une réponse orale.</p>
      <ol className="grid gap-4">
        {state.mode === 'family-feud'
          ? state.questions.map((q, i) => (
              <li key={q.id}>
                <Card className="p-4">
                  <p className="font-semibold">Manche {i + 1} · {q.prompt}</p>
                  <ol className="mt-2 grid gap-1">
                    {q.answers.map((a, j) => (
                      <li key={j} className="flex justify-between gap-3 border-b border-white/5 py-1">
                        <span><b className="text-gold">{j + 1}.</b> {a.text}{a.variants?.length ? <span className="text-sm text-ivory/50"> ({a.variants.join(', ')})</span> : null}</span>
                        <span className="tabular-nums text-gold-300">{a.points}</span>
                      </li>
                    ))}
                  </ol>
                </Card>
              </li>
            ))
          : state.questions.map((q, i) => (
              <li key={q.id}>
                <Card className="p-4">
                  <p className="font-semibold">Question {i + 1} · {q.prompt}</p>
                  <p className="mt-1 text-brand">✓ {q.choices[q.correct]}</p>
                  {q.source && <p className="text-sm text-ivory/60">{q.source.label}</p>}
                </Card>
              </li>
            ))}
      </ol>
    </main>
  );
}
