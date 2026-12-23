'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getToken } from '@/lib/api';
import { Sidebar } from '@/components/sidebar';
import { Topbar } from '@/components/topbar';
import { CommandPalette } from '@/components/command-palette';
import { Drawer, DrawerContent } from '@/components/ui/drawer';

const DOCK_STORAGE_KEY = 'siem_dock_collapsed';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/login';
  const [ready, setReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DOCK_STORAGE_KEY) === 'true') {
        setDockCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleDock = useCallback(() => {
    setDockCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(DOCK_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (isLogin) {
      setReady(true);
      return;
    }
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setReady(true);
  }, [isLogin, pathname, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (isLogin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLogin]);

  if (isLogin) return <>{children}</>;

  if (!ready) {
    return (
      <div className="bg-soc-grid flex min-h-screen items-center justify-center">
        <div className="surface-tactical flex items-center gap-2.5 rounded-md px-4 py-3 font-mono text-xs uppercase tracking-wider text-muted-foreground">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" />
          Initializing cockpit…
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-shell">
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[100] rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground focus:not-sr-only"
      >
        Skip to main content
      </a>

      {/* Desktop sticky collapsible obsidian dock */}
      <Sidebar
        className="hidden md:sticky md:top-0 md:flex md:h-screen"
        collapsed={dockCollapsed}
        onToggleCollapse={toggleDock}
      />

      {/* Mobile drawer sidebar (always expanded) */}
      <Drawer open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent className="left-0 right-auto w-64 border-l-0 border-r border-shell-border bg-shell p-0 md:hidden">
          <Sidebar
            className="h-full w-64 border-r-0"
            onNavigate={() => setMobileOpen(false)}
          />
        </DrawerContent>
      </Drawer>

      {/* Framed cockpit viewport */}
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <Topbar
          onOpenMobileNav={() => setMobileOpen(true)}
          onOpenCommand={() => setCommandOpen(true)}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="bg-soc-grid min-w-0 flex-1 p-5 sm:p-6 lg:p-7"
        >
          {children}
        </main>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
