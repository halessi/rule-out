// Shared types for case sheets, the action catalogue and the simulation.
// Nothing here touches the DOM, so the server can import it to recompute scores.

export type ActionClass = 'key' | 'useful' | 'neutral' | 'wasted' | 'harmful';

export type Category =
  | 'history'
  | 'exam'
  | 'bedside'
  | 'lab'
  | 'micro'
  | 'imaging'
  | 'treatment'
  | 'procedure'
  | 'consult';

/** Bay objects the player can click. 'computer' is where typed orders go. */
export type BayObject = 'patient' | 'stethoscope' | 'ultrasound' | 'ecg' | 'computer';

/** One entry in the fixed catalogue (bay actions plus about 150 typed orderables). */
export interface CatalogueEntry {
  id: string;
  label: string;
  category: Category;
  /** Clock time the action itself takes, in game seconds. */
  time_s: number;
  /** Extra delay before the result arrives, in game seconds (labs, imaging). 0 = immediate. */
  delay_s: number;
  /** Result shown when a case sheet does not author this action. */
  defaultResult: string;
  /** Where the action is available: a bay object, or 'order' for the computer. */
  via: (BayObject | 'order')[];
  /** Extra words that should match in autocomplete. */
  aliases?: string[];
}

export interface Vitals {
  hr: number;
  sbp: number;
  dbp: number;
  rr: number;
  spo2: number;
  temp: number;
}

export interface Effect {
  /** Multiplies the deterioration rate from when the action completes. */
  rateMult?: number;
  /** Immediate change in severity (negative = better). */
  severity?: number;
  /** Shift in displayed SpO2 (oxygen). */
  spo2?: number;
}

export interface CaseAction {
  result: string;
  class: ActionClass;
  time_s?: number;
  delay_s?: number;
  effect?: Effect;
  /** When the effect lands: when the action finishes (default) or when its result arrives. */
  effectAt?: 'done' | 'result';
  /** Why this class was chosen; shown in the debrief. */
  why?: string;
  /** Uncertain clinical claim for the reviewer. Never shown to players. */
  flag?: string;
  /** Conditional outcomes, checked in order; the first that matches overrides the base. */
  when?: {
    severityGte?: number;
    /** All of these actions are complete (results back) before this one. */
    done?: string[];
    /** None of these actions is complete (results back) before this one. */
    notDone?: string[];
    override: Partial<Omit<CaseAction, 'when' | 'ifSeverityGte'>>;
  }[];
  /** Different outcome once severity is at or above a threshold (e.g. lysis once hypotensive). */
  ifSeverityGte?: { threshold: number; override: Partial<Omit<CaseAction, 'ifSeverityGte'>> };
}

export interface Stage {
  /** Severity (0-100) this keyframe applies at. Vitals interpolate between keyframes. */
  at: number;
  label: string;
  vitals: Vitals;
  look: 'settled' | 'uneasy' | 'distressed' | 'critical';
}

export interface CaseSheet {
  id: string;
  n: number;
  status: 'draft' | 'approved';
  /** Hidden from players until the debrief. */
  title: string;
  /** Game seconds that pass per real second while nothing is happening. */
  clockRate: number;
  triage: {
    age: number;
    sex: 'F' | 'M';
    complaint: string;
    arrival: string;
    vitals: Vitals;
    history: [string, string];
  };
  candidates: { id: string; label: string }[];
  correctDx: string;
  /** Diagnoses that earn partial credit. */
  partialDx?: string[];
  dispositions: { id: string; label: string }[];
  correctDisposition: string;
  partialDisposition?: string[];
  deterioration: {
    start: number;
    /** Severity points per game minute before any modifiers. */
    baseRatePerMin: number;
    crashAt: number;
    stages: Stage[];
  };
  actions: Record<string, CaseAction>;
  /** At least one action from each group should be done before committing. */
  required: { ids: string[]; label: string; penalty?: number }[];
  shortestPath: string[];
  /** Clock time (game seconds) of a clean, well-paced run. */
  parClock_s: number;
  teaching: string;
  /** Case-level questions for the clinical reviewer. Never shown to players. */
  reviewFlags?: string[];
}

export interface LogEntry {
  id: string;
  /** Game clock (seconds) when the action was started. */
  clock_s: number;
}

export interface Commit {
  dx: string;
  disposition: string;
  clock_s: number;
}
