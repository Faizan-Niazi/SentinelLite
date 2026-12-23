'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Siren,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AlertDetail, AlertDisposition, Severity, UserSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/format';
import { SeverityBadge, StatusBadge, ApplicationBadge } from '@/components/badges';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

const HIGH_RISK_COUNTRIES = ['Russia', 'North Korea', 'Iran', 'Nigeria'];

const DISPOSITION_LABEL: Record<AlertDisposition, string> = {
  BENIGN: 'Benign',
  FALSE_POSITIVE: 'False Positive',
  TRUE_POSITIVE_NO_IMPACT: 'True Positive · No Impact',
  TRUE_POSITIVE: 'True Positive',
};

const DISPOSITIONS: { value: AlertDisposition; tone: string }[] = [
  {
    value: 'BENIGN',
    tone: 'border-success/40 bg-success/10 text-success',
  },
  {
    value: 'FALSE_POSITIVE',
    tone: 'border-border bg-muted text-foreground',
  },
  {
    value: 'TRUE_POSITIVE_NO_IMPACT',
    tone: 'border-severity-medium/40 bg-severity-medium/10 text-severity-medium',
  },
  {
    value: 'TRUE_POSITIVE',
    tone: 'border-severity-critical/40 bg-severity-critical/10 text-severity-critical',
  },
];

