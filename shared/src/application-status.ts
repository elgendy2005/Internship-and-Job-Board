import type { ApplicationStatus } from './constants';
import { DomainError } from './errors';

/**
 * IJB-25 - Application status state machine.
 *
 *   APPLIED -> SHORTLISTED -> INTERVIEW -> OFFER
 *      |            |             |
 *      +------------+-------------+------> REJECTED
 *
 * OFFER and REJECTED are terminal.
 */
const FORWARD: Record<ApplicationStatus, ApplicationStatus | null> = {
  APPLIED: 'SHORTLISTED',
  SHORTLISTED: 'INTERVIEW',
  INTERVIEW: 'OFFER',
  OFFER: null,
  REJECTED: null,
};

export const TERMINAL_STATUSES: readonly ApplicationStatus[] = ['OFFER', 'REJECTED'];

export const STATUS_PIPELINE: readonly ApplicationStatus[] = ['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFER'];

export function isTerminal(status: ApplicationStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

/** Every status that `from` may legally move to. */
export function allowedNextStatuses(from: ApplicationStatus): ApplicationStatus[] {
  if (isTerminal(from)) return [];
  const next: ApplicationStatus[] = [];
  const forward = FORWARD[from];
  if (forward) next.push(forward);
  next.push('REJECTED');
  return next;
}

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return allowedNextStatuses(from).includes(to);
}

export function assertTransition(from: ApplicationStatus, to: ApplicationStatus): void {
  if (from === to) {
    throw new DomainError('VALIDATION', `The application is already ${from.toLowerCase()}.`);
  }
  if (isTerminal(from)) {
    throw new DomainError(
      'VALIDATION',
      `The application is ${from.toLowerCase()}, which is a final status and cannot change.`,
    );
  }
  if (!canTransition(from, to)) {
    throw new DomainError(
      'VALIDATION',
      `Cannot move an application from ${from.toLowerCase()} to ${to.toLowerCase()}.`,
    );
  }
}
