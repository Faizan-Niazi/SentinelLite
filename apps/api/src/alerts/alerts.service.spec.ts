// Regression test for Audit Item: Alerts | Logic Flaw (Medium)
// AlertsService.findOne previously returned null (HTTP 200) for missing IDs.
import { NotFoundException } from '@nestjs/common';
import { AlertsService } from './alerts.service';

describe('AlertsService (Audit: Alert 404 handling)', () => {
  const mockPrisma = {
    alert: {
      findUnique: jest.fn(),
    },
  } as any;

  const mockAudit = { log: jest.fn() } as any;
  const service = new AlertsService(mockPrisma, mockAudit);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('throws NotFoundException when alert does not exist', async () => {
    mockPrisma.alert.findUnique.mockResolvedValue(null);
    await expect(service.findOne('nonexistent-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('returns the alert when it exists', async () => {
    const fakeAlert = { id: 'al_1', title: 'Brute Force', comments: [] };
    mockPrisma.alert.findUnique.mockResolvedValue(fakeAlert);
    await expect(service.findOne('al_1')).resolves.toEqual(fakeAlert);
  });
});
