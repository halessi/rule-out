// Deterministic case simulation. The browser drives it in real time; the server
// replays the submitted action log through the same code to recompute the score.

import { BY_ID } from './catalogue.ts';
import type { ActionClass, CaseSheet, CatalogueEntry, Commit, Effect, LogEntry, Stage, Vitals } from './types.ts';

export interface Resolved {
  entry: CatalogueEntry;
  result: string;
  cls: ActionClass;
  time_s: number;
  delay_s: number;
  effect?: Effect;
  effectAt: 'done' | 'result';
  why?: string;
  repeat: boolean;
  authored: boolean;
}

export interface Delivered {
  id: string;
  label: string;
  result: string;
  orderedAt: number;
  readyAt: number;
  category: CatalogueEntry['category'];
  /** True for results that arrive after a delay (labs, imaging). */
  delayed: boolean;
}

export interface Done {
  index: number;
  id: string;
  label: string;
  clock_s: number;
  cls: ActionClass;
  why?: string;
}

interface Pending extends Delivered {
  effect?: Effect;
}

export type SimStatus = 'running' | 'crashed' | 'committed';

export class Sim {
  readonly sheet: CaseSheet;
  clock = 0;
  severity: number;
  rateMult = 1;
  spo2Shift = 0;
  status: SimStatus = 'running';
  crashClock: number | null = null;
  log: LogEntry[] = [];
  done: Done[] = [];
  pending: Pending[] = [];
  delivered: Delivered[] = [];
  commitInfo: Commit | null = null;
  /** Listeners for UI and effects. */
  onDeliver: ((d: Delivered) => void) | null = null;
  onCrash: (() => void) | null = null;

  constructor(sheet: CaseSheet) {
    this.sheet = sheet;
    this.severity = sheet.deterioration.start;
  }

  /** Severity points per game second right now. */
  get rate(): number {
    return (this.sheet.deterioration.baseRatePerMin / 60) * this.rateMult;
  }

  has(id: string): boolean {
    return this.log.some((l) => l.id === id);
  }

  /** Done and, for labs and imaging, its result is back. */
  completed(id: string): boolean {
    return this.delivered.some((d) => d.id === id);
  }

  resolve(id: string): Resolved {
    const entry = BY_ID[id];
    if (!entry) throw new Error(`Unknown action ${id}`);
    let ca = this.sheet.actions[id];
    if (ca?.ifSeverityGte && this.severity >= ca.ifSeverityGte.threshold) {
      ca = { ...ca, ...ca.ifSeverityGte.override };
    }
    const match = ca?.when?.find(
      (w) =>
        (w.severityGte === undefined || this.severity >= w.severityGte) &&
        (w.done ?? []).every((d) => this.completed(d)) &&
        !(w.notDone ?? []).some((d) => this.completed(d)),
    );
    if (ca && match) ca = { ...ca, ...match.override };
    const repeat = this.has(id);
    const fallbackCls: ActionClass = entry.category === 'history' || entry.category === 'exam' ? 'neutral' : 'wasted';
    return {
      entry,
      result: repeat ? `(Repeat) ${ca?.result ?? entry.defaultResult}` : ca?.result ?? entry.defaultResult,
      cls: repeat ? 'wasted' : ca?.class ?? fallbackCls,
      time_s: ca?.time_s ?? entry.time_s,
      delay_s: ca?.delay_s ?? entry.delay_s,
      effect: repeat ? undefined : ca?.effect,
      effectAt: ca?.effectAt ?? 'done',
      why: repeat ? 'Repeated an action already done.' : ca?.why,
      repeat,
      authored: !!ca,
    };
  }

  /** Advance the clock to t (game seconds), delivering results and checking for a crash. */
  advanceTo(t: number): void {
    while (this.status === 'running' && this.clock < t) {
      const nextReady = this.pending.reduce((m, p) => Math.min(m, p.readyAt), Infinity);
      const r = this.rate;
      const toCrash = r > 0 ? (this.sheet.deterioration.crashAt - this.severity) / r : Infinity;
      const step = Math.min(t, nextReady, this.clock + Math.max(0, toCrash)) - this.clock;
      this.severity = Math.min(this.sheet.deterioration.crashAt, this.severity + r * step);
      this.clock += step;
      if (this.severity >= this.sheet.deterioration.crashAt - 1e-9) {
        this.status = 'crashed';
        this.crashClock = this.clock;
        this.onCrash?.();
        return;
      }
      if (this.clock >= nextReady) {
        const ready = this.pending.filter((p) => p.readyAt <= this.clock);
        this.pending = this.pending.filter((p) => p.readyAt > this.clock);
        for (const p of ready) {
          this.applyEffect(p.effect);
          const { effect: _e, ...d } = p;
          this.deliver(d);
        }
      }
    }
  }

