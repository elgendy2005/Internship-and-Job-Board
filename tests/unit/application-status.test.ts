import { describe, expect, it } from 'vitest';
import { allowedNextStatuses, assertTransition, canTransition, isTerminal, type ApplicationStatus } from '@ijb/shared';

// IJB-25 - Validate Application Status Transitions
describe('application status state machine (IJB-25)', () => {
  const allowed: [ApplicationStatus, ApplicationStatus][] = [
    ['APPLIED', 'SHORTLISTED'],
    ['SHORTLISTED', 'INTERVIEW'],
    ['INTERVIEW', 'OFFER'],
    ['APPLIED', 'REJECTED'],
    ['SHORTLISTED', 'REJECTED'],
    ['INTERVIEW', 'REJECTED'],
  ];
  const disallowed: [ApplicationStatus, ApplicationStatus][] = [
    ['APPLIED', 'INTERVIEW'],
    ['APPLIED', 'OFFER'],
    ['SHORTLISTED', 'APPLIED'],
    ['INTERVIEW', 'APPLIED'],
    ['INTERVIEW', 'SHORTLISTED'],
    ['OFFER', 'REJECTED'],
    ['OFFER', 'APPLIED'],
    ['REJECTED', 'SHORTLISTED'],
    ['REJECTED', 'APPLIED'],
  ];

  it.each(allowed)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
    expect(() => assertTransition(from, to)).not.toThrow();
  });

  it.each(disallowed)('rejects %s -> %s with a clear message', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
    expect(() => assertTransition(from, to)).toThrowError(/cannot|final/i);
  });

  it('treats OFFER and REJECTED as terminal', () => {
    expect(isTerminal('OFFER')).toBe(true);
    expect(isTerminal('REJECTED')).toBe(true);
    expect(allowedNextStatuses('OFFER')).toEqual([]);
    expect(allowedNextStatuses('REJECTED')).toEqual([]);
  });

  it('lists the forward step first, then rejection', () => {
    expect(allowedNextStatuses('APPLIED')).toEqual(['SHORTLISTED', 'REJECTED']);
    expect(allowedNextStatuses('INTERVIEW')).toEqual(['OFFER', 'REJECTED']);
  });

  it('rejects a no-op transition', () => {
    expect(() => assertTransition('APPLIED', 'APPLIED')).toThrowError(/already/);
  });
});
