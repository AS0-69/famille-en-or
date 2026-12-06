import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { PlayerApp } from '@/features/player/PlayerApp';

export const metadata: Metadata = { title: 'Jouer' };

export default function Page({ params }: PageProps<'/jouer/[pin]'>) {
  return <Suspense fallback={<Spinner label="Chargement…" />}>{params.then(({ pin }) => <PlayerApp pin={pin.replace(/\D/g, '').slice(0, 6)} />)}</Suspense>;
}
