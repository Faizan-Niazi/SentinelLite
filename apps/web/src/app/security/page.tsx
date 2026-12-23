'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MfaSetupResponse, UserProfile, UserSessionItem } from '@/lib/types';
import { MfaBadge, RoleBadge } from '@/components/badges';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

interface PasswordRule {
  label: string;
  met: boolean;
}

function evaluatePassword(pw: string): PasswordRule[] {
  return [
    { label: 'At least 10 characters', met: pw.length >= 10 },
    { label: 'Uppercase letter (A-Z)', met: /[A-Z]/.test(pw) },
    { label: 'Lowercase letter (a-z)', met: /[a-z]/.test(pw) },
    { label: 'Number (0-9)', met: /\d/.test(pw) },
    { label: 'Symbol (!@#$…)', met: /[^A-Za-z0-9]/.test(pw) },
  ];
}

function computeSecurityScore(profile: UserProfile): {
  score: number;
  strokeClass: string;
  textClass: string;
  label: string;
} {
  let score = 40;
  if (profile.mfaEnabled) {
    score += 45;
    if (profile.backupCodesRemaining >= 4) {
      score += 15;
    } else if (profile.backupCodesRemaining > 0) {
      score += 5;
    }
  }
  const capped = Math.min(100, score);
  if (capped >= 90) {
    return {
      score: capped,
      strokeClass: 'text-success',
      textClass: 'text-success',
      label: 'Hardened Posture',
    };
  }
  if (capped >= 70) {
    return {
      score: capped,
      strokeClass: 'text-severity-medium',
      textClass: 'text-severity-medium',
      label: 'Moderate Posture',
    };
  }
  return {
    score: capped,
    strokeClass: 'text-severity-high',
    textClass: 'text-severity-high',
    label: 'Action Required · Enable MFA',
  };
}

interface ParsedUA {
  label: string;
  device: 'desktop' | 'mobile' | 'api';
}

function parseUserAgent(ua: string | null): ParsedUA {
  if (!ua) return { label: 'Unknown client', device: 'desktop' };
  const lower = ua.toLowerCase();

  if (
    lower.includes('curl/') ||
    lower.includes('node') ||
    lower.includes('undici') ||
    lower.includes('python') ||
    lower.includes('postman') ||
    lower.includes('insomnia')
  ) {
    const client = lower.includes('curl/')
      ? 'cURL'
      : lower.includes('postman')
        ? 'Postman'
        : lower.includes('python')
          ? 'Python HTTP'
          : lower.includes('node') || lower.includes('undici')
            ? 'Node.js Client'
            : 'API Client';
    return { label: client, device: 'api' };
  }

  let browser = 'Browser';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/')) browser = 'Chrome';
  else if (lower.includes('firefox/')) browser = 'Firefox';
  else if (lower.includes('safari/')) browser = 'Safari';

  let os = 'Unknown OS';
  let device: 'desktop' | 'mobile' = 'desktop';
  if (lower.includes('iphone')) {
    os = 'iOS';
    device = 'mobile';
  } else if (lower.includes('ipad')) {
    os = 'iPadOS';
    device = 'mobile';
  } else if (lower.includes('android')) {
    os = 'Android';
    device = 'mobile';
  } else if (lower.includes('windows')) {
    os = 'Windows';
  } else if (lower.includes('mac os x') || lower.includes('macintosh')) {
    os = 'macOS';
  } else if (lower.includes('linux')) {
    os = 'Linux';
  }

  return { label: `${browser} on ${os}`, device };
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback;
}

