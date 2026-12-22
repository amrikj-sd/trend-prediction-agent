import { existsSync, readFileSync } from 'fs';

export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length);
  const head = lines[0].split(',');
  return lines.slice(1).map((l) => {
    const c = l.split(',');
    return Object.fromEntries(head.map((h, i) => [h.trim(), (c[i] ?? '').trim()]));
  });
}
export function stringifyCsv(rows: Record<string, string | number | null>[], cols: string[]) {
  return [cols.join(','), ...rows.map((r) => cols.map((c) => r[c] ?? '').join(','))].join('\n') + '\n';
}
export function readCsv(path: string) {
  if (!existsSync(path)) throw new Error(`Missing ${path}. Run: npm run generate:data`);
  return parseCsv(readFileSync(path, 'utf8'));
}
