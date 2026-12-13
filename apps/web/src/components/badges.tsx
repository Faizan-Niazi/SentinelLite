import type { Severity } from '@/lib/types';
import { cn } from '@/lib/utils';
import { appColor } from '@/lib/format';

// Severity — left border bar + mono label. No pill, no gradient.
const SEVERITY_STYLES: Record<Severity, string> = {
  LOW:      'border-l-severity-low      text-severity-low',
  MEDIUM:   'border-l-severity-medium   text-severity-medium',
  HIGH:     'border-l-severity-high     text-severity-high',
  CRITICAL: 'border-l-severity-critical text-severity-critical',
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center border-l-2 pl-1.5 pr-2 font-mono text-[10px] font-semibold uppercase tracking-widest',
        SEVERITY_STYLES[severity],
      )}
    >
      {severity}
    </span>
  );
}

// Status — plain mono text with a colored dot. No border box.
const STATUS_DOT: Record<string, string> = {
  OPEN:            'bg-severity-high',
  ACKNOWLEDGED:    'bg-severity-medium',
  INVESTIGATING:   'bg-primary',
  CONTAINED:       'bg-primary',
  RESOLVED:        'bg-emerald-500',
  CLOSED:          'bg-muted-foreground',
  FALSE_POSITIVE:  'bg-muted-foreground',
};

const STATUS_TEXT: Record<string, string> = {
  OPEN:            'text-severity-high',
  ACKNOWLEDGED:    'text-severity-medium',
  INVESTIGATING:   'text-primary',
  CONTAINED:       'text-primary',
  RESOLVED:        'text-emerald-700',
  CLOSED:          'text-muted-foreground',
  FALSE_POSITIVE:  'text-muted-foreground',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-widest', STATUS_TEXT[status] ?? 'text-muted-foreground')}>
      <span className={cn('h-1.5 w-1.5 rounded-full', STATUS_DOT[status] ?? 'bg-muted-foreground')} />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

// Application — deterministic hue, no border, left color bar
export function ApplicationBadge({ name, slug }: { name: string; slug: string }) {
  const c = appColor(slug);
  return (
    <span
      className="inline-flex h-5 items-center gap-1.5 pl-1.5 pr-2 text-[10px] font-medium"
      style={{ borderLeft: `2px solid ${c.dot}`, color: c.fg }}
      title={slug}
    >
      {name}
    </span>
  );
}
