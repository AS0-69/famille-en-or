import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/lexend';
import '@fontsource-variable/reem-kufi';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Quiz CIMG', template: '%s · Quiz CIMG' },
  description: 'Les quiz de la CIMG Mosquée Bleue de Villefranche-sur-Saône : Une famille en or, quiz et buzzers, sur grand écran et téléphones.',
  applicationName: 'Quiz CIMG',
};

export const viewport: Viewport = {
  themeColor: '#061b15',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
