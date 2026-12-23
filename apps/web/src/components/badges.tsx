import { ShieldAlert, ShieldCheck } from 'lucide-react';
import type { Severity, UserRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import { stringToHue } from '@/lib/format';

// Severity — crisp tinted semantic pill badge with 1px border.
const SEVERITY_STYLES: Record<Severity, string> = {
  LOW: 'bg-severity-low/10 border-severity-low/30 text-severity-low',
  MEDIUM: 'bg-severity-medium/10 border-severity-medium/30 text-severity-medium',
  HIGH: 'bg-severity-high/10 border-severity-high/30 text-severity-high',
  CRITICAL: 'bg-severity-critical/10 border-severity-critical/30 text-severity-critical',
};

const SEVERITY_DOT: Record<Severity, string> = {
  LOW: 'bg-severity-low',
  MEDIUM: 'bg-severity-medium',
  HIGH: 'bg-severity-high',
  CRITICAL: 'bg-severity-critical',
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1.5 rounded-full border px-2 font-mono text-[10px] font-semibold uppercase tracking-wider',
        SEVERITY_STYLES[severity],
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', SEVERITY_DOT[severity])} />
      {severity}
    </span>
  );
}

// Status — crisp tinted pill with 1px border and semantic status dot.
const STATUS_STYLES: Record<string, string> = {
  OPEN: 'bg-severity-high/10 border-severity-high/30 text-severity-high',
  ACKNOWLEDGED: 'bg-severity-medium/10 border-severity-medium/30 text-severity-medium',
  INVESTIGATING: 'bg-primary/10 border-primary/30 text-primary',
  CONTAINED: 'bg-primary/10 border-primary/30 text-primary',
  RESOLVED: 'bg-success/10 border-success/30 text-success',
  CLOSED: 'bg-muted border-border text-muted-foreground',
  FALSE_POSITIVE: 'bg-muted border-border text-muted-foreground',
};

const STATUS_DOT: Record<string, string> = {
  OPEN: 'bg-severity-high',
  ACKNOWLEDGED: 'bg-severity-medium',
  INVESTIGATING: 'bg-primary',
  CONTAINED: 'bg-primary',
  RESOLVED: 'bg-success',
  CLOSED: 'bg-muted-foreground',
  FALSE_POSITIVE: 'bg-muted-foreground',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1.5 rounded-full border px-2 font-mono text-[10px] font-medium uppercase tracking-wider',
        STATUS_STYLES[status] ?? 'bg-muted border-border text-muted-foreground',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          STATUS_DOT[status] ?? 'bg-muted-foreground',
        )}
      />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

// Application — deterministic theme-aware HSL tint via CSS variables in globals.css.
export function ApplicationBadge({ name, slug }: { name: string; slug: string }) {
  const hue = stringToHue(slug);
  return (
    <span
      className="app-badge inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium"
      style={{ '--app-hue': hue } as React.CSSProperties}
      title={slug}
    >
      <span className="app-badge-dot h-1.5 w-1.5 rounded-full" />
      {name}
    </span>
  );
}

// Role — RBAC tier badge for user profiles, sidebar footer, and IAM tables.
const ROLE_STYLES: Record<UserRole, string> = {
  ADMIN: 'bg-primary/10 border-primary/30 text-primary',
  ANALYST: 'bg-success/10 border-success/30 text-success',
  VIEWER: 'bg-muted border-border text-muted-foreground',
};

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center rounded-full border px-2 font-mono text-[10px] font-semibold uppercase tracking-wider',
        ROLE_STYLES[role] ?? ROLE_STYLES.VIEWER,
      )}
    >
      {role}
    </span>
  );
}

// MFA posture indicator badge.
export function MfaBadge({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-full border px-2 font-mono text-[10px] font-semibold uppercase tracking-wider',
        enabled
          ? 'border-success/30 bg-success/10 text-success'
          : 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium',
      )}
    >
      {enabled ? (
        <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden />
      ) : (
        <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden />
      )}
      {enabled ? 'MFA On' : 'MFA Off'}
    </span>
  );
}
