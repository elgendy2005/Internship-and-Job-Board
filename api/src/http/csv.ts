import type { Response } from 'express';

/**
 * CSV writer that is safe to open in spreadsheet software: cells that a spreadsheet
 * would treat as a formula (=, +, -, @, tab, carriage return) are prefixed with a quote
 * ("CSV injection"), and every cell is quoted.
 */
export function csvCell(value: unknown): string {
  let s = value == null ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function sendCsv(res: Response, filename: string, header: string[], rows: unknown[][]): void {
  const safeName = filename.replace(/[^a-z0-9._-]/gi, '-');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send('﻿' + toCsv(header, rows)); // BOM so Excel reads UTF-8 names correctly
}

/** Collect every page of a paginated domain query (bounded, for exports). */
export async function allPages<T>(fetch: (page: number) => Promise<{ items: T[]; pageCount: number }>, maxPages = 50): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const r = await fetch(page);
    out.push(...r.items);
    if (page >= r.pageCount) break;
  }
  return out;
}
