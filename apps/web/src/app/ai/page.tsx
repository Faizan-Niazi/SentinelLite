'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Bot,
  KeyRound,
  Lock,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Severity, UserSummary } from '@/lib/types';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge } from '@/components/badges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type AiMode = 'COPILOT' | 'SEMI_AUTO' | 'AUTONOMOUS';
type AiPrivacyMode = 'TOKENIZED_CLOUD' | 'LOCAL_ONLY';

interface AiConfigView {
  mode: AiMode;
  privacyMode: AiPrivacyMode;
  model: string;
  autoBlockTtlMinutes: number;
  confidenceThreshold: number;
  hasApiKey: boolean;
  apiKeySource: 'VAULT_DB' | 'ENV' | 'NONE';
  updatedBy: string | null;
}

interface BlockedIpRow {
  id: string;
  ipAddress: string;
  reason: string;
  source: 'MANUAL' | 'AI_SOAR';
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
}

interface PrivacyStats {
  actorsTokenized: number;
  ipsTokenized: number;
  secretsStripped: number;
}

interface AiAskResponse {
  engine: 'GEMINI' | 'LOCAL_FALLBACK';
  privacyMode: AiPrivacyMode;
  privacyStats: PrivacyStats;
  sanitizedPreview: unknown;
  autoActionTaken: string | null;
  summary: string;
  confidence: number;
  mitreTactics: string[];
  recommendations: string[];
  suggestedAction?: { type: 'BLOCK_IP' | 'NONE'; ip?: string; reason?: string };
}

interface GeneratedRuleResponse {
  engine: 'GEMINI' | 'LOCAL_FALLBACK';
  privacyStats: PrivacyStats;
  rule: {
    name: string;
    eventType: string;
    threshold: number;
    windowSeconds: number;
    severity: Severity;
    description: string;
  };
}

