'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, DemoBanner, Logo } from '@/components/ui';
import { ONLINE } from '@/features/backend/config';

export function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const valid = /^\d{6}$/.test(pin);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) router.push(`/jouer/${pin}`);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {!ONLINE && <DemoBanner />}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-5">
        <Logo />
        <Link href="/animer" className="rounded-xl px-3 py-2 text-sm font-semibold text-vert hover:bg-vert-pale">
          Animer une partie
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-20">
        <p className="text-center font-arabic text-2xl text-vert" lang="ar" dir="rtl">
          بِسْمِ اللَّهِ
        </p>
        <h1 className="mt-3 text-center text-3xl font-bold tracking-tight sm:text-4xl">Rejoindre une partie</h1>
        <p className="mt-2 text-center text-encre-2">Saisis le code à 6 chiffres affiché sur l’écran de la salle.</p>

        <form onSubmit={submit} className="mt-8 grid gap-4" aria-label="Rejoindre une partie">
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
            className="h-20 w-full rounded-2xl bg-surface pl-[0.5em] text-center text-5xl font-bold tabular-nums tracking-[0.5em] ring-1 ring-ligne ring-inset outline-none transition placeholder:text-ligne focus:ring-2 focus:ring-vert"
          />
          <Button type="submit" size="xl" disabled={!valid}>
            Rejoindre
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-encre-2">Pas de compte : un prénom ou un pseudo suffit. Tu peux aussi scanner le QR code de l’écran.</p>
      </main>

      <footer className="px-5 pb-6 text-center text-xs text-encre-3">CIMG Mosquée Bleue de Villefranche-sur-Saône</footer>
    </div>
  );
}
