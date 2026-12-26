import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { SwRegister } from '@/components/sw-register';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Bajar Tracker',
  description: 'Ingredient details, buying notes, and price memory.',
};

export const viewport: Viewport = {
  themeColor: '#111114',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
