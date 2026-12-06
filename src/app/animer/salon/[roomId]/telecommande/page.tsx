import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { HostRemote } from '@/features/host/HostRemote';

export const metadata: Metadata = { title: 'Télécommande', robots: { index: false } };

export default function Page({ params }: PageProps<'/animer/salon/[roomId]/telecommande'>) {
  return <Suspense fallback={<Spinner label="Chargement…" />}>{params.then(({ roomId }) => <HostRemote roomId={roomId} />)}</Suspense>;
}
