'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { login } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function LoginPage() {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState<string | null>(null);
  const [loading, setLoading]   = useState(false);

  useEffect(() => { emailRef.current?.focus(); }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      router.replace('/');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Request timed out — check your connection.');
      } else {
        setError('Invalid email or password.');
      }
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      {/* Left panel — brand */}
      <div className="hidden w-[420px] shrink-0 flex-col justify-between border-r border-border bg-foreground p-10 lg:flex">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-primary">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                <path d="M6 1L11 4v4L6 11 1 8V4L6 1z" stroke="white" strokeWidth="1.25" strokeLinejoin="round"/>
              </svg>
            </div>
            <span className="font-mono text-[13px] font-semibold text-white/90 tracking-tight">
              SentinelLite
            </span>
          </div>
          <div className="mt-16">
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-white/30">
              Security Operations Platform
            </p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-white/90">
              Monitor threats.<br />Respond faster.
            </h1>
            <p className="mt-4 text-[13px] leading-relaxed text-white/40">
              Centralized SIEM for log ingestion, real-time detection, alert triage, and incident response.
            </p>
          </div>
        </div>
        <div className="space-y-3">
          {[
            { role: 'Admin',   email: 'admin@sentinellite.local' },
            { role: 'Analyst', email: 'analyst@sentinellite.local' },
            { role: 'Viewer',  email: 'viewer@sentinellite.local' },
          ].map(({ role, email: e }) => (
            <button
              key={e}
              type="button"
              onClick={() => { setEmail(e); setPassword('Sentinel@123'); }}
              className="flex w-full items-center gap-3 rounded border border-white/10 bg-white/5 px-3 py-2 text-left transition-colors hover:bg-white/10"
            >
              <div className="h-6 w-6 shrink-0 rounded bg-white/10 font-mono text-[9px] font-semibold text-white/60 flex items-center justify-center">
                {role.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="text-[11px] font-medium text-white/70">{role}</div>
                <div className="font-mono text-[10px] text-white/30">{e}</div>
              </div>
            </button>
          ))}
          <p className="font-mono text-[10px] text-white/20">
            Password: Sentinel@123
          </p>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex flex-1 items-center justify-center bg-background p-8">
        <div className="w-full max-w-[340px] space-y-7">
          <div>
            {/* Mobile logo */}
            <div className="mb-6 flex items-center gap-2 lg:hidden">
              <div className="flex h-6 w-6 items-center justify-center rounded bg-primary">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M6 1L11 4v4L6 11 1 8V4L6 1z" stroke="white" strokeWidth="1.25" strokeLinejoin="round"/>
                </svg>
              </div>
              <span className="font-mono text-[13px] font-semibold tracking-tight">SentinelLite</span>
            </div>
            <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
              Sign in
            </h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Enter your credentials to access the console.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-[12px] font-medium text-foreground">
                Email
              </label>
              <Input
                ref={emailRef}
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
                disabled={loading}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                placeholder="admin@sentinellite.local"
                maxLength={254}
                className="h-9 text-[13px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-[12px] font-medium text-foreground">
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={loading}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                placeholder="••••••••"
                maxLength={128}
                className="h-9 text-[13px]"
              />
            </div>

            {error && (
              <p
                id="login-error"
                role="alert"
                aria-live="assertive"
                className="text-[12px] text-severity-critical"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="h-9 w-full text-[13px]"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                  Signing in…
                </span>
              ) : (
                'Sign in'
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
