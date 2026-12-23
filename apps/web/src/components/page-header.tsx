import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  eyebrow,
  description,
  children,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-2xs font-semibold uppercase tracking-widest text-primary">
            <span className="h-1.5 w-1.5 rounded-sm bg-primary" aria-hidden />
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-xl font-bold leading-tight tracking-tight text-foreground sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {children}
        </div>
      )}
      <span
        className="pointer-events-none absolute -bottom-px left-0 h-0.5 w-16 bg-primary"
        aria-hidden
      />
    </div>
  );
}

export function RefreshButton({
  onClick,
  spinning,
}: {
  onClick?: () => void;
  spinning?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={spinning}
      title="Refresh data"
      aria-label="Refresh data"
      className="h-8 bg-card font-mono text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
    >
      <RefreshCw className={cn('h-3.5 w-3.5', spinning && 'animate-spin')} />
      <span>Refresh</span>
    </Button>
  );
}
