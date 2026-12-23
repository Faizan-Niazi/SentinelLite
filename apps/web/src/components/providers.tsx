'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ThemeProvider, useTheme } from '@/lib/theme';

function QueryBridge({ children }: { children: React.ReactNode }) {
  const { refreshMs } = useTheme();
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
            refetchInterval: false,
            retry: 1,
          },
        },
      }),
  );

  useEffect(() => {
    client.setDefaultOptions({
      queries: {
        staleTime: refreshMs > 0 ? Math.min(60_000, refreshMs) : 60_000,
        refetchOnWindowFocus: false,
        refetchInterval: refreshMs || false,
        retry: 1,
      },
    });
    if (refreshMs <= 0) return;
    const id = window.setInterval(() => {
      void client.invalidateQueries({ type: 'active' });
    }, refreshMs);
    return () => window.clearInterval(id);
  }, [client, refreshMs]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <QueryBridge>{children}</QueryBridge>
    </ThemeProvider>
  );
}
