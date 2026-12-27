import type { Metadata } from 'next';
import { Jost, JetBrains_Mono } from 'next/font/google';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from '@/components/ui/ThemeToggle';
import { ToastProvider } from '@/components/ui/ToastProvider';
import './globals.css';

const jost = Jost({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Twiggy Genie — Order Food by Just Asking',
  description:
    'AI food ordering powered by MCP with server-enforced allergen checks, diet guardrails, and order confirmation.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [{ url: '/apple-icon.png', type: 'image/png', sizes: '180x180' }],
    shortcut: ['/favicon.ico'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jost.variable} ${jetbrainsMono.variable} dark`} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://twiggy-genie-9fud.onrender.com" />
        <link rel="dns-prefetch" href="https://twiggy-genie-9fud.onrender.com" />
      </head>
      <body className="min-h-screen bg-[var(--bg)] text-[var(--fg)] antialiased selection:bg-[var(--accent)] selection:text-[var(--accent-fg)]">
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <ToastProvider>{children}</ToastProvider>
          </ThemeProvider>
        </MotionConfig>
      </body>
    </html>
  );
}
