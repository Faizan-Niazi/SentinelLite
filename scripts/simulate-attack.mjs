#!/usr/bin/env node
/**
 * SentinelLite Fake Log Generator (for live demo / viva)
 * Usage:
 *   SIEM_API_KEY=sk_live_xxx node scripts/simulate-attack.mjs
 *   API_URL=http://localhost:4000/api/v1 SIEM_API_KEY=sk_live_xxx node scripts/simulate-attack.mjs
 */

const API_URL = (process.env.API_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
const API_KEY =
  process.env.SIEM_API_KEY ||
  process.argv.find((a) => a.startsWith('--api-key='))?.split('=')[1];

if (!API_KEY) {
  console.error('Missing API key. Set SIEM_API_KEY=... or pass --api-key=...');
  process.exit(1);
}

async function sendLog(payload) {
  const res = await fetch(`${API_URL}/logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      application: process.env.SIEM_APP_SLUG || 'attack-simulator',
      ...payload,
      timestamp: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
  console.log(`[SENT] ${payload.event} | ip=${payload.ip} | severity=${payload.severity}`);
}

async function main() {
  console.log(`Sending simulated logs to ${API_URL}/logs ...`);

  // 1. Normal traffic
  await sendLog({
    event: 'LOGIN_SUCCESS',
    severity: 'LOW',
    email: 'ali@demo.local',
    ip: '192.168.1.25',
    endpoint: '/api/auth/login',
    method: 'POST',
    statusCode: 200,
  });

  // 2. Brute-force attack simulation (6 failed logins from same IP)
  for (let i = 1; i <= 6; i++) {
    await sendLog({
      event: 'LOGIN_FAILED',
      severity: 'HIGH',
      email: 'admin@demo.local',
      ip: '185.220.101.42',
      endpoint: '/api/auth/login',
      method: 'POST',
      statusCode: 401,
      metadata: { attempt: i },
    });
  }

  // 3. Privilege escalation simulation
  await sendLog({
    event: 'ROLE_CHANGED',
    severity: 'CRITICAL',
    email: 'compromised@demo.local',
    ip: '45.155.205.99',
    endpoint: '/api/users/role',
    method: 'PATCH',
    statusCode: 200,
    metadata: { oldRole: 'USER', newRole: 'ADMIN' },
  });

  // 4. Bulk data export simulation
  for (let i = 1; i <= 3; i++) {
    await sendLog({
      event: 'DATA_EXPORT',
      severity: 'MEDIUM',
      email: 'sara@demo.local',
      ip: '103.21.244.8',
      endpoint: '/api/customers/export',
      method: 'GET',
      statusCode: 200,
      metadata: { rows: 5000 * i },
    });
  }

  console.log('\nSimulation complete! Check Alerts & Events in SentinelLite.');
}

main().catch((err) => {
  console.error('Simulation failed:', err.message);
  process.exit(1);
});
