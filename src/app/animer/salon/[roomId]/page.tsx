import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { HostScreen } from '@/features/host/HostScreen';

export const metadata: Metadata = { title: 'Écran de la salle' };

export default function Page({ params }: PageProps<'/animer/salon/[roomId]'>) {
  return <Suspense fallback={<Spinner label="Chargement…" />}>{params.then(({ roomId }) => <HostScreen roomId={roomId} />)}</Suspense>;
}
