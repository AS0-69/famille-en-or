'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Card, DemoBanner, Logo } from '@/components/ui';
import { USE_SUPABASE } from '@/features/backend/config';

export function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const valid = /^\d{6}$/.test(pin);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) router.push(`/jouer/${pin}`);
  }

  return (
    <div className="bg-pattern flex min-h-dvh flex-col">
      {!USE_SUPABASE && <DemoBanner />}
      <header className="flex items-center justify-between p-5 sm:p-8">
        <Logo />
        <Link href="/animer" className="text-sm font-medium text-gold-300 hover:text-gold">
          Espace animateur →
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-10 px-5 pb-12 sm:px-8 lg:flex-row lg:items-center">
        <section className="animate-rise flex-1">
          <p className="mb-3 font-arabic text-2xl text-gold">
            <span lang="ar" dir="rtl">بِسْمِ اللَّهِ</span>
          </p>
          <h1 className="text-4xl font-bold leading-tight sm:text-6xl">
            Jouer ensemble,
            <br />
            <span className="text-brand">apprendre ensemble.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-ivory/75">
            Une famille en or, quiz chronométrés et buzzers : l’écran de la salle affiche la partie, chacun joue depuis son téléphone.
          </p>
        </section>

        <Card className="animate-rise w-full max-w-md p-7 [animation-delay:120ms] lg:p-8">
          <form onSubmit={submit} aria-label="Rejoindre une partie">
            <label htmlFor="pin" className="mb-3 block text-lg font-semibold">
              Rejoindre une partie
            </label>
            <input
              id="pin"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="Code à 6 chiffres"
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-2xl bg-white px-5 py-4 text-center text-3xl font-bold tracking-[0.3em] text-night placeholder:text-base placeholder:font-medium placeholder:tracking-normal placeholder:text-night/40 focus:outline-3 focus:outline-gold"
            />
            <Button type="submit" size="lg" className="mt-4 w-full" disabled={!valid}>
              Entrer
            </Button>
          </form>
          <div className="my-6 h-px bg-white/10" />
          <div className="flex flex-col gap-3">
            <Link href="/animer">
              <Button variant="gold" size="lg" className="w-full">
                Animer une partie
              </Button>
            </Link>
            <a href="/legacy/index.html" className="text-center text-sm text-ivory/60 underline-offset-4 hover:text-ivory hover:underline">
              Ancienne version, sur un seul écran
            </a>
          </div>
        </Card>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-4 p-6 text-sm text-ivory/50">
        <span>CIMG Mosquée Bleue · Villefranche-sur-Saône</span>
      </footer>
    </div>
  );
}
