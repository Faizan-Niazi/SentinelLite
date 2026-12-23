#!/usr/bin/env node
/**
 * SentinelLite Complete Attack & Rule Test Script
 *
 * ONE script that:
 *   1. Tests ALL 4 built-in detection rules (using fresh IPs/users per run so dedupe doesn't hide results).
 *   2. Tests ALL 18 remaining known event types in apps/api/src/events/event-types.ts.
 *   3. Automatically fetches & tests ALL enabled dynamic rules from GET /api/v1/rules (even custom events).
 *   4. Checks GET /api/v1/alerts afterwards and prints a clear PASS/SKIP summary of what actually triggered.
 *
 * Usage (just pass your real sk_live_... key from Dashboard -> Applications):
 *   SIEM_API_KEY=sk_live_xxx node scripts/simulate-attack.mjs
 *
 * Optional overrides:
 *   API_URL=http://localhost:4000/api/v1
 *   SIEM_APP_SLUG=attack-simulator
 *   SIEM_ADMIN_EMAIL=admin@sentinellite.local
 *   SIEM_ADMIN_PASSWORD=Sentinel@123
 *   SIM_COUNT=5                     # events per catalog event type
 *   --event=CUSTOM_EVENT --count=5  # test only one specific event
 */

const API_URL = (process.env.API_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
const APP_SLUG = process.env.SIEM_APP_SLUG || 'attack-simulator';

function getArg(name) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

const API_KEY = process.env.SIEM_API_KEY || getArg('api-key');
const ONLY_EVENT = getArg('event');
const CATALOG_COUNT = Math.max(1, Number(getArg('count') || process.env.SIM_COUNT || 5));

const ADMIN_EMAIL = process.env.SIEM_ADMIN_EMAIL || 'admin@sentinellite.local';
const ADMIN_PASSWORD = process.env.SIEM_ADMIN_PASSWORD || 'Sentinel@123';

if (!API_KEY) {
  console.error('Missing API key. Set SIEM_API_KEY=sk_live_... or pass --api-key=sk_live_...');
  process.exit(1);
}

// Fresh run tag so repeated runs use unique IPs/emails/userIds and aren't masked by OPEN alert dedupe
const RUN_NUM = Math.floor(Math.random() * 200) + 10;
const RUN_TAG = `${Date.now().toString(36).slice(-4)}${RUN_NUM}`;

// Remaining 18 catalog event types from apps/api/src/events/event-types.ts
// (LOGIN_SUCCESS, LOGIN_FAILED, ROLE_CHANGED are covered by built-in rules)
const CATALOG_SCENARIOS = [
  { event: 'LOGOUT', severity: 'LOW', endpoint: '/api/auth/logout', method: 'POST', statusCode: 200 },
  { event: 'PASSWORD_RESET', severity: 'MEDIUM', endpoint: '/api/auth/reset-password', method: 'POST', statusCode: 200 },
  { event: 'ACCOUNT_LOCKED', severity: 'HIGH', endpoint: '/api/auth/login', method: 'POST', statusCode: 423 },
  { event: 'MFA_SUCCESS', severity: 'LOW', endpoint: '/api/auth/mfa/verify', method: 'POST', statusCode: 200 },
  { event: 'MFA_FAILED', severity: 'HIGH', endpoint: '/api/auth/mfa/verify', method: 'POST', statusCode: 401 },
  { event: 'USER_CREATED', severity: 'LOW', endpoint: '/api/users', method: 'POST', statusCode: 201 },
  { event: 'USER_UPDATED', severity: 'LOW', endpoint: '/api/users/u-1', method: 'PATCH', statusCode: 200 },
  { event: 'USER_DELETED', severity: 'HIGH', endpoint: '/api/users/u-1', method: 'DELETE', statusCode: 200 },
  { event: 'BOOKING_CREATED', severity: 'LOW', endpoint: '/api/bookings', method: 'POST', statusCode: 201 },
  { event: 'BOOKING_UPDATED', severity: 'LOW', endpoint: '/api/bookings/b-1', method: 'PATCH', statusCode: 200 },
  { event: 'BOOKING_CANCELLED', severity: 'MEDIUM', endpoint: '/api/bookings/b-1', method: 'DELETE', statusCode: 200 },
  { event: 'PAYMENT_SUCCESS', severity: 'LOW', endpoint: '/api/payments', method: 'POST', statusCode: 200 },
  { event: 'PAYMENT_FAILED', severity: 'MEDIUM', endpoint: '/api/payments', method: 'POST', statusCode: 402 },
  { event: 'RATE_LIMIT_TRIGGERED', severity: 'MEDIUM', endpoint: '/api/v1/resource', method: 'GET', statusCode: 429 },
  { event: 'INVALID_TOKEN', severity: 'HIGH', endpoint: '/api/v1/protected', method: 'GET', statusCode: 401 },
  { event: 'ACCESS_DENIED', severity: 'HIGH', endpoint: '/api/admin/settings', method: 'GET', statusCode: 403 },
  { event: 'SUSPICIOUS_REQUEST', severity: 'HIGH', endpoint: "/api/items?id=1' OR '1'='1", method: 'GET', statusCode: 400 },
  { event: 'SERVER_ERROR', severity: 'HIGH', endpoint: '/api/checkout', method: 'POST', statusCode: 500 },
];

let totalSent = 0;

async function sendLog(payload) {
  const res = await fetch(`${API_URL}/logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      application: APP_SLUG,
      ...payload,
      timestamp: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
  totalSent++;
}

async function getAdminToken() {
  if (process.env.SIEM_ADMIN_TOKEN) return process.env.SIEM_ADMIN_TOKEN;
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.token || null;
}

async function fetchAlerts(token) {
  const res = await fetch(`${API_URL}/alerts?page=1&pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.items) ? data.items : [];
}

async function fetchEnabledRules(token) {
  const res = await fetch(`${API_URL}/rules`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const rules = await res.json();
  return Array.isArray(rules) ? rules.filter((r) => r.enabled) : [];
}

async function runBuiltInScenarios() {
  const bruteForceIp = `185.220.101.${RUN_NUM}`;
  const expected = [];

  console.log('\n[1/3] Testing all 4 built-in detection rules...');

  // Baseline normal traffic
  await sendLog({
    event: 'LOGIN_SUCCESS',
    severity: 'LOW',
    userId: `usr-ali-${RUN_TAG}`,
    email: `ali-${RUN_TAG}@demo.local`,
    ip: `192.168.1.${RUN_NUM}`,
    endpoint: '/api/auth/login',
    method: 'POST',
    statusCode: 200,
  });
  console.log(`  • Baseline: LOGIN_SUCCESS (1 event, ip=192.168.1.${RUN_NUM})`);

  // Built-in 1: auth.brute_force
  for (let i = 1; i <= 6; i++) {
    await sendLog({
      event: 'LOGIN_FAILED',
      severity: 'HIGH',
      userId: `usr-bf-${RUN_TAG}`,
      email: `admin-${RUN_TAG}@demo.local`,
      ip: bruteForceIp,
      endpoint: '/api/auth/login',
      method: 'POST',
      statusCode: 401,
      metadata: { attempt: i },
    });
  }
  console.log(`  • auth.brute_force: LOGIN_FAILED (6 events, ip=${bruteForceIp})`);
  expected.push({ ruleId: 'auth.brute_force', label: 'Brute Force (6x LOGIN_FAILED)' });

  // Built-in 2: auth.brute_force_success (same IP, immediately after 6 failures)
  await sendLog({
    event: 'LOGIN_SUCCESS',
    severity: 'CRITICAL',
    userId: `usr-bf-${RUN_TAG}`,
    email: `admin-${RUN_TAG}@demo.local`,
    ip: bruteForceIp,
    endpoint: '/api/auth/login',
    method: 'POST',
    statusCode: 200,
    metadata: { note: 'login after brute force' },
  });
  console.log(`  • auth.brute_force_success: LOGIN_SUCCESS after failures (1 event, ip=${bruteForceIp})`);
  expected.push({ ruleId: 'auth.brute_force_success', label: 'Brute Force Success (LOGIN_SUCCESS after 6 fails)' });

  // Built-in 3: authz.privilege_escalation (metadata.to === 'admin')
  await sendLog({
    event: 'ROLE_CHANGED',
    severity: 'HIGH',
    userId: `usr-priv-${RUN_TAG}`,
    email: `priv-${RUN_TAG}@demo.local`,
    ip: `45.155.205.${RUN_NUM}`,
    endpoint: '/api/users/role',
    method: 'PATCH',
    statusCode: 200,
    metadata: { from: 'user', to: 'admin', targetUser: `priv-${RUN_TAG}@demo.local` },
  });
  console.log(`  • authz.privilege_escalation: ROLE_CHANGED to admin (1 event, ip=45.155.205.${RUN_NUM})`);
  expected.push({ ruleId: 'authz.privilege_escalation', label: 'Privilege Escalation (ROLE_CHANGED -> admin)' });

  // Built-in 4: data.mass_export (5x from same user/email)
  for (let i = 1; i <= 5; i++) {
    await sendLog({
      event: 'DATA_EXPORT',
      severity: 'HIGH',
      userId: `usr-export-${RUN_TAG}`,
      email: `sara-${RUN_TAG}@demo.local`,
      ip: `103.21.244.${RUN_NUM}`,
      endpoint: '/api/customers/export',
      method: 'GET',
      statusCode: 200,
      metadata: { rows: 5000 * i, batch: i },
    });
  }
  console.log(`  • data.mass_export: DATA_EXPORT (5 events, ip=103.21.244.${RUN_NUM})`);
  expected.push({ ruleId: 'data.mass_export', label: 'Mass Export (5x DATA_EXPORT)' });

  return expected;
}

async function runCatalogScenarios() {
  console.log(`\n[2/3] Testing all ${CATALOG_SCENARIOS.length} remaining catalog event types (${CATALOG_COUNT} each)...`);
  for (let idx = 0; idx < CATALOG_SCENARIOS.length; idx++) {
    const s = CATALOG_SCENARIOS[idx];
    const ip = `203.0.113.${((idx + RUN_NUM) % 240) + 1}`;
    for (let i = 1; i <= CATALOG_COUNT; i++) {
      await sendLog({
        event: s.event,
        severity: s.severity,
        userId: `usr-cat-${idx}-${RUN_TAG}`,
        email: `sim-${s.event.toLowerCase()}-${RUN_TAG}@demo.local`,
        ip,
        endpoint: s.endpoint,
        method: s.method,
        statusCode: s.statusCode,
        metadata: { source: 'catalog-simulation', attempt: i },
      });
    }
    console.log(`  • ${s.event} (${CATALOG_COUNT}x, severity=${s.severity}, ip=${ip})`);
  }
}

async function runDynamicRules(rules) {
  const expected = [];
  if (rules.length === 0) {
    console.log('\n[3/3] No enabled dynamic admin rules in DB.');
    return expected;
  }

  console.log(`\n[3/3] Testing ${rules.length} enabled dynamic admin rule(s) from DB...`);
  for (let idx = 0; idx < rules.length; idx++) {
    const rule = rules[idx];
    const ip = `198.51.100.${((idx + RUN_NUM) % 240) + 1}`;
    const count = Math.max(1, Number(rule.threshold) || 1);

    for (let i = 1; i <= count; i++) {
      const metadata =
        rule.eventType === 'ROLE_CHANGED'
          ? { from: 'user', to: 'admin', targetUser: `rule-${RUN_TAG}@demo.local`, rule: rule.name, attempt: i }
          : { source: 'dynamic-rule-test', ruleId: rule.id, ruleName: rule.name, attempt: i };

      await sendLog({
        event: rule.eventType,
        severity: rule.severity || 'HIGH',
        userId: `usr-rule-${idx}-${RUN_TAG}`,
        email: `rule-${idx}-${RUN_TAG}@demo.local`,
        ip,
        endpoint: `/api/sim/${rule.eventType.toLowerCase()}`,
        method: 'POST',
        statusCode: rule.severity === 'LOW' ? 200 : 403,
        metadata,
      });
    }
    console.log(`  • "${rule.name}" -> ${rule.eventType} (${count}x, ip=${ip})`);
    expected.push({ ruleId: `rule:${rule.id}`, label: `Dynamic: ${rule.name} (${rule.eventType})` });
  }
  return expected;
}

function printVerificationReport(expected, newAlerts) {
  console.log('\n====================================================');
  console.log(`SIMULATION REPORT (run=${RUN_TAG}, events sent=${totalSent})`);
  console.log('====================================================');

  const triggeredIds = new Set(newAlerts.map((a) => a.ruleId));

  for (const item of expected) {
    const ok = triggeredIds.has(item.ruleId);
    console.log(`${ok ? '✅ PASS' : '❌ MISS'} | ${item.label} [${item.ruleId}]`);
  }

  console.log(`\nNew alerts created during this run: ${newAlerts.length}`);
  for (const a of newAlerts) {
    console.log(`  • [${a.severity}] ${a.title} (${a.ruleId || 'no-rule'})`);
  }
  console.log('====================================================\n');
}

async function runSingleEvent(eventType, count) {
  const ip = `198.51.100.${RUN_NUM}`;
  console.log(`Sending ${count} event(s) for "${eventType}" (ip=${ip})...`);
  const metadata =
    eventType === 'ROLE_CHANGED'
      ? { from: 'user', to: 'admin', targetUser: `custom-${RUN_TAG}@demo.local` }
      : { source: 'custom-event-simulation' };

  for (let i = 1; i <= count; i++) {
    await sendLog({
      event: eventType,
      severity: 'HIGH',
      userId: `usr-custom-${RUN_TAG}`,
      email: `custom-${RUN_TAG}@demo.local`,
      ip,
      endpoint: `/api/sim/${eventType.toLowerCase()}`,
      method: 'POST',
      statusCode: 403,
      metadata: { ...metadata, attempt: i },
    });
  }
  console.log(`Sent ${totalSent} "${eventType}" event(s).`);
}

async function main() {
  console.log(`Target: ${API_URL}/logs | app=${APP_SLUG} | run=${RUN_TAG}`);

  const token = await getAdminToken();
  const beforeAlerts = token ? await fetchAlerts(token) : [];
  const beforeIds = new Set(beforeAlerts.map((a) => a.id));

  if (ONLY_EVENT) {
    await runSingleEvent(ONLY_EVENT, CATALOG_COUNT);
    if (token) {
      const afterAlerts = await fetchAlerts(token);
      const newAlerts = afterAlerts.filter((a) => !beforeIds.has(a.id));
      console.log(`New alerts created: ${newAlerts.length}`);
      for (const a of newAlerts) {
        console.log(`  • [${a.severity}] ${a.title} (${a.ruleId || 'no-rule'})`);
      }
    }
    return;
  }

  const expectedBuiltIn = await runBuiltInScenarios();
  await runCatalogScenarios();

  let expectedDynamic = [];
  if (token) {
    const enabledRules = await fetchEnabledRules(token);
    expectedDynamic = await runDynamicRules(enabledRules);

    const afterAlerts = await fetchAlerts(token);
    const newAlerts = afterAlerts.filter((a) => !beforeIds.has(a.id));
    printVerificationReport([...expectedBuiltIn, ...expectedDynamic], newAlerts);
  } else {
    console.log(`\nDone! Sent ${totalSent} events (built-in + catalog).`);
    console.log('Note: Admin login failed, so dynamic DB rules & alert PASS/MISS report were skipped.');
    console.log('Pass SIEM_ADMIN_EMAIL & SIEM_ADMIN_PASSWORD if you changed the default admin password.');
  }
}

main().catch((err) => {
  console.error('Simulation failed:', err.message);
  process.exit(1);
});
