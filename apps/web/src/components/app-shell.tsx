'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Menu } from 'lucide-react';
import { getToken } from '@/lib/api';
import { Sidebar } from '@/components/sidebar';
import { Drawer, DrawerContent } from '@/components/ui/drawer';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/login';
  const [ready, setReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (isLogin) { setReady(true); return; }
    if (!getToken()) { router.replace('/login'); return; }
    setReady(true);
  }, [isLogin, pathname, router]);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  if (isLogin) return <>{children}</>;

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" />
          Loading…
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[100] rounded bg-primary px-3 py-1.5 text-[13px] text-primary-foreground focus:not-sr-only"
      >
        Skip to main
      </a>

      {/* Mobile header */}
      <header className="sticky top-0 z-40 flex h-12 items-center justify-between border-b border-border bg-card px-4 md:hidden">
        <span className="font-mono text-[13px] font-semibold tracking-tight">SentinelLite</span>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation"
          className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Menu className="h-4 w-4" />
        </button>
      </header>

      {/* Desktop sidebar */}
      <Sidebar className="hidden md:flex" />

      {/* Mobile drawer sidebar */}
      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent className="left-0 right-auto w-56 border-l-0 border-r p-0 md:hidden">
          <Sidebar onNavigate={() => setMobileOpen(false)} />
        </DrawerContent>
      </Drawer>

      <main
        id="main-content"
        tabIndex={-1}
        className="min-w-0 flex-1 p-5 sm:p-6 lg:p-8"
      >
        {children}
      </main>
    </div>
  );
}
