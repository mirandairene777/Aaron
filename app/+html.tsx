import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';
import colors from '../lib/colors.json';

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={{ backgroundColor: colors.background, colorScheme: 'dark' }}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content={colors.background} />
        <ScrollViewStyleReset />
      </head>
      <body style={{ backgroundColor: colors.background }}>{children}</body>
    </html>
  );
}
