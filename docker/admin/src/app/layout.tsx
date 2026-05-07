import type { Metadata } from 'next';
import '@gravity-ui/uikit/styles/fonts.css';
import '@gravity-ui/uikit/styles/styles.css';
import './globals.css';
import { GravityProvider } from '@/components/providers/GravityProvider';
import { AppLayout } from '@/components/layout/AppLayout';

export const metadata: Metadata = {
  title: 'AssistantSoul Admin',
  description: 'Admin panel for AssistantSoul multi-agent platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <body suppressHydrationWarning>
        <GravityProvider>
          <AppLayout>{children}</AppLayout>
        </GravityProvider>
      </body>
    </html>
  );
}
