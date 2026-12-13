// Regression test for Audit Item: Applications | Input / Logic Flaw (High)
// PATCH /applications/:id/status previously accepted @Body('status') without a DTO.
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateApplicationStatusDto } from './update-application-status.dto';

function errorsFor(payload: unknown): string[] {
  const dto = plainToInstance(UpdateApplicationStatusDto, payload);
  return validateSync(dto as object).map((e) => e.property);
}

describe('UpdateApplicationStatusDto (Audit: Applications status validation)', () => {
  it('accepts ACTIVE status', () => {
    expect(errorsFor({ status: 'ACTIVE' })).toEqual([]);
  });

  it('accepts DISABLED status', () => {
    expect(errorsFor({ status: 'DISABLED' })).toEqual([]);
  });

  it('rejects invalid status values', () => {
    expect(errorsFor({ status: 'ARCHIVED' })).toContain('status');
  });

  it('rejects missing or empty status', () => {
    expect(errorsFor({})).toContain('status');
    expect(errorsFor({ status: '' })).toContain('status');
  });
});
