// Regression test for Audit Item QA-013: Rules | Input validation gaps
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateRuleDto } from './create-rule.dto';

function errorsFor(payload: unknown): string[] {
  const dto = plainToInstance(CreateRuleDto, payload);
  return validateSync(dto as object).map((e) => e.property);
}

describe('CreateRuleDto (Audit QA-013: Rule input & boundary validation)', () => {
  const valid = {
    name: 'Brute Force Login',
    eventType: 'LOGIN_FAILED',
    threshold: 5,
    windowSeconds: 300,
    severity: 'HIGH',
  };

  it('accepts a valid rule payload', () => {
    expect(errorsFor(valid)).toEqual([]);
  });

  it('rejects threshold below 1 or above 1000', () => {
    expect(errorsFor({ ...valid, threshold: 0 })).toContain('threshold');
    expect(errorsFor({ ...valid, threshold: 1001 })).toContain('threshold');
  });

  it('rejects windowSeconds below 10 or above 86400', () => {
    expect(errorsFor({ ...valid, windowSeconds: 9 })).toContain('windowSeconds');
    expect(errorsFor({ ...valid, windowSeconds: 86401 })).toContain(
      'windowSeconds',
    );
  });

  it('rejects invalid severity and missing required fields', () => {
    expect(errorsFor({ ...valid, severity: 'URGENT' })).toContain('severity');
    expect(errorsFor({ ...valid, name: '' })).toContain('name');
    expect(errorsFor({ ...valid, eventType: '' })).toContain('eventType');
  });
});
