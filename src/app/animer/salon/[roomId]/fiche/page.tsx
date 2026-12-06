import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { HostSheet } from '@/features/host/HostSheet';

export const metadata: Metadata = { title: 'Fiche animateur', robots: { index: false } };

export default function Page({ params }: PageProps<'/animer/salon/[roomId]/fiche'>) {
  return <Suspense fallback={<Spinner label="Chargement…" />}>{params.then(({ roomId }) => <HostSheet roomId={roomId} />)}</Suspense>;
}