const RING_RADIUS = 44;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function SecurityPage() {
  const qc = useQueryClient();

  const [setupData, setSetupData] = useState<MfaSetupResponse | null>(null);
  const [setupCode, setSetupCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [backupCodesModal, setBackupCodesModal] = useState<string[] | null>(null);
  const [copiedAllCodes, setCopiedAllCodes] = useState(false);

  const [regenOpen, setRegenOpen] = useState(false);
  const [regenPassword, setRegenPassword] = useState('');
  const [regenCode, setRegenCode] = useState('');

  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);

  const {
    data: profile,
    isLoading: profileLoading,
    isError: profileError,
    isFetching: profileFetching,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserProfile>('/auth/me'),
  });

  const {
    data: sessions,
    isLoading: sessionsLoading,
    isError: sessionsError,
    isFetching: sessionsFetching,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () => api<UserSessionItem[]>('/auth/sessions'),
  });

  const mfaSetupMutation = useMutation({
    mutationFn: () => api<MfaSetupResponse>('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: (data) => {
      setSetupData(data);
      setSetupCode('');
    },
  });

  const mfaEnableMutation = useMutation({
    mutationFn: (code: string) =>
      api<{ enabled: boolean; backupCodes: string[] }>('/auth/mfa/enable', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    onSuccess: (res) => {
      setSetupData(null);
      setSetupCode('');
      setBackupCodesModal(res.backupCodes);
      setCopiedAllCodes(false);
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const mfaRegenMutation = useMutation({
    mutationFn: () =>
      api<{ backupCodes: string[] }>('/auth/mfa/regenerate-backup-codes', {
        method: 'POST',
        body: JSON.stringify({
          password: regenPassword,
          code: regenCode.replace(/\D/g, ''),
        }),
      }),
    onSuccess: (res) => {
      setRegenOpen(false);
      setRegenPassword('');
      setRegenCode('');
      setBackupCodesModal(res.backupCodes);
      setCopiedAllCodes(false);
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const mfaDisableMutation = useMutation({
    mutationFn: () =>
      api<{ enabled: boolean }>('/auth/mfa/disable', {
        method: 'POST',
        body: JSON.stringify({
          password: disablePassword,
          code: disableCode.trim().toUpperCase(),
        }),
      }),
    onSuccess: () => {
      setDisableOpen(false);
      setDisablePassword('');
      setDisableCode('');
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      api<{ updated: boolean }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Password updated. All other active sessions have been revoked.');
      qc.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
    onError: () => {
      setPwSuccess(null);
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) =>
      api<{ revoked: boolean }>(`/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSessionFeedback('Session revoked successfully.');
      qc.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });

  const revokeOthersMutation = useMutation({
    mutationFn: () =>
      api<{ revokedCount: number }>('/auth/sessions/revoke-others', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setRevokeOthersOpen(false);
      setSessionFeedback(
        res.revokedCount === 1
          ? 'Revoked 1 other active session.'
          : `Revoked ${res.revokedCount} other active sessions.`,
      );
      qc.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });

  const passwordRules = useMemo(() => evaluatePassword(newPassword), [newPassword]);
  const rulesMetCount = passwordRules.filter((r) => r.met).length;
  const allRulesMet = rulesMetCount === passwordRules.length;
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  const otherSessionsCount = (sessions ?? []).filter((s) => !s.isCurrent).length;
  const posture = profile ? computeSecurityScore(profile) : null;
  const ringOffset = posture
    ? RING_CIRCUMFERENCE - (posture.score / 100) * RING_CIRCUMFERENCE
    : RING_CIRCUMFERENCE;

  async function copyText(text: string, onDone: () => void) {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  function downloadBackupCodes(codes: string[]) {
    const content = [
      'SentinelLite Recovery Backup Codes',
      `Generated: ${new Date().toISOString()}`,
      `Account: ${profile?.email ?? 'Unknown'}`,
      '',
      'Each code can be used once to sign in if you lose access to your authenticator app.',
      '',
      ...codes,
      '',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sentinellite-backup-codes.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function refreshAll() {
    refetchProfile();
    refetchSessions();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Security & MFA"
        description="Zero-trust operator vault for TOTP MFA, password hardening, and active JTI sessions."
      >
        <RefreshButton spinning={profileFetching || sessionsFetching} onClick={refreshAll} />
      </PageHeader>

      {profileError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm text-severity-critical"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Failed to load security profile.</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => refetchProfile()}>
            Retry
          </Button>
        </div>
      )}

      {/* Hero Header with SVG Circular Security Posture Ring */}
      {profileLoading ? (
        <Card className="p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Skeleton className="h-28 w-28 rounded-full" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-5 w-52" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        </Card>
      ) : (
        profile &&
        posture && (
          <section className="surface-hero rounded-lg p-5 sm:p-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
              {/* SVG Circular Posture Ring */}
              <div className="relative flex h-28 w-28 shrink-0 items-center justify-center self-center sm:self-start">
                <svg
                  className="h-28 w-28 -rotate-90"
                  viewBox="0 0 108 108"
                  role="img"
                  aria-label={`Security posture score ${posture.score} percent`}
                >
                  <circle
                    cx="54"
                    cy="54"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-muted"
                  />
                  <circle
                    cx="54"
                    cy="54"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                    className={cn('transition-all duration-300', posture.strokeClass)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl font-bold tabular-nums text-foreground">
                    {posture.score}%
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                    Posture
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-foreground">
                        Operator Security Posture
                      </h2>
                      <span
                        className={cn(
                          'rounded-full border border-current/25 bg-card px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
                          posture.textClass,
                        )}
                      >
                        {posture.label}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">{profile.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <RoleBadge role={profile.role} />
                    <MfaBadge enabled={profile.mfaEnabled} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-border/70 pt-4 sm:grid-cols-3">
                  <div className="surface-tactical rounded-md px-3 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Last Sign-In
                    </div>
                    <div className="mt-1 text-xs font-medium text-foreground">
                      {profile.lastLoginAt
                        ? new Date(profile.lastLoginAt).toLocaleString()
                        : 'Never recorded'}
                    </div>
                    {profile.lastLoginIp && (
                      <div className="font-mono text-[11px] text-primary">
                        {profile.lastLoginIp}
                      </div>
                    )}
                  </div>

                  <div className="surface-tactical rounded-md px-3 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Recovery Codes
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-display text-lg font-bold tabular-nums text-foreground">
                        {profile.mfaEnabled ? profile.backupCodesRemaining : '—'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {profile.mfaEnabled ? 'remaining' : 'not enrolled'}
                      </span>
                      {profile.mfaEnabled && profile.backupCodesRemaining <= 2 && (
                        <Badge variant="destructive" className="text-[10px]">
                          Low
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="surface-tactical rounded-md px-3 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Active Devices
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-display text-lg font-bold tabular-nums text-foreground">
                        {sessions?.length ?? 0}
                      </span>
                      <span className="text-xs text-muted-foreground">JTI sessions</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )
      )}

      {/* 2-Column Bento: TOTP Vault & Password Hardening */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* TOTP Authenticator Vault */}
        <Card className="surface-tactical flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                <CardTitle className="font-display text-base font-semibold">
                  TOTP Authenticator Vault
                </CardTitle>
              </div>
              {profile && <MfaBadge enabled={profile.mfaEnabled} />}
            </div>
            <p className="text-xs text-muted-foreground">
              Protect operator sign-ins with RFC 6238 6-digit codes and AES-256-GCM encrypted
              seeds.
            </p>
          </CardHeader>
          <CardContent className="flex-1 space-y-4">
            {profileLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-9 w-48" />
              </div>
            ) : profile?.mfaEnabled ? (
              <div className="space-y-4">
                <div className="rounded-md border border-success/30 bg-success/10 p-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                    <div className="space-y-1 text-xs">
                      <div className="font-display font-semibold text-foreground">
                        Two-factor authentication is active
                      </div>
                      <p className="text-muted-foreground">
                        Your secret seed is vaulted with AES-256-GCM. You have{' '}
                        <span className="font-mono font-semibold tabular-nums text-foreground">
                          {profile.backupCodesRemaining}
                        </span>{' '}
                        single-use recovery backup code
                        {profile.backupCodesRemaining === 1 ? '' : 's'} remaining.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      mfaRegenMutation.reset();
                      setRegenPassword('');
                      setRegenCode('');
                      setRegenOpen(true);
                    }}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Regenerate Backup Codes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      mfaDisableMutation.reset();
                      setDisablePassword('');
                      setDisableCode('');
                      setDisableOpen(true);
                    }}
                    className="border-severity-critical/40 text-severity-critical hover:bg-severity-critical/10 hover:text-severity-critical"
                  >
                    Disable MFA
                  </Button>
                </div>
              </div>
            ) : setupData ? (
              <div className="space-y-4">
                <div className="flex flex-col gap-4 rounded-md border border-border bg-muted/40 p-4 sm:flex-row sm:items-center">
                  <div className="shrink-0 self-center rounded-md border border-border bg-white p-2">
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setupData.qrSvg)}`}
                      alt="TOTP QR code"
                      className="h-40 w-40"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Scan this QR code with your authenticator app, or copy the Base32 setup key:
                    </p>
                    <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2">
                      <code className="min-w-0 flex-1 break-all font-mono text-xs font-medium text-foreground">
                        {setupData.secret}
                      </code>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        aria-label="Copy Base32 setup key"
                        onClick={() =>
                          copyText(setupData.secret, () => {
                            setCopiedSecret(true);
                            window.setTimeout(() => setCopiedSecret(false), 2000);
                          })
                        }
                      >
                        {copiedSecret ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    mfaEnableMutation.mutate(setupCode.replace(/\D/g, ''));
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="mfa-enable-code"
                      className="text-xs font-medium text-foreground"
                    >
                      Confirm 6-digit verification code
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        id="mfa-enable-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={setupCode}
                        onChange={(e) =>
                          setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="000000"
                        maxLength={6}
                        className="max-w-44 text-center font-mono text-sm tracking-widest"
                        required
                      />
                      <Button
                        type="submit"
                        disabled={mfaEnableMutation.isPending || setupCode.length !== 6}
                      >
                        {mfaEnableMutation.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Enabling…
                          </>
                        ) : (
                          'Enable MFA'
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={mfaEnableMutation.isPending}
                        onClick={() => {
                          setSetupData(null);
                          setSetupCode('');
                          mfaEnableMutation.reset();
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                  {mfaEnableMutation.isError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 text-xs text-severity-critical"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {errorText(mfaEnableMutation.error, 'Invalid verification code.')}
                      </span>
                    </div>
                  )}
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-md border border-severity-high/30 bg-severity-high/10 p-4 text-xs">
                  <div className="font-display font-semibold text-severity-high">
                    MFA is not enabled on this account
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    Enroll an authenticator app now to shield your console credentials from
                    compromise.
                  </p>
                </div>

                {mfaSetupMutation.isError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 text-xs text-severity-critical"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {errorText(mfaSetupMutation.error, 'Failed to initialize MFA setup.')}
                    </span>
                  </div>
                )}

                <Button
                  type="button"
                  onClick={() => mfaSetupMutation.mutate()}
                  disabled={mfaSetupMutation.isPending}
                >
                  {mfaSetupMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating secret…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Configure Authenticator App
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 5-Rule Password Hardening */}
        <Card className="surface-tactical">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-primary" />
                <CardTitle className="font-display text-base font-semibold">
                  Password Hardening
                </CardTitle>
              </div>
              <button
                type="button"
                onClick={() => setShowPwFields((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                {showPwFields ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" /> Show
                  </>
                )}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Updating your password immediately revokes all other active operator sessions.
            </p>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPwSuccess(null);
                changePasswordMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label htmlFor="pw-current" className="text-xs font-medium text-foreground">
                  Current password
                </label>
                <Input
                  id="pw-current"
                  type={showPwFields ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    setPwSuccess(null);
                  }}
                  required
                  maxLength={128}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pw-new" className="text-xs font-medium text-foreground">
                    New password
                  </label>
                  <Input
                    id="pw-new"
                    type={showPwFields ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPwSuccess(null);
                    }}
                    required
                    maxLength={128}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pw-confirm" className="text-xs font-medium text-foreground">
                    Confirm new password
                  </label>
                  <Input
                    id="pw-confirm"
                    type={showPwFields ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPwSuccess(null);
                    }}
                    required
                    maxLength={128}
                  />
                </div>
              </div>

              {/* 5-rule live strength meter */}
              <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-muted-foreground">5-Rule Policy</span>
                  <span className="font-mono tabular-nums text-foreground">
                    {rulesMetCount}/5 rules met
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {passwordRules.map((rule, idx) => (
                    <div
                      key={rule.label}
                      className={cn(
                        'h-1.5 rounded-full transition-colors',
                        idx < rulesMetCount
                          ? rulesMetCount === 5
                            ? 'bg-success'
                            : rulesMetCount >= 3
                              ? 'bg-severity-medium'
                              : 'bg-severity-high'
                          : 'bg-border',
                      )}
                    />
                  ))}
                </div>
                <ul className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-2">
                  {passwordRules.map((rule) => (
                    <li
                      key={rule.label}
                      className={cn(
                        'flex items-center gap-1.5 text-[11px]',
                        rule.met ? 'text-success' : 'text-muted-foreground',
                      )}
                    >
                      {rule.met ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      ) : (
                        <Circle className="h-3 w-3 shrink-0" />
                      )}
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {confirmPassword.length > 0 && !passwordsMatch && (
                <p className="text-xs text-severity-critical">
                  New password and confirmation do not match.
                </p>
              )}

              {changePasswordMutation.isError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {errorText(changePasswordMutation.error, 'Failed to update password.')}
                  </span>
                </div>
              )}

              {pwSuccess && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-xs text-success"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{pwSuccess}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={
                  changePasswordMutation.isPending ||
                  !currentPassword ||
                  !allRulesMet ||
                  !passwordsMatch
                }
              >
                {changePasswordMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating password…
                  </>
                ) : (
                  'Update Password'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Active Device Cards Grid */}
      <section aria-label="Active Sessions and Devices" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Laptop className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Active Sessions &amp; Devices
            </h2>
            {sessions && (
              <Badge variant="outline" className="font-mono tabular-nums">
                {sessions.length}
              </Badge>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={otherSessionsCount === 0 || revokeOthersMutation.isPending}
            onClick={() => setRevokeOthersOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Revoke All Other Sessions
          </Button>
        </div>

        {sessionFeedback && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-xs text-success"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{sessionFeedback}</span>
          </div>
        )}

        {sessionsError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-3 py-2.5 text-xs text-severity-critical"
          >
            <span>Failed to load active sessions.</span>
            <Button size="sm" variant="outline" onClick={() => refetchSessions()}>
              Retry
            </Button>
          </div>
        )}

        {sessionsLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : !sessions || sessions.length === 0 ? (
          <Card className="border-dashed py-10 text-center text-sm text-muted-foreground">
            No active sessions found.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sessions.map((session) => {
              const parsed = parseUserAgent(session.userAgent);
              const DeviceIcon =
                parsed.device === 'mobile'
                  ? Smartphone
                  : parsed.device === 'api'
                    ? Terminal
                    : Monitor;
              return (
                <Card
                  key={session.id}
                  className={cn(
                    'surface-tactical flex flex-col justify-between gap-3 p-4',
                    session.isCurrent && 'border-primary/50 bg-primary/5',
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
                            session.isCurrent
                              ? 'border-primary/30 bg-primary/15 text-primary'
                              : 'border-border bg-muted text-muted-foreground',
                          )}
                        >
                          <DeviceIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-display text-sm font-semibold text-foreground">
                            {parsed.label}
                          </div>
                          {session.userAgent && (
                            <div
                              className="max-w-[200px] truncate font-mono text-[10px] text-muted-foreground"
                              title={session.userAgent}
                            >
                              {session.userAgent}
                            </div>
                          )}
                        </div>
                      </div>

                      {session.isCurrent && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-primary">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                          CURRENT SESSION
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-md border border-border/80 bg-muted/35 p-2.5 font-mono text-[11px]">
                      <div className="flex items-center gap-1.5 text-foreground">
                        <Globe className="h-3 w-3 shrink-0 text-primary" />
                        <span className="truncate">{session.ipAddress ?? '—'}</span>
                      </div>
                      <div
                        className="flex items-center justify-end gap-1.5 text-muted-foreground"
                        title={new Date(session.lastSeenAt).toLocaleString()}
                      >
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{relativeTime(session.lastSeenAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      Issued {new Date(session.createdAt).toLocaleDateString()}
                    </span>
                    {session.isCurrent ? (
                      <span className="font-mono text-[10px] font-medium text-success">
                        Active now
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokeSessionMutation.isPending}
                        onClick={() => revokeSessionMutation.mutate(session.id)}
                        className="h-7 text-[11px] text-severity-critical hover:border-severity-critical/40 hover:bg-severity-critical/10 hover:text-severity-critical"
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Dialog: Backup Recovery Codes Reveal */}
      <Dialog
        open={!!backupCodesModal}
        onOpenChange={(open) => {
          if (!open) setBackupCodesModal(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Save your recovery backup codes</DialogTitle>
            <DialogDescription>
              Each code can be used once if you lose access to your authenticator app. Store them in
              a secure password manager — they will not be shown again.
            </DialogDescription>
          </DialogHeader>
          {backupCodesModal && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/50 p-3">
                {backupCodesModal.map((code) => (
                  <div
                    key={code}
                    className="rounded border border-border bg-background px-2.5 py-1.5 text-center font-mono text-xs font-semibold tracking-wider text-foreground"
                  >
                    {code}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() =>
                    copyText(backupCodesModal.join('\n'), () => {
                      setCopiedAllCodes(true);
                      window.setTimeout(() => setCopiedAllCodes(false), 2000);
                    })
                  }
                >
                  {copiedAllCodes ? (
                    <>
                      <Check className="h-4 w-4 text-success" />
                      Copied All
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy All
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => downloadBackupCodes(backupCodesModal)}
                >
                  <Download className="h-4 w-4" />
                  Download .txt
                </Button>
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={() => setBackupCodesModal(null)}
              >
                I have saved these codes
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog: Regenerate Backup Codes */}
      <Dialog open={regenOpen} onOpenChange={setRegenOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Regenerate Backup Codes</DialogTitle>
            <DialogDescription>
              This invalidates all previous recovery codes and generates 8 new single-use codes.
              Confirm with your password and current 6-digit TOTP code.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mfaRegenMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="regen-pw" className="text-xs font-medium text-foreground">
                Current password
              </label>
              <Input
                id="regen-pw"
                type="password"
                autoComplete="current-password"
                value={regenPassword}
                onChange={(e) => setRegenPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="regen-code" className="text-xs font-medium text-foreground">
                6-digit authenticator code
              </label>
              <Input
                id="regen-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={regenCode}
                onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                maxLength={6}
                className="text-center font-mono tracking-widest"
                required
              />
            </div>
            {mfaRegenMutation.isError && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs text-severity-critical"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {errorText(mfaRegenMutation.error, 'Failed to regenerate backup codes.')}
                </span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRegenOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  mfaRegenMutation.isPending || !regenPassword || regenCode.length !== 6
                }
              >
                {mfaRegenMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating…
                  </>
                ) : (
                  'Regenerate Codes'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Disable MFA */}
      <Dialog open={disableOpen} onOpenChange={setDisableOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Disable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Removing MFA reduces account protection. Verify your identity with your password and a
              6-digit authenticator code (or recovery code).
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mfaDisableMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="disable-pw" className="text-xs font-medium text-foreground">
                Current password
              </label>
              <Input
                id="disable-pw"
                type="password"
                autoComplete="current-password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="disable-code" className="text-xs font-medium text-foreground">
                6-digit TOTP or recovery code
              </label>
              <Input
                id="disable-code"
                type="text"
                autoComplete="one-time-code"
                value={disableCode}
                onChange={(e) =>
                  setDisableCode(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9),
                  )
                }
                placeholder="000000 or XXXX-XXXX"
                maxLength={9}
                className="text-center font-mono tracking-widest"
                required
              />
            </div>
            {mfaDisableMutation.isError && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs text-severity-critical"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{errorText(mfaDisableMutation.error, 'Failed to disable MFA.')}</span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDisableOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  mfaDisableMutation.isPending ||
                  !disablePassword ||
                  disableCode.trim().length < 6
                }
              >
                {mfaDisableMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Disabling…
                  </>
                ) : (
                  'Disable MFA'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Revoke All Other Sessions */}
      <Dialog open={revokeOthersOpen} onOpenChange={setRevokeOthersOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Revoke all other sessions?</DialogTitle>
            <DialogDescription>
              This signs out {otherSessionsCount} other active session
              {otherSessionsCount === 1 ? '' : 's'} immediately. Your current device will stay
              signed in.
            </DialogDescription>
          </DialogHeader>
          {revokeOthersMutation.isError && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs text-severity-critical"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {errorText(revokeOthersMutation.error, 'Failed to revoke other sessions.')}
              </span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRevokeOthersOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={revokeOthersMutation.isPending}
              onClick={() => revokeOthersMutation.mutate()}
            >
              {revokeOthersMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Revoking…
                </>
              ) : (
                'Revoke Others'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
