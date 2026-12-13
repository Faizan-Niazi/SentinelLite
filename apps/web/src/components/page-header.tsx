import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
      <div className="min-w-0">
        <h1 className="text-[15px] font-semibold leading-tight tracking-tight text-foreground">
          {title}
        </h1>
        {description && (
          <p className="mt-0.5 text-[12px] text-muted-foreground">{description}</p>
        )}
      </div>
      {children && (
        <div className="flex shrink-0 items-center gap-2">
          {children}
        </div>
      )}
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
    <button
      onClick={onClick}
      disabled={spinning}
      title="Refresh"
      aria-label="Refresh data"
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded border border-border bg-card px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:border-border/80 hover:bg-accent hover:text-foreground disabled:opacity-50',
      )}
    >
      <RefreshCw className={cn('h-3 w-3', spinning && 'animate-spin')} />
      Refresh
    </button>
  );
}
