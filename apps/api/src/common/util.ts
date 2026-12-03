import { NotFoundException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createHash, randomBytes } from 'node:crypto';

export type Db = NodePgDatabase;

/** URL-safe random token for public links (≈ 192 bits). */
export const newToken = () => randomBytes(24).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Today's date (YYYY-MM-DD) in the business timezone. */
export function today(tz = process.env.TZ ?? 'Asia/Kolkata') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function found<T>(row: T | undefined, what = 'Record'): T {
  if (!row) throw new NotFoundException(`${what} not found`);
  return row;
}
