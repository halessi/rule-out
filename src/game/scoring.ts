// Scoring. This file is the published formula (see /about) and runs on both
// client and server. The server never trusts a client score: it replays the log.

import { replay, type Sim } from './sim.ts';
import type { CaseSheet, Commit, LogEntry } from './types.ts';

export const RANKS = ['Pre-med', 'Med Student', 'Intern', 'Resident', 'Attending', 'Professor'] as const;
export type Rank = (typeof RANKS)[number];

export const SCORING = {
  dxCorrect: 500,
  dxPartial: 250,
  dispoCorrect: 150,
  dispoPartial: 75,
  speedMax: 200,
  /** Full speed points up to par; zero at this multiple of par. */
  speedZeroAt: 3,
  efficiencyMax: 150,
  wastedPenalty: 15,
  harmfulPenalty: 50,
  /** Default deduction for each essential step not done (cases can set their own). */
  missedRequiredPenalty: 100,
  /** Minimum score for each rank, highest first. */
  rankFloors: [
    ['Professor', 900],
    ['Attending', 780],
    ['Resident', 650],
    ['Intern', 500],
    ['Med Student', 300],
    ['Pre-med', 0],
  ] as [Rank, number][],
};

export interface ScoreBreakdown {
  total: number;
  rank: Rank;
  crashed: boolean;
  dx: { points: number; verdict: 'correct' | 'partial' | 'wrong' | 'none' };
  disposition: { points: number; verdict: 'correct' | 'partial' | 'wrong' | 'none' };
  speed: number;
  efficiency: number;
  wasted: number;
  harmful: number;
  missedRequired: string[];
  missedPoints: number;
  clock_s: number;
  nActions: number;
}

export function scoreSim(sim: Sim): ScoreBreakdown {
  const s = sim.sheet;
  const c = sim.commitInfo;
  const crashed = sim.status === 'crashed';
  const wasted = sim.done.filter((d) => d.cls === 'wasted').length;
  const harmful = sim.done.filter((d) => d.cls === 'harmful').length;
  const missedGroups = s.required.filter((g) => !g.ids.some((id) => sim.has(id)));
  const missedRequired = missedGroups.map((g) => g.label);
  const missedPts = missedGroups.reduce((a, g) => a + (g.penalty ?? SCORING.missedRequiredPenalty), 0);

  let dxPts = 0;
  let dxV: ScoreBreakdown['dx']['verdict'] = 'none';
  let dpPts = 0;
  let dpV: ScoreBreakdown['disposition']['verdict'] = 'none';
  let speed = 0;
  if (c && !crashed) {
    if (c.dx === s.correctDx) [dxPts, dxV] = [SCORING.dxCorrect, 'correct'];
    else if (s.partialDx?.includes(c.dx)) [dxPts, dxV] = [SCORING.dxPartial, 'partial'];
    else dxV = 'wrong';
    if (c.disposition === s.correctDisposition) [dpPts, dpV] = [SCORING.dispoCorrect, 'correct'];
    else if (s.partialDisposition?.includes(c.disposition)) [dpPts, dpV] = [SCORING.dispoPartial, 'partial'];
    else dpV = 'wrong';
    // Speed only counts when the diagnosis earned credit: fast and wrong is not good.
    if (dxPts > 0) {
      const par = s.parClock_s;
      const t = c.clock_s;
      const frac = t <= par ? 1 : Math.max(0, 1 - (t - par) / (par * (SCORING.speedZeroAt - 1)));
      speed = Math.round(SCORING.speedMax * frac * (dxPts / SCORING.dxCorrect));
    }
  }
  const efficiency = Math.max(
    0,
    SCORING.efficiencyMax -
      wasted * SCORING.wastedPenalty -
      harmful * SCORING.harmfulPenalty,
  );
  const total = crashed ? 0 : Math.max(0, dxPts + dpPts + speed + efficiency - missedPts);
  const rank = SCORING.rankFloors.find(([, floor]) => total >= floor)![0];
  return {
    total, rank, crashed,
    dx: { points: dxPts, verdict: dxV },
    disposition: { points: dpPts, verdict: dpV },
    speed, efficiency: crashed ? 0 : efficiency, wasted, harmful, missedRequired, missedPoints: crashed ? 0 : missedPts,
    clock_s: c?.clock_s ?? sim.crashClock ?? sim.clock,
    nActions: sim.done.length,
  };
}

export function scoreLog(sheet: CaseSheet, log: LogEntry[], commit: Commit | null): ScoreBreakdown {
  return scoreSim(replay(sheet, log, commit));
}
