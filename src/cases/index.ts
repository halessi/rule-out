import type { CaseSheet } from '../game/types.ts';

// Every case sheet, keyed by number. Routes and the daily schedule come later.
const modules = import.meta.glob<CaseSheet>('./case-*.json', { eager: true, import: 'default' });
export const CASES: CaseSheet[] = Object.values(modules).sort((a, b) => a.n - b.n);

export function caseByNumber(n: number): CaseSheet | undefined {
  return CASES.find((c) => c.n === n);
}
