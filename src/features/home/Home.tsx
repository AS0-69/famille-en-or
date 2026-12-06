'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Button, cx, DemoBanner, edge, Logo } from '@/components/ui';
import { ONLINE } from '@/features/backend/config';

export function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const valid = /^\d{6}$/.test(pin);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) router.push(`/jouer/${pin}`);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {!ONLINE && <DemoBanner />}
      <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-10">
        <Logo />
        <Link href="/animer" className="rounded-xl px-3 py-2 font-display font-bold text-lanterne-2 hover:bg-white/5">
          Animer une partie
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 pb-16 text-center">
        <p className="font-arabic text-3xl text-lanterne" lang="ar" dir="rtl">
          بِسْمِ اللَّهِ
        </p>
        <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.05] sm:text-6xl">Entre le code affiché sur l’écran</h1>

        <form onSubmit={submit} className="mt-10 w-full max-w-xl" aria-label="Rejoindre une partie">
          <label htmlFor="pin" className="sr-only">
            Code de la partie, 6 chiffres
          </label>
          <div className="relative" onClick={() => inputRef.current?.focus()}>
            <div className="grid grid-cols-6 gap-2 sm:gap-3" aria-hidden>
              {Array.from({ length: 6 }, (_, i) => {
                const active = focused && i === Math.min(pin.length, 5);
                return (
                  <div
                    key={i}
                    className={cx('piece grid aspect-[4/5] place-items-center rounded-2xl font-display text-4xl font-extrabold text-encre sm:text-6xl', i === 3 && 'ml-2 sm:ml-4', active && 'ring-4 ring-lanterne-2')}
                    style={{ background: pin[i] ? 'var(--color-ivoire)' : 'color-mix(in srgb, var(--color-ivoire) 85%, transparent)', ...edge('var(--color-ivoire)') }}
                  >
                    {pin[i] ?? ''}
                  </div>
                );
              })}
            </div>
            <input
              ref={inputRef}
              id="pin"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={pin}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="absolute inset-0 h-full w-full cursor-text opacity-0"
            />
          </div>
          <Button type="submit" size="xl" className="mt-8 w-full" disabled={!valid}>
            Rejoindre la partie
          </Button>
        </form>

        <p className="mt-8 max-w-md text-lg text-ivoire/70">Pas de compte à créer : un pseudo suffit. Tu peux aussi scanner le QR code de l’écran.</p>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 pb-6 text-sm text-ivoire/55">
        <span>CIMG Mosquée Bleue de Villefranche-sur-Saône</span>
        <a href="/legacy/index.html" className="underline-offset-4 hover:text-ivoire hover:underline">
          Ancienne version sur un seul écran
        </a>
      </footer>
    </div>
  );
}
