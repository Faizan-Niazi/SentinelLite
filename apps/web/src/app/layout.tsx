import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from '@/components/providers';
import { AppShell } from '@/components/app-shell';

const fontDisplay = localFont({
  src: '../fonts/SpaceGrotesk-Variable.ttf',
  weight: '300 700',
  style: 'normal',
  variable: '--font-display',
  display: 'swap',
});

const fontSans = localFont({
  src: '../fonts/PlusJakartaSans-Variable.ttf',
  weight: '200 800',
  style: 'normal',
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = localFont({
  src: [
    { path: '../fonts/FiraCode-Regular.ttf', weight: '400', style: 'normal' },
    { path: '../fonts/FiraCode-Medium.ttf', weight: '500', style: 'normal' },
    { path: '../fonts/FiraCode-SemiBold.ttf', weight: '600', style: 'normal' },
    { path: '../fonts/FiraCode-Bold.ttf', weight: '700', style: 'normal' },
  ],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SentinelLite · SOC Command Cockpit',
  description: 'Tactical SIEM & Incident Response Platform',
};

const ANTI_FLASH_SCRIPT = `(function(){try{var t=localStorage.getItem('siem_theme_v2');if(t==='light'){document.documentElement.classList.remove('dark');}else{document.documentElement.classList.add('dark');}}catch(e){document.documentElement.classList.add('dark');}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: ANTI_FLASH_SCRIPT }} />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