export default function AlertDetailPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const router = useRouter();
  const qc = useQueryClient();
  const [triageOpen, setTriageOpen] = useState(false);
  const [escalationOpen, setEscalationOpen] = useState(false);
  const [escalationTitle, setEscalationTitle] = useState('');
  const [escalationPriority, setEscalationPriority] = useState<Severity>('MEDIUM');
  const [comment, setComment] = useState('');

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });
  const canEdit = me?.role === 'ADMIN' || me?.role === 'ANALYST';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['alert', id],
    queryFn: () => api<AlertDetail>(`/alerts/${id}`),
  });

  const patch = useMutation({
    mutationFn: (body: { status?: string; disposition?: string }) =>
      api(`/alerts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alert', id] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['alerts-status-counts'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });
  const setStatus = (status: string) => patch.mutate({ status });
  const setDisposition = (disposition: string) => {
    const isFinal = data?.status === 'RESOLVED' || data?.status === 'FALSE_POSITIVE';
    patch.mutate(
      disposition === 'FALSE_POSITIVE' && !isFinal
        ? { disposition, status: 'FALSE_POSITIVE' }
        : { disposition },
    );
  };
  const busy = patch.isPending;

  const addComment = useMutation({
    mutationFn: (body: string) =>
      api(`/alerts/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setComment('');
      qc.invalidateQueries({ queryKey: ['alert', id] });
    },
  });

  const escalate = useMutation({
    mutationFn: () =>
      api('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: escalationTitle.trim() || data?.title || 'Escalated Alert',
          description: data?.description ?? undefined,
          priority: escalationPriority,
          alertIds: [id],
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alert', id] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      setEscalationOpen(false);
      router.push('/incidents');
    },
  });

  const openEscalation = () => {
    setEscalationTitle(data?.title ?? 'Escalated Alert');
    setEscalationPriority(data?.severity ?? 'MEDIUM');
    setEscalationOpen(true);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-lg" />
        <Skeleton className="h-36 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-lg lg:col-span-8" />
          <Skeleton className="h-72 rounded-lg lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="surface-tactical rounded-lg p-8 text-center">
        <p className="text-sm font-medium text-severity-critical">Alert not found.</p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/alerts">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Alerts
            </Link>
          </Button>
          <Button size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const ev = data.event;
  const meta: Record<string, unknown> = ev?.metadata ?? {};
  const reason = typeof meta.reason === 'string' ? meta.reason : undefined;
  const country = typeof meta.country === 'string' ? meta.country : undefined;
  const city = typeof meta.city === 'string' ? meta.city : undefined;
  const place = [city, country].filter(Boolean).join(', ');
  const flagged = meta.flagged === true || meta.malicious === true;
  const riskTags = buildRiskTags(data, country, flagged);
  const isFinalState = data.status === 'RESOLVED' || data.status === 'FALSE_POSITIVE';

  return (
    <div className="space-y-5">
      {/* Threat Briefing Hero Header */}
      <header className="surface-hero rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
              <Link href="/alerts" className="hover:text-foreground">
                Alerts
              </Link>
              <ChevronRight className="h-3 w-3" />
              <span>Threat Briefing &amp; Case Workspace</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-foreground">
              {data.title}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <SeverityBadge severity={data.severity} />
              <StatusBadge status={data.status} />
              {data.disposition && <DispositionBadge value={data.disposition} />}
              {data.ruleId && (
                <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {data.ruleId}
                </span>
              )}
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <Clock className="h-3.5 w-3.5" />
                {ev ? relativeTime(ev.timestamp) : relativeTime(data.createdAt)}
              </span>
            </div>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {!data.incidentId && (
                <Button variant="outline" onClick={openEscalation} disabled={escalate.isPending}>
                  <Siren className="h-4 w-4" />
                  {escalate.isPending ? 'Escalating…' : 'Escalate to Incident'}
                </Button>
              )}
              <Button onClick={() => setTriageOpen(true)}>
                <ClipboardCheck className="h-4 w-4" />
                Triage &amp; Notes
                {data.comments.length > 0 && (
                  <span className="ml-1 rounded bg-primary-foreground/20 px-1.5 font-mono text-[11px] tabular-nums">
                    {data.comments.length}
                  </span>
                )}
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Briefing Summary Card */}
      <div className="surface-tactical rounded-lg">
        <CardContent className="space-y-4 pt-5">
          <div>
            <SectionLabel>What happened</SectionLabel>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground">
              {summarize(data, place)}
            </p>
          </div>
          {riskTags.length > 0 && (
            <div>
              <SectionLabel>Risk indicators</SectionLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {riskTags.map((t) => (
                  <span
                    key={t.label}
                    className={cn(
                      'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium',
                      t.tone,
                    )}
                  >
                    {t.label}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div>
            <SectionLabel>Recommended response</SectionLabel>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Confirm with the affected operator whether this activity was authorized. If unauthorized, reset credentials, revoke active sessions, escalate to an incident, and record the final classification in Triage.
            </p>
          </div>
        </CardContent>
      </div>

      {/* Event facts + Activity timeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="surface-tactical rounded-lg lg:col-span-8">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
            <CardTitle className="font-display text-sm font-bold">
              Triggering Event Facts
            </CardTitle>
            {ev && (
              <Link
                href={`/events/${ev.id}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Open Timeline <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </CardHeader>
          <CardContent className="pt-4">
            {ev ? (
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Fact label="Event Type" value={ev.eventType} mono />
                <Fact label="Detected At" value={new Date(ev.timestamp).toLocaleString()} mono />
                <Fact label="Actor" value={ev.email ?? ev.userId} mono />
                <Fact
                  label="Application"
                  value={
                    ev.application ? (
                      <ApplicationBadge name={ev.application.name} slug={ev.application.slug} />
                    ) : undefined
                  }
                />
                <Fact
                  label="Source IP"
                  value={
                    ev.ipAddress ? (
                      <Link
                        href={`/events?q=${encodeURIComponent(ev.ipAddress)}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {ev.ipAddress}
                      </Link>
                    ) : undefined
                  }
                />
                <Fact label="Location" value={place || undefined} />
                <Fact
                  label="Endpoint"
                  value={ev.endpoint ? `${ev.method ?? ''} ${ev.endpoint}`.trim() : undefined}
                  mono
                />
                <Fact
                  label="HTTP Status"
                  value={ev.statusCode != null ? String(ev.statusCode) : undefined}
                  mono
                />
                <Fact label="Detection Rule" value={data.ruleId ?? undefined} mono />
                <Fact label="Reason" value={reason} />
                <Fact label="User Agent" value={ev.userAgent} className="sm:col-span-2" />
              </dl>
            ) : (
              <p className="py-6 text-sm text-muted-foreground">
                No triggering event is linked to this alert.
              </p>
            )}
          </CardContent>
        </div>

        <div className="space-y-4 lg:col-span-4">
          {data.incident && (
            <div className="surface-tactical rounded-lg">
              <CardHeader className="border-b border-border/60 pb-3">
                <CardTitle className="font-display text-sm font-bold">Linked Incident</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-4">
                <Link
                  href="/incidents"
                  className="flex items-start gap-2 text-sm font-medium text-foreground hover:text-primary"
                >
                  <Siren className="mt-0.5 h-4 w-4 shrink-0 text-severity-critical" />
                  <span>{data.incident.title}</span>
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={data.incident.priority} />
                  <StatusBadge status={data.incident.status} />
                </div>
              </CardContent>
            </div>
          )}

          <div className="surface-tactical rounded-lg">
            <CardHeader className="border-b border-border/60 pb-3">
              <CardTitle className="font-display text-sm font-bold">Activity Timeline</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="space-y-3.5 border-l border-border pl-4">
                {buildTimeline(data).map((t, i) => (
                  <div key={i} className="relative">
                    <span
                      className={cn(
                        'absolute -left-[21px] top-1.5 h-2 w-2 rounded-full',
                        t.active ? 'bg-success' : 'bg-muted-foreground',
                      )}
                    />
                    <div className="text-xs font-medium text-foreground">{t.text}</div>
                    {t.time && (
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {t.time}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </div>
        </div>
      </div>

      {/* Escalation Review modal */}
      <Dialog open={escalationOpen} onOpenChange={setEscalationOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Escalate to Incident</DialogTitle>
            <DialogDescription>
              Review the incident title and priority before opening a response case.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="escalation-title" className="text-xs font-medium text-muted-foreground">
                Incident title
              </label>
              <Input
                id="escalation-title"
                value={escalationTitle}
                onChange={(event) => setEscalationTitle(event.target.value.slice(0, 255))}
                maxLength={255}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="escalation-priority" className="text-xs font-medium text-muted-foreground">
                Priority
              </label>
              <select
                id="escalation-priority"
                value={escalationPriority}
                onChange={(event) => setEscalationPriority(event.target.value as Severity)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
            {escalate.isError && (
              <p role="alert" className="text-xs text-severity-critical">
                Failed to escalate alert to incident.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEscalationOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={escalate.isPending || escalationTitle.trim().length < 2}
                onClick={() => escalate.mutate()}
              >
                {escalate.isPending ? 'Creating…' : 'Create Incident'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Triage & Notes modal */}
      <Dialog open={triageOpen} onOpenChange={setTriageOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto p-4 sm:max-h-[85vh] sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-display">Triage &amp; Notes</DialogTitle>
            <DialogDescription>{data.title}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5">
            <SectionLabel>Status</SectionLabel>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={data.status} />
              {data.disposition && <DispositionBadge value={data.disposition} />}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy || data.status === 'ACKNOWLEDGED' || isFinalState}
                onClick={() => setStatus('ACKNOWLEDGED')}
              >
                {data.status === 'ACKNOWLEDGED' ? 'Acknowledged' : 'Acknowledge'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || isFinalState}
                onClick={() => setStatus('RESOLVED')}
              >
                {data.status === 'RESOLVED' ? 'Resolved' : 'Resolve'}
              </Button>
            </div>
            {isFinalState && (
              <p className="text-xs text-muted-foreground">
                This alert is in a final state ({data.status.replace(/_/g, ' ')}) and cannot be reopened.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <SectionLabel>Classification</SectionLabel>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DISPOSITIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  disabled={busy}
                  onClick={() => setDisposition(d.value)}
                  className={cn(
                    'flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50',
                    data.disposition === d.value ? d.tone : 'border-border hover:bg-accent',
                  )}
                >
                  {DISPOSITION_LABEL[d.value]}
                  {data.disposition === d.value && (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <SectionLabel>Analyst Notes</SectionLabel>
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-border bg-muted/20 p-2">
              {data.comments.length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted-foreground">No comments yet.</p>
              ) : (
                data.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded border border-border/60 bg-card px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] font-medium text-foreground">
                        {c.author}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-foreground">{c.body}</p>
                  </div>
                ))
              )}
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 4000))}
              placeholder="Add investigation findings or triage notes…"
              maxLength={4000}
              aria-label="Alert comment"
              className="min-h-[72px] w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
            <div className="text-right font-mono text-[10px] tabular-nums text-muted-foreground">
              {comment.length}/4000
            </div>
            <Button
              className="w-full"
              size="sm"
              disabled={!comment.trim() || addComment.isPending}
              onClick={() => addComment.mutate(comment.trim())}
            >
              {addComment.isPending ? 'Posting…' : 'Post comment'}
            </Button>
          </div>

          {patch.isSuccess && (
            <p role="status" className="text-xs text-success">
              Triage updated.
            </p>
          )}
          {patch.isError && (
            <p role="alert" className="text-xs text-severity-critical">
              Failed to update triage.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function summarize(data: AlertDetail, place: string): string {
  const ev = data.event;
  if (data.description) return data.description;
  if (ev) {
    return `A ${ev.eventType} event${ev.email ? ` for ${ev.email}` : ''}${
      ev.ipAddress ? ` from ${ev.ipAddress}` : ''
    }${place ? ` (${place})` : ''} matched the ${data.ruleId ?? 'detection'} rule.`;
  }
  return 'A detection rule matched recent event activity.';
}

function buildRiskTags(data: AlertDetail, country: string | undefined, flagged: boolean) {
  const tags: { label: string; tone: string }[] = [];
  const criticalTone = 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical';
  const mediumTone = 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium';
  if (flagged) tags.push({ label: 'Malicious IP', tone: criticalTone });
  if (data.event?.eventType === 'LOGIN_FAILED') {
    tags.push({ label: 'Failed logins', tone: criticalTone });
  }
  if (data.ruleId?.includes('brute')) {
    tags.push({ label: 'Brute force', tone: criticalTone });
  }
  if (data.ruleId?.includes('privilege')) {
    tags.push({ label: 'Privilege escalation', tone: mediumTone });
  }
  if (data.ruleId?.includes('export')) {
    tags.push({ label: 'Data exfiltration', tone: mediumTone });
  }
  if (data.ruleId?.includes('takeover') || data.ruleId?.includes('mfa')) {
    tags.push({ label: 'Account takeover risk', tone: criticalTone });
  }
  if (country && HIGH_RISK_COUNTRIES.includes(country)) {
    tags.push({ label: 'High-risk country', tone: mediumTone });
  }
  return tags;
}

function buildTimeline(data: AlertDetail) {
  const ev = data.event;
  const out: { text: string; time?: string; active: boolean }[] = [];
  if (ev) {
    out.push({
      text: `Event observed — ${ev.eventType}`,
      time: new Date(ev.timestamp).toLocaleString(),
      active: true,
    });
  }
  out.push({
    text: `Alert raised — ${data.title}`,
    time: new Date(data.createdAt).toLocaleString(),
    active: true,
  });
  out.push({ text: `Status: ${data.status.replace(/_/g, ' ')}`, active: true });
  if (data.disposition) {
    out.push({
      text: `Classified: ${DISPOSITION_LABEL[data.disposition]}`,
      active: true,
    });
  }
  if (data.incident) {
    out.push({ text: `Linked to incident: ${data.incident.title}`, active: false });
  }
  return out;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </div>
  );
}

function Fact({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  className?: string;
}) {
  if (value == null || value === '') return null;
  return (
    <div className={cn('rounded-md border border-border/60 bg-muted/25 p-3', className)}>
      <dt className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className={cn('mt-1 break-words text-sm text-foreground', mono && 'font-mono text-xs')}>
        {value}
      </dd>
    </div>
  );
}

function DispositionBadge({ value }: { value: AlertDisposition }) {
  return (
    <span className="inline-flex min-h-5 items-center rounded border border-primary/25 bg-primary/10 px-2 font-mono text-[10px] font-medium text-primary">
      {DISPOSITION_LABEL[value]}
    </span>
  );
}
