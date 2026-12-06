import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/outfit';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Quiz CIMG', template: '%s · Quiz CIMG' },
  description: 'Quiz interactifs de la CIMG Mosquée Bleue de Villefranche-sur-Saône : Une famille en or, quiz classique, sur grand écran et téléphones.',
  applicationName: 'Quiz CIMG',
};

export const viewport: Viewport = {
  themeColor: '#0a2a23',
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
