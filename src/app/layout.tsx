import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/AuthProvider';
import './globals.css';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || '';

export const metadata: Metadata = {
  title: 'Penta Symmetry Studio',
  description:
    'Full-viewport pentagonal symmetry design studio with 5-fold rotations, reflections, and 11x11" @ 350 DPI PDF, PSD, SVG, and PNG export.',
  icons: {
    icon: `${basePath}/favicon.svg`,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0a0b0e',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
