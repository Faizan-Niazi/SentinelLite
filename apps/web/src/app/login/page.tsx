'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  Radio,
  Shield,
  ShieldCheck,
  Sun,
  Webhook,
} from 'lucide-react';
import { login, verifyMfaLogin } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { LoginResult } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const TELEMETRY_STAGES = [
  {
    step: '01',
    icon: Radio,
    title: 'Endpoints & Applications',
    detail: 'Structured auth, API & audit telemetry emitters',
  },
  {
    step: '02',
    icon: Webhook,
    title: 'SHA-256 Ingestion Gateway',
    detail: 'Bearer sk_live_••• verification & schema validation',
  },
  {
    step: '03',
    icon: Cpu,
    title: 'Correlation Engine',
    detail: 'MITRE ATT&CK signatures & sliding-window rules',
  },
  {
    step: '04',
    icon: ShieldCheck,
    title: 'Zero-Trust SOC Console',
    detail: 'RBAC triage, war-room incidents & immutable audit',
  },
];

const CAPABILITY_BADGES = [
  { icon: KeyRound, label: 'RFC 6238 TOTP', sub: '6-digit + recovery codes' },
  { icon: Lock, label: 'AES-256-GCM Vault', sub: 'Encrypted seeds at rest' },
  { icon: ShieldCheck, label: 'JTI Session Revocation', sub: 'Per-device token kill' },
  { icon: Shield, label: 'Lockout & Rate Shield', sub: 'Sliding-window IP guard' },
];

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return 'Request timed out. Verify connectivity and try again.';
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [mfaTicket, setMfaTicket] = useState<string | null>(null);
  const [mfaEmail, setMfaEmail] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (step === 'credentials') {
      emailRef.current?.focus();
    } else {
      codeRef.current?.focus();
    }
  }, [step, useBackupCode]);

  async function handleCredentialsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('Enter both your email address and password.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const result: LoginResult = await login(normalizedEmail, password);
      if (result.mfaRequired && result.mfaTicket) {
        setMfaTicket(result.mfaTicket);
        setMfaEmail(result.user.email);
        setMfaCode('');
        setUseBackupCode(false);
        setStep('mfa');
        setLoading(false);
        return;
      }
      router.replace('/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !mfaTicket) return;

    const cleanedCode = useBackupCode
      ? mfaCode.trim().toUpperCase()
      : mfaCode.replace(/\D/g, '').slice(0, 6);

    if (useBackupCode && cleanedCode.replace(/-/g, '').length !== 8) {
      setError('Enter an 8-character recovery code (XXXX-XXXX).');
      return;
    }
    if (!useBackupCode && cleanedCode.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await verifyMfaLogin(mfaTicket, cleanedCode);
      router.replace('/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid authentication code.'));
      setLoading(false);
    }
  }

  function handleBackToSignIn() {
    setStep('credentials');
    setMfaTicket(null);
    setMfaCode('');
    setPassword('');
    setUseBackupCode(false);
    setError(null);
    setLoading(false);
  }

  function handleCodeChange(raw: string) {
    setError(null);
    if (useBackupCode) {
      const upper = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
      setMfaCode(upper.slice(0, 9));
    } else {
      const digits = raw.replace(/\D/g, '');
      setMfaCode(digits.slice(0, 6));
    }
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Left Always-Dark Obsidian Cyber Command Panel */}
      <aside className="relative hidden w-[500px] shrink-0 flex-col justify-between overflow-hidden border-r border-shell-border bg-shell p-10 text-shell-foreground lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-soc-grid opacity-35"
        />

        <div className="relative z-10 space-y-9">
          {/* Brand Wordmark */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Shield className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight text-shell-foreground">
                  SentinelLite
                </span>
                <span className="rounded border border-shell-border bg-shell-card px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                  SOC
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-success">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
              Online
            </span>
          </div>

          {/* Hero Headline */}
          <div className="space-y-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
              Cyber Command &amp; Telemetry SIEM
            </p>
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-shell-foreground">
              Detect earlier.
              <br />
              Contain every threat.
            </h1>
            <p className="text-sm leading-relaxed text-shell-muted">
              Centralized ingestion, real-time correlation rules, war-room incident
              response, and zero-trust operator access control.
            </p>
          </div>

          {/* Visual 4-Stage Telemetry Architecture Node Diagram */}
          <div className="space-y-1.5">
            <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-shell-muted">
              Telemetry Architecture
            </div>
            {TELEMETRY_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              return (
                <div key={stage.step} className="flex flex-col items-start">
                  <div className="flex w-full items-center gap-3 rounded-lg border border-shell-border bg-shell-card px-3.5 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-primary/25 bg-primary/10 text-primary">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-shell-foreground">
                          {stage.title}
                        </span>
                        <span className="font-mono text-[10px] text-primary">{stage.step}</span>
                      </div>
                      <p className="truncate text-[11px] text-shell-muted">{stage.detail}</p>
                    </div>
                  </div>
                  {idx < TELEMETRY_STAGES.length - 1 && (
                    <div className="ml-7 flex h-3 items-center text-shell-border">
                      <ArrowDown className="h-3 w-3 text-primary/60" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 2x2 Cryptographic Capability Badges */}
          <div className="grid grid-cols-2 gap-2.5">
            {CAPABILITY_BADGES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.label}
                  className="flex items-start gap-2.5 rounded-md border border-shell-border bg-shell-card p-3"
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-shell-foreground">
                      {cap.label}
                    </div>
                    <div className="mt-0.5 text-[10px] text-shell-muted">{cap.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 border-t border-shell-border pt-4">
          <div className="flex items-center justify-between font-mono text-[11px] text-shell-muted">
            <span>Zero-trust access enforced</span>
            <span>Immutable audit trail</span>
          </div>
        </div>
      </aside>

      {/* Right Authentication Vault Panel */}
      <main className="bg-soc-grid relative flex flex-1 flex-col items-center justify-center bg-background p-6 sm:p-10">
        {/* Corner Theme Toggle */}
        <div className="absolute right-6 top-6">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={
              mounted && theme === 'dark'
                ? 'Switch to light theme'
                : 'Switch to dark theme'
            }
            title={
              mounted && theme === 'dark'
                ? 'Switch to light theme'
                : 'Switch to dark theme'
            }
            className="h-9 w-9 border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {mounted && theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </Button>
        </div>

        <div className="w-full max-w-sm">
          {/* Mobile Brand Header */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Shield className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-foreground">
              SentinelLite
            </span>
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
              SOC
            </span>
          </div>

          {step === 'credentials' ? (
            <div className="surface-tactical rounded-lg p-6 sm:p-7">
              <div className="mb-6">
                <div className="mb-3 inline-flex items-center gap-1.5 rounded border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                  <Lock className="h-3 w-3" />
                  Operator Vault
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
                  Sign in
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Authenticate with your operator credentials to enter the console.
                </p>
              </div>

              <form onSubmit={handleCredentialsSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="text-xs font-medium text-foreground">
                    Work email
                  </label>
                  <Input
                    ref={emailRef}
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    autoComplete="username"
                    required
                    disabled={loading}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'login-error' : undefined}
                    placeholder="operator@company.com"
                    maxLength={254}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="text-xs font-medium text-foreground">
                    Password
                  </label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      autoComplete="current-password"
                      required
                      disabled={loading}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? 'login-error' : undefined}
                      placeholder="Enter your password"
                      maxLength={128}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={loading}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    id="login-error"
                    role="alert"
                    aria-live="assertive"
                    className="flex items-start gap-2.5 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-3 py-2.5 text-xs text-severity-critical"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button type="submit" disabled={loading} className="w-full font-display font-semibold">
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Authenticating…
                    </>
                  ) : (
                    'Sign in'
                  )}
                </Button>
              </form>

              <p className="mt-5 border-t border-border pt-4 text-center font-mono text-[11px] text-muted-foreground">
                Protected by rate limiting, lockout &amp; audit logging.
              </p>
            </div>
          ) : (
            <div className="surface-tactical rounded-lg p-6 sm:p-7">
              <div className="mb-6">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
                  Two-factor verification
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {useBackupCode
                    ? 'Enter a single-use recovery backup code for '
                    : 'Enter the 6-digit code from your authenticator app for '}
                  <span className="font-mono text-xs font-medium text-foreground">{mfaEmail}</span>.
                </p>
              </div>

              <form onSubmit={handleMfaSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="mfa-code" className="text-xs font-medium text-foreground">
                    {useBackupCode ? 'Recovery backup code' : 'Verification code'}
                  </label>
                  <Input
                    ref={codeRef}
                    id="mfa-code"
                    type="text"
                    inputMode={useBackupCode ? 'text' : 'numeric'}
                    autoComplete={useBackupCode ? 'off' : 'one-time-code'}
                    value={mfaCode}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    placeholder={useBackupCode ? 'XXXX-XXXX' : '000000'}
                    maxLength={useBackupCode ? 9 : 6}
                    disabled={loading}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'mfa-error' : undefined}
                    className="h-11 text-center font-mono text-lg tracking-widest"
                  />
                </div>

                {error && (
                  <div
                    id="mfa-error"
                    role="alert"
                    aria-live="assertive"
                    className="flex items-start gap-2.5 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-3 py-2.5 text-xs text-severity-critical"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button type="submit" disabled={loading} className="w-full font-display font-semibold">
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying…
                    </>
                  ) : (
                    'Verify & Enter Console'
                  )}
                </Button>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={() => {
                      setUseBackupCode((prev) => !prev);
                      setMfaCode('');
                      setError(null);
                    }}
                    className="w-full text-xs"
                  >
                    {useBackupCode
                      ? 'Use authenticator app code instead'
                      : 'Use a recovery backup code'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={loading}
                    onClick={handleBackToSignIn}
                    className="w-full text-xs text-muted-foreground hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to sign in
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
