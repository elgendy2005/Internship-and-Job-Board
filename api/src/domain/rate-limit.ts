import { DomainError } from '@ijb/shared';
import { RateLimit } from '@ijb/api/database';

/**
 * Fixed-window rate limiter backed by MongoDB, so it works across several app instances.
 * Expired windows are removed by a TTL index.
 */
export async function consumeRateLimit(
  bucket: string,
  subject: string,
  opts: { limit: number; windowSeconds: number; now?: Date },
): Promise<void> {
  const now = opts.now ?? new Date();
  const windowStart = Math.floor(now.getTime() / (opts.windowSeconds * 1000));
  const key = `${bucket}:${subject}:${windowStart}`;
  const expiresAt = new Date((windowStart + 1) * opts.windowSeconds * 1000);
  const doc = await RateLimit.findOneAndUpdate(
    { key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  if (doc && doc.count > opts.limit) {
    throw new DomainError('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.');
  }
}

export const RATE_LIMITS = {
  apply: { limit: 10, windowSeconds: 60 },
  signIn: { limit: 20, windowSeconds: 300 },
  upload: { limit: 30, windowSeconds: 300 },
  adminMutation: { limit: 120, windowSeconds: 60 },
  statusUpdate: { limit: 60, windowSeconds: 60 },
} as const;
