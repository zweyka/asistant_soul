'use client';

import { ThemeProvider } from '@gravity-ui/uikit';
import type { ReactNode } from 'react';

interface GravityProviderProps {
  children: ReactNode;
}

export function GravityProvider({ children }: GravityProviderProps) {
  return (
    <ThemeProvider theme="dark">
      {children}
    </ThemeProvider>
  );
}
