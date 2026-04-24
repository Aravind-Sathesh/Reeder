import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

const _geist = Geist({ subsets: ['latin'] });
const _geistMono = Geist_Mono({ subsets: ['latin'] });

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#000000',
};

export const metadata: Metadata = {
  title: 'Reeder',
  description: 'A clean, distraction-free RSS reader',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Reeder',
  },
  icons: {
    icon: [
      {
        url: '/icon-512x512.png',
        type: 'image/png',
      },
      {
        url: '/icon-192x192.png',
        type: 'image/png',
      },
    ],
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='en' className='dark'>
      <body className='font-sans antialiased bg-background text-foreground'>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  );
}
