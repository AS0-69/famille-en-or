import type { Metadata } from 'next';
import { HostSetup } from '@/features/host/HostSetup';

export const metadata: Metadata = { title: 'Animer' };

export default function Page() {
  return <HostSetup />;
}