export default function SentinelAiPage() {
  const qc = useQueryClient();
  const [question, setQuestion] = useState('What is the highest priority threat right now and what should I contain first?');
  const [rulePrompt, setRulePrompt] = useState('Trigger a critical alert if 4 MFA failures happen within 2 minutes');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [blockIpInput, setBlockIpInput] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [showSanitized, setShowSanitized] = useState(false);

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api<UserSummary>('/auth/me') });
  const isAdmin = me?.role === 'ADMIN';
  const canEdit = me?.role === 'ADMIN' || me?.role === 'ANALYST';

  const { data: config, isLoading: cfgLoading, isFetching, refetch } = useQuery({
    queryKey: ['ai-config'],
    queryFn: () => api<AiConfigView>('/ai/config'),
  });

  const { data: blockedIps = [] } = useQuery({
    queryKey: ['ai-blocked-ips'],
    queryFn: () => api<BlockedIpRow[]>('/ai/blocked-ips'),
  });

  const updateConfig = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<AiConfigView>('/ai/config', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      setApiKeyInput('');
      qc.invalidateQueries({ queryKey: ['ai-config'] });
    },
  });

  const askAi = useMutation({
    mutationFn: (q: string) => api<AiAskResponse>('/ai/ask', { method: 'POST', body: JSON.stringify({ question: q }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-blocked-ips'] }),
  });

  const genRule = useMutation({
    mutationFn: (p: string) => {
      deployRule.reset();
      return api<GeneratedRuleResponse>('/ai/rules/generate', { method: 'POST', body: JSON.stringify({ prompt: p }) });
    },
  });

  const deployRule = useMutation({
    mutationFn: (rule: GeneratedRuleResponse['rule']) =>
      api('/rules', { method: 'POST', body: JSON.stringify(rule) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rules'] });
    },
  });

  const blockIp = useMutation({
    mutationFn: (body: { ipAddress: string; reason: string }) =>
      api('/ai/blocked-ips', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      setBlockIpInput('');
      setBlockReason('');
      qc.invalidateQueries({ queryKey: ['ai-blocked-ips'] });
    },
  });

  const unblockIp = useMutation({
    mutationFn: (id: string) => api(`/ai/blocked-ips/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai-blocked-ips'] }),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI COPILOT & SOAR"
        title="Sentinel AI Command"
        description="Zero-trust reversible pseudonymization, Gemini threat analysis, NL rule generation, and autonomous IP containment."
      >
        <RefreshButton spinning={isFetching} onClick={() => { void refetch(); void qc.invalidateQueries({ queryKey: ['ai-blocked-ips'] }); }} />
      </PageHeader>

      {/* Top Privacy & Autonomy Control Banner */}
      <div className="surface-hero rounded-lg p-5">
        {cfgLoading || !config ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              <div className="flex items-center gap-2 font-mono text-2xs font-semibold uppercase tracking-widest text-primary">
                <Lock className="h-3.5 w-3.5" aria-hidden />
                Privacy Engine
              </div>
              <div className="flex flex-wrap gap-2">
                {(['TOKENIZED_CLOUD', 'LOCAL_ONLY'] as AiPrivacyMode[]).map((pm) => (
                  <Button
                    key={pm}
                    size="sm"
                    variant={config.privacyMode === pm ? 'default' : 'outline'}
                    disabled={!isAdmin || updateConfig.isPending}
                    onClick={() => updateConfig.mutate({ privacyMode: pm })}
                    className="h-8 text-xs"
                  >
                    {pm === 'TOKENIZED_CLOUD' ? 'Tokenized Gemini' : 'Strict Local Only'}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Replaces emails &amp; IPs with reversible tokens (<code>ACTOR_01</code>, <code>EXT_IP_01</code>) and strips secrets before cloud calls.
              </p>
            </div>

            <div className="space-y-2 lg:col-span-4">
              <div className="flex items-center gap-2 font-mono text-2xs font-semibold uppercase tracking-widest text-primary">
                <Bot className="h-3.5 w-3.5" aria-hidden />
                SOAR Autonomy Mode
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['COPILOT', 'SEMI_AUTO', 'AUTONOMOUS'] as AiMode[]).map((m) => (
                  <Button
                    key={m}
                    size="sm"
                    variant={config.mode === m ? 'default' : 'outline'}
                    disabled={!isAdmin || updateConfig.isPending}
                    onClick={() => updateConfig.mutate({ mode: m })}
                    className="h-8 text-xs"
                  >
                    {m === 'COPILOT' ? 'Copilot' : m === 'SEMI_AUTO' ? 'Semi-Auto' : 'Autonomous'}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Auto-block threshold: <span className="font-mono font-semibold text-foreground">{config.confidenceThreshold}%</span> · TTL: <span className="font-mono font-semibold text-foreground">{config.autoBlockTtlMinutes}m</span>
              </p>
            </div>

            <div className="space-y-2 lg:col-span-4">
              <div className="flex items-center justify-between gap-2 font-mono text-2xs font-semibold uppercase tracking-widest text-primary">
                <span className="flex items-center gap-2">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden />
                  Gemini API Key Vault
                </span>
                <span className="rounded border border-border bg-card px-1.5 py-0.5 text-2xs text-muted-foreground">
                  {config.hasApiKey ? `ACTIVE (${config.apiKeySource})` : 'FALLBACK ENGINE'}
                </span>
              </div>
              {isAdmin ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <Input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder="Paste GEMINI_API_KEY (stored AES-256-GCM)"
                      className="h-8 font-mono text-xs"
                    />
                    <Button
                      size="sm"
                      className="h-8 shrink-0 text-xs"
                      disabled={!apiKeyInput.trim() || updateConfig.isPending}
                      onClick={() => updateConfig.mutate({ geminiApiKey: apiKeyInput.trim() })}
                    >
                      Save
                    </Button>
                  </div>
                  {config.apiKeySource === 'VAULT_DB' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-2xs text-muted-foreground hover:text-severity-critical"
                      disabled={updateConfig.isPending}
                      onClick={() => updateConfig.mutate({ clearApiKey: true })}
                    >
                      Clear saved key
                    </Button>
                  )}
                  {updateConfig.isError && (
                    <p role="alert" className="text-2xs text-severity-critical">
                      {updateConfig.error instanceof Error ? updateConfig.error.message : 'Failed to update AI config.'}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Managed by ADMIN. Keys are AES-256-GCM encrypted in PostgreSQL and never exposed to the browser.</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Bento Grid: Ask AI + NL Rule Builder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Ask Sentinel AI */}
        <Card className="surface-tactical lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden />
              Ask Sentinel AI Copilot
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about active threats, hostile IPs, or containment priorities…"
                className="h-9 text-xs"
              />
              <Button
                className="h-9 shrink-0 gap-1.5 text-xs"
                disabled={!question.trim() || askAi.isPending}
                onClick={() => askAi.mutate(question)}
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
                {askAi.isPending ? 'Analyzing…' : 'Analyze'}
              </Button>
            </div>

            {askAi.isError && (
              <p role="alert" className="rounded border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical">
                {askAi.error instanceof Error ? askAi.error.message : 'AI analysis failed.'}
              </p>
            )}

            {askAi.data && (
              <div className="space-y-3 rounded-md border border-border bg-muted/40 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-2xs font-semibold text-primary">
                    {askAi.data.engine === 'GEMINI' ? 'GEMINI LIVE' : 'LOCAL HEURISTIC'}
                  </span>
                  <span className="rounded border border-border bg-card px-2 py-0.5 font-mono text-2xs tabular-nums text-muted-foreground">
                    Confidence {askAi.data.confidence}%
                  </span>
                  <span className="inline-flex items-center gap-1 rounded border border-success/30 bg-success/10 px-2 py-0.5 font-mono text-2xs text-success">
                    <ShieldCheck className="h-3 w-3" aria-hidden />
                    {askAi.data.privacyStats.actorsTokenized} actors · {askAi.data.privacyStats.ipsTokenized} IPs tokenized · {askAi.data.privacyStats.secretsStripped} secrets stripped
                  </span>
                </div>

                {askAi.data.autoActionTaken && (
                  <div className="rounded border border-severity-high/40 bg-severity-high/10 px-3 py-2 font-mono text-xs text-severity-high">
                    AUTONOMOUS SOAR: {askAi.data.autoActionTaken}
                  </div>
                )}

                <p className="text-sm leading-relaxed text-foreground">{askAi.data.summary}</p>

                {askAi.data.mitreTactics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {askAi.data.mitreTactics.map((t) => (
                      <span key={t} className="rounded border border-border bg-card px-2 py-0.5 font-mono text-2xs text-muted-foreground">
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                <ul className="space-y-1 text-xs text-muted-foreground">
                  {askAi.data.recommendations.map((rec) => (
                    <li key={rec} className="flex gap-2">
                      <span className="text-primary">•</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {canEdit && askAi.data.suggestedAction?.type === 'BLOCK_IP' && askAi.data.suggestedAction.ip && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1.5 border-severity-critical/40 text-xs text-severity-critical hover:bg-severity-critical/10"
                      disabled={blockIp.isPending}
                      onClick={() =>
                        blockIp.mutate({
                          ipAddress: askAi.data.suggestedAction?.ip ?? '',
                          reason: askAi.data.suggestedAction?.reason ?? 'Flagged by Sentinel AI',
                        })
                      }
                    >
                      <Ban className="h-3 w-3" aria-hidden />
                      Block {askAi.data.suggestedAction.ip}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs text-muted-foreground"
                    onClick={() => setShowSanitized((v) => !v)}
                  >
                    {showSanitized ? 'Hide' : 'Inspect'} Sanitized Payload
                  </Button>
                </div>

                {showSanitized && (
                  <pre className="max-h-56 overflow-auto rounded border border-border bg-card p-3 font-mono text-2xs text-muted-foreground">
                    {JSON.stringify(askAi.data.sanitizedPreview, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Natural-Language Detection Rule Builder */}
        <Card className="surface-tactical lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <ShieldAlert className="h-4 w-4 text-primary" aria-hidden />
              NL Rule Generator
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <textarea
              value={rulePrompt}
              onChange={(e) => setRulePrompt(e.target.value)}
              rows={3}
              placeholder="Describe a rule in plain English…"
              className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-xs focus:border-ring focus:outline-none"
            />
            <Button
              className="h-9 w-full gap-1.5 text-xs"
              disabled={!canEdit || !rulePrompt.trim() || genRule.isPending}
              onClick={() => genRule.mutate(rulePrompt)}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {genRule.isPending ? 'Generating…' : 'Generate Detection Rule'}
            </Button>

            {genRule.isError && (
              <p role="alert" className="rounded border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical">
                {genRule.error instanceof Error ? genRule.error.message : 'Rule generation failed.'}
              </p>
            )}

            {genRule.data && (
              <div className="space-y-3 rounded-md border border-border bg-muted/40 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-foreground">{genRule.data.rule.name}</span>
                  <SeverityBadge severity={genRule.data.rule.severity} />
                </div>
                <div className="flex flex-wrap gap-1.5 font-mono text-2xs">
                  <span className="rounded border border-border bg-card px-2 py-0.5 text-foreground">{genRule.data.rule.eventType}</span>
                  <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-primary">≥ {genRule.data.rule.threshold} hits</span>
                  <span className="rounded border border-border bg-card px-2 py-0.5 text-muted-foreground">within {genRule.data.rule.windowSeconds}s</span>
                </div>
                <p className="text-xs text-muted-foreground">{genRule.data.rule.description}</p>
                {isAdmin && (
                  <div className="space-y-1.5">
                    <Button
                      size="sm"
                      className="h-8 w-full gap-1.5 text-xs"
                      disabled={deployRule.isPending || deployRule.isSuccess}
                      onClick={() => deployRule.mutate(genRule.data.rule)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                      {deployRule.isSuccess ? 'Deployed to Rules Engine' : deployRule.isPending ? 'Deploying…' : 'Deploy Dynamic Rule'}
                    </Button>
                    {deployRule.isError && (
                      <p role="alert" className="text-2xs text-severity-critical">
                        {deployRule.error instanceof Error ? deployRule.error.message : 'Failed to deploy rule.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SOAR Blocked IP Firewall Table */}
      <Card className="surface-tactical">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between font-display text-base">
            <span className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-severity-critical" aria-hidden />
              SOAR Active Blocklist
            </span>
            <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">
              {blockedIps.length} active
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Input
                value={blockIpInput}
                onChange={(e) => setBlockIpInput(e.target.value)}
                placeholder="IP e.g. 185.220.101.42"
                className="h-8 max-w-xs font-mono text-xs"
              />
              <Input
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Reason for block…"
                className="h-8 flex-1 text-xs"
              />
              <Button
                size="sm"
                className="h-8 text-xs"
                disabled={!blockIpInput.trim() || blockIp.isPending}
                onClick={() => blockIp.mutate({ ipAddress: blockIpInput.trim(), reason: blockReason.trim() || 'Manual block' })}
              >
                Block IP
              </Button>
            </div>
          )}

          {blockIp.isError && (
            <p role="alert" className="rounded border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical">
              {blockIp.error instanceof Error ? blockIp.error.message : 'Failed to block IP.'}
            </p>
          )}
          {unblockIp.isError && (
            <p role="alert" className="rounded border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical">
              {unblockIp.error instanceof Error ? unblockIp.error.message : 'Failed to unblock IP.'}
            </p>
          )}

          {blockedIps.length === 0 ? (
            <div className="rounded border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
              No IPs currently blocked by Sentinel SOAR.
            </div>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {blockedIps.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">{row.ipAddress}</span>
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-2xs text-muted-foreground">
                        {row.source}
                      </span>
                    </div>
                    <p className="truncate text-muted-foreground">{row.reason}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-2xs text-muted-foreground">
                      {row.expiresAt ? `Expires ${new Date(row.expiresAt).toLocaleTimeString()}` : 'Permanent'}
                    </span>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => unblockIp.mutate(row.id)}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden />
                        Unblock
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