  private deliver(d: Delivered): void {
    this.delivered.push(d);
    this.onDeliver?.(d);
  }

  private applyEffect(e?: Effect): void {
    if (!e) return;
    if (e.rateMult !== undefined) this.rateMult *= e.rateMult;
    if (e.severity !== undefined) this.severity = Math.max(0, this.severity + e.severity);
    if (e.spo2 !== undefined) this.spo2Shift = Math.max(this.spo2Shift, e.spo2);
  }

  /** Do an action now. Returns what it resolved to, or null if the case is over. */
  act(id: string): Resolved | null {
    if (this.status !== 'running') return null;
    const r = this.resolve(id);
    const orderedAt = this.clock;
    this.log.push({ id, clock_s: orderedAt });
    this.done.push({ index: this.done.length, id, label: r.entry.label, clock_s: orderedAt, cls: r.cls, why: r.why });
    this.advanceTo(orderedAt + r.time_s);
    if (this.status !== 'running') return r;
    const late = r.effectAt === 'result' && r.delay_s > 0;
    if (!late) this.applyEffect(r.effect);
    const d: Pending = {
      id, label: r.entry.label, result: r.result, orderedAt, readyAt: this.clock + r.delay_s, category: r.entry.category, delayed: r.delay_s > 0,
    };
    if (late) d.effect = r.effect;
    if (r.delay_s > 0) this.pending.push(d);
    else this.deliver(d);
    return r;
  }

  /** Skip ahead to the next pending result (the clock and the patient keep going). */
  waitForNext(): void {
    const next = this.pending.reduce((m, p) => Math.min(m, p.readyAt), Infinity);
    if (Number.isFinite(next)) this.advanceTo(next);
  }

  commit(dx: string, disposition: string): Commit | null {
    if (this.status !== 'running') return null;
    this.status = 'committed';
    this.commitInfo = { dx, disposition, clock_s: this.clock };
    return this.commitInfo;
  }

  /** Current vitals, interpolated between authored keyframes by severity. */
  vitals(): Vitals & { stage: Stage } {
    return vitalsAt(this.sheet, this.severity, this.spo2Shift);
  }
}

export function vitalsAt(sheet: CaseSheet, severity: number, spo2Shift = 0): Vitals & { stage: Stage } {
  const st = sheet.deterioration.stages;
  let i = 0;
  while (i < st.length - 2 && severity > st[i + 1].at) i++;
  const a = st[i];
  const b = st[Math.min(i + 1, st.length - 1)];
  const k = b.at === a.at ? 0 : Math.min(1, Math.max(0, (severity - a.at) / (b.at - a.at)));
  const lerp = (x: number, y: number) => Math.round(x + (y - x) * k);
  const stage = severity >= b.at ? b : a;
  return {
    hr: lerp(a.vitals.hr, b.vitals.hr),
    sbp: lerp(a.vitals.sbp, b.vitals.sbp),
    dbp: lerp(a.vitals.dbp, b.vitals.dbp),
    rr: lerp(a.vitals.rr, b.vitals.rr),
    spo2: Math.min(100, lerp(a.vitals.spo2, b.vitals.spo2) + spo2Shift),
    temp: Math.round((a.vitals.temp + (b.vitals.temp - a.vitals.temp) * k) * 10) / 10,
    stage,
  };
}

/** Replay a submitted log. Throws if the log is impossible (time travel, unknown ids). */
export function replay(sheet: CaseSheet, log: LogEntry[], commit: Commit | null): Sim {
  const sim = new Sim(sheet);
  for (const entry of log) {
    if (!BY_ID[entry.id]) throw new Error(`Unknown action ${entry.id}`);
    if (entry.clock_s + 1e-6 < sim.clock) throw new Error(`Action ${entry.id} at ${entry.clock_s}s is before ${sim.clock}s`);
    sim.advanceTo(entry.clock_s);
    if (sim.status !== 'running') break;
    sim.act(entry.id);
  }
  if (commit && sim.status === 'running') {
    if (commit.clock_s + 1e-6 < sim.clock) throw new Error('Commit is before the last action finished');
    sim.advanceTo(commit.clock_s);
    sim.commit(commit.dx, commit.disposition);
  }
  return sim;
}
