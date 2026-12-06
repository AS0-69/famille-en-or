'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, DemoBanner, Logo } from '@/components/ui';
import { ONLINE } from '@/features/backend/config';

export function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const valid = /^\d{6}$/.test(pin);
  // La page reste en mémoire pendant la navigation : on la retrouve vide en revenant.
  useEffect(() => () => setPin(''), []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) router.push(`/jouer/${pin}`);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {!ONLINE && <DemoBanner />}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-5">
        <Logo />
        <Link href="/animer" className="rounded-xl px-3 py-2 text-sm font-semibold text-or-clair ring-1 ring-or/30 hover:bg-or-voile">
          Animer une partie
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-16">
        <div className="arche cadre-or bg-emeraude-nuit px-6 pb-8 pt-16 text-center sm:px-10">
          <p className="font-arabic text-3xl text-or" lang="ar" dir="rtl">
            بِسْمِ اللَّهِ
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold text-or-clair sm:text-5xl">Rejoindre une partie</h1>
          <p className="mt-2 text-encre-2">Saisis le code à 6 chiffres affiché sur l’écran de la salle.</p>

          <form onSubmit={submit} className="mt-7 grid gap-4" aria-label="Rejoindre une partie">
            <label htmlFor="pin" className="sr-only">
              Code de la partie, 6 chiffres
            </label>
            <input
              id="pin"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              autoFocus
              placeholder="000000"
              maxLength={6}
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="h-20 w-full rounded-2xl bg-nuit/70 pl-[0.45em] text-center font-display text-5xl font-bold tabular-nums tracking-[0.45em] text-or-clair ring-1 ring-or/40 ring-inset transition placeholder:text-white/15"
            />
            <Button type="submit" size="xl" disabled={!valid}>
              Rejoindre
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-encre-2">Pas de compte : un prénom ou un pseudo suffit. Tu peux aussi scanner le QR code de l’écran.</p>
      </main>

      <footer className="px-5 pb-6 text-center text-xs text-encre-3">CIMG Mosquée Bleue de Villefranche-sur-Saône</footer>
    </div>
  );
}
