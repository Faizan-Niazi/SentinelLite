import { PrismaClient, UserRole } from '@prisma/client';
import { hashPassword } from '../src/auth/password.util';
import { generateApiKey, hashApiKey, keyPrefixOf } from '../src/auth/api-key.util';

const prisma = new PrismaClient();

async function upsertApplication(name: string, slug: string) {
  const existing = await prisma.application.findUnique({ where: { slug } });
  if (existing) return { id: existing.id, slug, apiKey: null };

  const apiKey = generateApiKey();
  const created = await prisma.application.create({
    data: {
      name,
      slug,
      apiKeyHash: hashApiKey(apiKey),
      keyPrefix: keyPrefixOf(apiKey),
    },
  });
  return { id: created.id, slug, apiKey };
}

async function upsertUser(email: string, password: string, role: UserRole) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  return prisma.user.create({
    data: {
      email,
      password: await hashPassword(password),
      role,
    },
  });
}

async function main() {
  const demoApp = await upsertApplication('Demo Web App', 'demo-web-app');
  const authApp = await upsertApplication('Auth Gateway', 'auth-gateway');

  const demoPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Sentinel@123';
  const admin = await upsertUser('admin@sentinellite.local', demoPassword, 'ADMIN');
  const analyst = await upsertUser('analyst@sentinellite.local', demoPassword, 'ANALYST');
  await upsertUser('viewer@sentinellite.local', demoPassword, 'VIEWER');

  const ruleCount = await prisma.detectionRule.count();
  if (ruleCount === 0) {
    await prisma.detectionRule.createMany({
      data: [
        {
          name: 'Brute Force Login Threshold',
          eventType: 'LOGIN_FAILED',
          threshold: 5,
          windowSeconds: 300,
          severity: 'HIGH',
          enabled: true,
          description: 'Triggers when 5+ failed logins occur from the same IP within 5 minutes.',
        },
        {
          name: 'Privilege Escalation Attempt',
          eventType: 'ROLE_CHANGED',
          threshold: 1,
          windowSeconds: 600,
          severity: 'CRITICAL',
          enabled: true,
          description: 'Triggers immediately when an account role is escalated.',
        },
        {
          name: 'Bulk Data Export',
          eventType: 'DATA_EXPORT',
          threshold: 3,
          windowSeconds: 300,
          severity: 'MEDIUM',
          enabled: true,
          description: 'Triggers when 3+ export events occur from the same IP in 5 minutes.',
        },
      ],
    });
  }

  const eventCount = await prisma.securityEvent.count();
  if (eventCount === 0) {
    const now = Date.now();
    const sampleEvent = await prisma.securityEvent.create({
      data: {
        applicationId: authApp.id,
        eventType: 'LOGIN_FAILED',
        severity: 'HIGH',
        email: 'root@demo.local',
        ipAddress: '185.220.101.42',
        endpoint: '/api/auth/login',
        method: 'POST',
        statusCode: 401,
        timestamp: new Date(now - 10 * 60_000),
      },
    });

    await prisma.securityEvent.createMany({
      data: [
        {
          applicationId: demoApp.id,
          eventType: 'LOGIN_SUCCESS',
          severity: 'LOW',
          email: 'ali@demo.local',
          ipAddress: '192.168.1.15',
          endpoint: '/api/auth/login',
          method: 'POST',
          statusCode: 200,
          timestamp: new Date(now - 45 * 60_000),
        },
        {
          applicationId: demoApp.id,
          eventType: 'DATA_EXPORT',
          severity: 'MEDIUM',
          email: 'sara@demo.local',
          ipAddress: '10.0.0.24',
          endpoint: '/api/reports/export',
          method: 'GET',
          statusCode: 200,
          timestamp: new Date(now - 20 * 60_000),
        },
      ],
    });

    const incident = await prisma.incident.create({
      data: {
        title: 'Suspected Brute Force on Auth Gateway',
        description: 'Multiple failed login attempts observed from 185.220.101.42.',
        status: 'INVESTIGATING',
        priority: 'HIGH',
        assignedTo: analyst.id,
      },
    });

    await prisma.alert.create({
      data: {
        title: 'Brute Force Login Threshold from 185.220.101.42',
        severity: 'HIGH',
        status: 'ACKNOWLEDGED',
        ruleId: 'brute-force',
        eventId: sampleEvent.id,
        incidentId: incident.id,
        description: 'Repeated failed authentication attempts detected.',
      },
    });

    await prisma.incidentComment.create({
      data: {
        incidentId: incident.id,
        author: analyst.email,
        body: 'Initial triage started; checking IP reputation and affected accounts.',
      },
    });

    await prisma.auditLog.create({
      data: {
        actorEmail: admin.email,
        action: 'SYSTEM_SEEDED',
        targetType: 'System',
        details: 'Initialized SentinelLite default users, rules, and sample telemetry.',
      },
    });
  }

  // eslint-disable-next-line no-console
  console.log(
    [
      'SentinelLite seed complete:',
      `  Demo Web App API Key : ${demoApp.apiKey ?? '(already exists)'}`,
      `  Auth Gateway API Key : ${authApp.apiKey ?? '(already exists)'}`,
      `  Admin   : admin@sentinellite.local / ${demoPassword}`,
      `  Analyst : analyst@sentinellite.local / ${demoPassword}`,
      `  Viewer  : viewer@sentinellite.local / ${demoPassword}`,
    ].join('\n'),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
