import { validation, fieldErrorsOf } from '@ijb/shared';
import type { z } from 'zod';
import { Types } from 'mongoose';

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw validation('Please correct the highlighted fields.', fieldErrorsOf(r.error));
  return r.data;
}

export const oid = (id: string) => new Types.ObjectId(id);

export const idOf = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === 'string') return v;
  if (v instanceof Types.ObjectId) return v.toHexString();
  if (typeof v === 'object' && '_id' in (v as object)) return idOf((v as { _id: unknown })._id);
  return String(v);
};

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export function pageArgs(page: number | undefined, pageSize: number, max = 100) {
  const size = Math.min(Math.max(1, pageSize), max);
  const p = Math.max(1, Math.floor(page ?? 1));
  return { page: p, pageSize: size, skip: (p - 1) * size };
}

export function toPage<T>(items: T[], total: number, page: number, pageSize: number): Page<T> {
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export const iso = (d: Date | null | undefined) => (d ? new Date(d).toISOString() : null);
