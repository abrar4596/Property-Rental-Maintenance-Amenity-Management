import { describe, expect, it } from 'vitest';
import { ROLES, TICKET_STATUS } from './index.js';

describe('shared constants', () => {
  it('exposes expected roles and ticket statuses', () => {
    expect(Object.values(ROLES)).toEqual(['TENANT', 'STAFF', 'MANAGER']);
    expect(Object.values(TICKET_STATUS)).toEqual(['PENDING', 'IN_PROGRESS', 'COMPLETED']);
  });
});
