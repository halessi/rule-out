// Game UI: DOM panels floating over the diorama. Drives the Sim in real time.

import { actionsFor, searchOrderables, BY_ID } from '../game/catalogue.ts';
import { Sim, type Delivered } from '../game/sim.ts';
import { scoreSim, type ScoreBreakdown } from '../game/scoring.ts';
import type { ActionClass, BayObject, CaseSheet } from '../game/types.ts';
import type { Pickable } from '../scene/bay.ts';
import type { Stage } from '../scene/stage.ts';
import { DISCLAIMER, GAME_NAME } from '../config.ts';
import { ICONS } from './icons.ts';
import { CASES } from '../cases/index.ts';

type PanelId = Pickable | 'orders' | 'results' | 'journal' | 'commit' | null;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string | null | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids) if (k) el.append(k);
  return el;
}

export const fmtClock = (s: number) => {
  const m = Math.floor(s / 60);
  return `${String(Math.floor(m / 60)).padStart(1, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const fmtDur = (s: number) => (s >= 3600 ? `${Math.round(s / 360) / 10} h` : `${Math.max(1, Math.round(s / 60))} min`);

const CLASS_LABEL: Record<ActionClass, string> = {
  key: 'Key step', useful: 'Useful', neutral: 'Neutral', wasted: 'Wasted', harmful: 'Harmful',
};

const OBJECT_TITLES: Record<BayObject, string> = {
  patient: 'The patient', stethoscope: 'Stethoscope', ultrasound: 'Ultrasound', ecg: 'ECG cart', computer: 'Order computer',
};

export class App {
  private sim: Sim;
  private sheet: CaseSheet;
  private stage: Stage | null;
  private root: HTMLElement;
  private panel!: HTMLElement;
  private journal!: HTMLElement;
  private toasts!: HTMLElement;
  private clockEl!: HTMLElement;
  private countEl!: HTMLElement;
  private pendingEl!: HTMLElement;
  private resultsBadge!: HTMLElement;
  private tierEl!: HTMLElement;
  private vitalsEl: HTMLElement | null = null;
  private open: PanelId = null;
  private started = false;
  private crossed = new Set<string>();
  private unseen = 0;
  private ended = false;

  constructor(root: HTMLElement, sheet: CaseSheet, stage: Stage | null) {
    this.root = root;
    this.sheet = sheet;
    this.stage = stage;
    this.sim = new Sim(sheet);
    this.sim.onDeliver = (d) => this.onDeliver(d);
    this.sim.onCrash = () => this.onCrash();
    this.build();
    if (stage) {
      stage.onPick = (id) => this.openPanel(id);
      stage.onTierChange = (t) => (this.tierEl.textContent = t);
      this.tierEl.textContent = stage.tier;
    }
    this.showTriage();
  }

  // ── Layout ─────────────────────────────────────────────────────────
  private build(): void {
    const bar = h('header', { class: 'statusbar panel-glass' },
      h('div', { class: 'brand' }, h('span', { class: 'slab' }, GAME_NAME), h('span', { class: 'case-n' }, `Case ${this.sheet.n}${this.sheet.status === 'draft' ? ' · draft' : ''}`)),
      h('div', { class: 'stats' },
        h('span', { class: 'stat' }, h('small', {}, 'Clock'), (this.clockEl = h('b', { class: 'mono' }, '0:00'))),
        h('span', { class: 'stat' }, h('small', {}, 'Actions'), (this.countEl = h('b', {}, '0'))),
        h('span', { class: 'stat' }, h('small', {}, 'Pending'), (this.pendingEl = h('b', {}, '0'))),
      ),
      h('div', { class: 'right' }, (this.tierEl = h('span', { class: 'tier', title: 'Graphics quality' }, '2d'))),
    );

    const tool = (id: string, label: string, icon: string, fn: () => void) => {
      const b = h('button', { class: 'tool', 'aria-label': label, title: label, 'data-tool': id, html: icon + `<span>${label}</span>` });
      b.addEventListener('click', fn);
      return b;
    };
    this.resultsBadge = h('i', { class: 'badge', hidden: '' }, '0');
    const resultsBtn = tool('results', 'Results', ICONS.results, () => this.toggle('results'));
    resultsBtn.append(this.resultsBadge);
    const toolbar = h('nav', { class: 'toolbar panel-glass' },
      tool('sheet', 'Sheet', ICONS.sheet, () => this.toggle('sheet')),
      tool('journal', 'Journal', ICONS.journal, () => this.toggleJournal()),
      tool('orders', 'Orders', ICONS.orders, () => this.toggle('orders')),
      resultsBtn,
      tool('wait', 'Wait', ICONS.wait, () => this.waitForNext()),
      tool('commit', 'Commit', ICONS.commit, () => this.toggle('commit')),
    );

    this.panel = h('aside', { class: 'side panel-glass', hidden: '' });
    this.journal = h('aside', { class: 'journal panel-glass', hidden: '' });
    this.toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
    const footer = h('footer', { class: 'disclaimer' }, DISCLAIMER);
    this.root.append(bar, toolbar, this.panel, this.journal, this.toasts, footer);

    if (!this.stage) this.buildFallback();
    this.renderJournal();
  }

  /** 2D fallback without WebGL: the bay as a set of buttons plus a DOM monitor. */
  private buildFallback(): void {
    const grid = h('div', { class: 'fallback' }, h('p', { class: 'fallback-note' }, 'Your browser has no WebGL, so the bay is shown in 2D.'));
    const items: [Pickable, string][] = [['patient', 'Patient'], ['stethoscope', 'Stethoscope'], ['ultrasound', 'Ultrasound'], ['ecg', 'ECG cart'], ['computer', 'Order computer'], ['monitor', 'Monitor'], ['sheet', 'Triage sheet']];
    for (const [id, label] of items) {
      const b = h('button', { class: 'fb-obj' }, label);
      b.addEventListener('click', () => this.openPanel(id));
      grid.append(b);
    }
    this.vitalsEl = h('div', { class: 'fb-vitals mono' });
    grid.append(this.vitalsEl);
    this.root.append(grid);
  }

  // ── Triage sheet ───────────────────────────────────────────────────
  private triageCard(): HTMLElement {
    const t = this.sheet.triage;
    const v = t.vitals;
    return h('div', { class: 'paper' },
      h('div', { class: 'paper-head' }, h('span', { class: 'slab' }, 'Triage'), h('span', {}, `Bay 4 · ${t.arrival}`)),
      h('div', { class: 'paper-pt' }, h('b', { class: 'slab' }, `${t.age}${t.sex}`), h('span', {}, t.complaint)),
      h('table', { class: 'paper-vitals' },
        h('tr', {}, ...['HR', 'BP', 'RR', 'SpO₂', 'Temp'].map((x) => h('th', {}, x))),
        h('tr', {}, ...[String(v.hr), `${v.sbp}/${v.dbp}`, String(v.rr), `${v.spo2}% RA`, `${v.temp}°C`].map((x) => h('td', { class: 'hand' }, x))),
      ),
      h('ul', { class: 'paper-hx' }, ...t.history.map((x) => h('li', { class: 'hand' }, x))),
    );
  }

  /** Preview builds only: switch between draft cases. */
  private casePicker(): HTMLElement {
    const row = h('div', { class: 'case-picker' }, h('small', {}, 'Preview: switch case'));
    for (const c of CASES) {
      const b = h('button', { class: c.n === this.sheet.n ? 'on' : '' }, `${c.n}${c.status === 'draft' ? ' (draft)' : ''}`);
      b.addEventListener('click', () => { location.hash = `case-${c.n}`; });
      row.append(b);
    }
    return row;
  }

  private showTriage(): void {
    const btn = h('button', { class: 'primary big' }, 'Take the case');
    const modal = h('div', { class: 'modal' },
      h('div', { class: 'modal-inner pickup' },
        this.triageCard(),
        h('p', { class: 'modal-help' }, 'What do you want to do next? Click things in the bay, or type orders at the computer. The clock starts when you take the case.'),
        btn,
        import.meta.env.VITE_PREVIEW ? this.casePicker() : null,
      ),
    );
    btn.addEventListener('click', () => {
      modal.classList.add('leaving');
      setTimeout(() => modal.remove(), 280);
      this.started = true;
    });
    this.root.append(modal);
  }

  // ── Panels ─────────────────────────────────────────────────────────
  private toggle(id: Exclude<PanelId, null>): void {
    if (this.open === id) this.closePanel();
    else this.openPanel(id);
  }

  private toggleJournal(): void {
    this.journal.hidden = !this.journal.hidden;
    if (this.narrow && !this.journal.hidden && this.open) this.closePanel();
    this.root.querySelector('[data-tool="journal"]')?.classList.toggle('on', !this.journal.hidden);
  }

  closePanel(): void {
    this.open = null;
    this.panel.hidden = true;
    this.root.querySelectorAll('.tool.on:not([data-tool="journal"])').forEach((b) => b.classList.remove('on'));
    this.stage?.focus(null);
  }

  private get narrow(): boolean {
    return window.innerWidth <= 700;
  }

  openPanel(id: Exclude<PanelId, null>): void {
    if (!this.started || this.ended) return;
    if (this.narrow && !this.journal.hidden) this.toggleJournal();
    this.open = id;
    this.root.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tool') === id || (b.getAttribute('data-tool') === 'journal' && !this.journal.hidden)));
    const focusMap: Partial<Record<string, Pickable>> = { orders: 'computer', results: 'computer' };
    const focus = (focusMap[id] ?? (['patient', 'stethoscope', 'ultrasound', 'ecg', 'computer', 'monitor', 'sheet'].includes(id) ? id : null)) as Pickable | null;
    this.stage?.focus(focus);
    this.renderPanel();
    this.panel.hidden = false;
  }

  private renderPanel(): void {
    const id = this.open;
    if (!id) return;
    const close = h('button', { class: 'icon-btn', 'aria-label': 'Close', html: ICONS.close });
    close.addEventListener('click', () => this.closePanel());
    let title = '';
    let body: HTMLElement;
    if (id === 'sheet') {
      title = 'Triage sheet';
      body = this.triageCard();
    } else if (id === 'monitor') {
      title = 'Monitor';
      body = this.monitorBody();
    } else if (id === 'orders' || id === 'computer') {
      title = 'Order computer';
      body = this.ordersBody();
    } else if (id === 'results') {
      title = 'Results';
      body = this.resultsBody();
      this.unseen = 0;
      this.updateBadge();
    } else if (id === 'commit') {
      title = 'Commit diagnosis';
      body = this.commitBody();
    } else if (id === 'journal') {
      return;
    } else {
      title = OBJECT_TITLES[id];
      body = this.objectBody(id);
    }
    this.panel.replaceChildren(h('div', { class: 'panel-head' }, h('h2', { class: 'slab' }, title), close), body);
    if (id === 'orders' || id === 'computer') (this.panel.querySelector('input') as HTMLInputElement | null)?.focus();
  }

  private actionButton(id: string): HTMLElement {
    const e = BY_ID[id];
    const done = this.sim.has(id);
    const pend = this.sim.pending.find((p) => p.id === id);
    const res = [...this.sim.delivered].reverse().find((d) => d.id === id);
    const btn = h('button', { class: `act${done ? ' done' : ''}` },
      h('span', { class: 'act-label' }, e.label),
      h('span', { class: 'act-cost' }, e.delay_s ? `${fmtDur(e.time_s)} + result in ${fmtDur(e.delay_s)}` : fmtDur(e.time_s)),
    );
    btn.addEventListener('click', () => this.doAction(id));
    const wrap = h('div', { class: 'act-wrap' }, btn);
    if (pend) wrap.append(h('div', { class: 'act-result pending' }, `Pending, due at ${fmtClock(pend.readyAt)}`));
    else if (res) wrap.append(h('div', { class: 'act-result' }, res.result));
    return wrap;
  }

  private objectBody(obj: BayObject): HTMLElement {
    return h('div', { class: 'acts' }, ...actionsFor(obj).map((e) => this.actionButton(e.id)));
  }

  private monitorBody(): HTMLElement {
    const v = this.sim.vitals();
    const cell = (k: string, val: string, cls: string) => h('div', { class: `vital ${cls}` }, h('small', {}, k), h('b', { class: 'mono' }, val));
    return h('div', { class: 'vitals-grid' },
      cell('HR', String(v.hr), 'hr'), cell('BP', `${v.sbp}/${v.dbp}`, 'bp'), cell('SpO₂', `${v.spo2}%`, 'spo2'),
      cell('RR', String(v.rr), 'rr'), cell('Temp', `${v.temp}°`, 'temp'),
      h('p', { class: 'muted' }, 'The monitor is live. Watching it costs no time.'),
    );
  }

  private ordersBody(): HTMLElement {
    const input = h('input', { type: 'search', placeholder: 'Type an order, e.g. troponin, CT, heparin', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Order search' }) as HTMLInputElement;
    const list = h('div', { class: 'suggest', role: 'listbox' });
    const recent = h('div', { class: 'acts' });
    const ordered = this.sim.log.map((l) => l.id).filter((id, i, a) => a.indexOf(id) === i && BY_ID[id].via.includes('order'));
    for (const id of ordered.slice(-6).reverse()) recent.append(this.actionButton(id));
    let sel = 0;
    let items: ReturnType<typeof searchOrderables> = [];
    const render = () => {
      items = searchOrderables(input.value);
      sel = Math.min(sel, Math.max(0, items.length - 1));
      list.replaceChildren(...items.map((e, i) => {
        const b = h('button', { class: `sug${i === sel ? ' sel' : ''}${this.sim.has(e.id) ? ' done' : ''}`, role: 'option' },
          h('span', {}, e.label), h('small', {}, e.delay_s ? `${fmtDur(e.time_s)} + ${fmtDur(e.delay_s)}` : fmtDur(e.time_s)));
        b.addEventListener('click', () => { this.doAction(e.id); input.value = ''; render(); });
        return b;
      }));
      if (input.value && !items.length) list.append(h('p', { class: 'muted' }, 'No matching order. Orders come from a fixed list.'));
    };
    input.addEventListener('input', () => { sel = 0; render(); });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); render(); ev.preventDefault(); }
      if (ev.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); render(); ev.preventDefault(); }
      if (ev.key === 'Enter' && items[sel]) { this.doAction(items[sel].id); input.value = ''; render(); }
      if (ev.key === 'Escape') this.closePanel();
    });
    return h('div', { class: 'orders' }, input, list, ordered.length ? h('h3', {}, 'Your orders') : null, recent);
  }

  private resultsBody(): HTMLElement {
    const items = [...this.sim.delivered].reverse();
    const pend = [...this.sim.pending].sort((a, b) => a.readyAt - b.readyAt);
    return h('div', { class: 'results' },
      ...pend.map((p) => h('div', { class: 'res pending' }, h('div', { class: 'res-head' }, h('b', {}, p.label), h('small', {}, `due ${fmtClock(p.readyAt)}`)))),
      ...items.map((d) => h('div', { class: 'res' }, h('div', { class: 'res-head' }, h('b', {}, d.label), h('small', {}, fmtClock(d.readyAt))), h('p', {}, d.result))),
      !items.length && !pend.length ? h('p', { class: 'muted' }, 'Nothing yet.') : null,
    );
  }

  private commitBody(): HTMLElement {
    const form = h('form', { class: 'commit' });
    form.append(h('h3', {}, 'Diagnosis'));
    for (const c of this.sheet.candidates) {
      form.append(h('label', { class: `opt${this.crossed.has(c.id) ? ' crossed' : ''}` }, h('input', { type: 'radio', name: 'dx', value: c.id, required: '' }), c.label));
    }
    form.append(h('h3', {}, 'Disposition'));
    for (const d of this.sheet.dispositions) {
      form.append(h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'dispo', value: d.id, required: '' }), d.label));
    }
    form.append(h('button', { class: 'primary', type: 'submit' }, 'Commit and end the case'));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      this.sim.commit(String(f.get('dx')), String(f.get('dispo')));
      this.end();
    });
    return form;
  }

  // ── Journal ────────────────────────────────────────────────────────
  private renderJournal(): void {
    const close = h('button', { class: 'icon-btn', 'aria-label': 'Close journal', html: ICONS.close });
    close.addEventListener('click', () => this.toggleJournal());
    const list = h('ol', { class: 'dx-list' });
    for (const c of this.sheet.candidates) {
      const li = h('li', { class: this.crossed.has(c.id) ? 'crossed' : '' }, h('button', { 'aria-pressed': String(this.crossed.has(c.id)) }, c.label));
      li.querySelector('button')!.addEventListener('click', () => {
        if (this.crossed.has(c.id)) this.crossed.delete(c.id);
        else this.crossed.add(c.id);
        this.renderJournal();
      });
      list.append(li);
    }
    this.journal.replaceChildren(
      h('div', { class: 'panel-head' }, h('h2', { class: 'slab' }, 'Journal'), close),
      h('p', { class: 'muted' }, 'Cross off what you have ruled out. The game never does it for you.'),
      list,
    );
  }

  // ── Actions and time ───────────────────────────────────────────────
  private doAction(id: string): void {
    if (!this.started || this.ended) return;
    const r = this.sim.act(id);
    if (!r) return;
    this.pulse();
    if (this.open) this.renderPanel();
  }

  private waitForNext(): void {
    if (!this.started || this.ended) return;
    if (!this.sim.pending.length) {
      this.toast('Nothing is pending.', 'info');
      return;
    }
    this.sim.waitForNext();
    if (this.open) this.renderPanel();
  }

  private onDeliver(d: Delivered): void {
    if (d.delayed) {
      this.unseen++;
      this.updateBadge();
      this.toast(`${d.label} is back`, 'result');
      if (this.open === 'results' || this.open === 'orders') this.renderPanel();
    }
    this.stage?.bay.computer.draw(this.sim.pending.length, this.sim.delivered.length);
  }

  private updateBadge(): void {
    this.resultsBadge.textContent = String(this.unseen);
    this.resultsBadge.hidden = this.unseen === 0;
  }

  private toast(text: string, kind: 'result' | 'info' | 'alarm'): void {
    const t = h('div', { class: `toast ${kind}` }, text);
    this.toasts.append(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  }

  private pulse(): void {
    this.countEl.textContent = String(this.sim.done.length);
    this.pendingEl.textContent = String(this.sim.pending.length);
    this.stage?.bay.computer.draw(this.sim.pending.length, this.sim.delivered.length);
  }

  private onCrash(): void {
    this.stage?.crash();
    this.toast('The patient is in cardiac arrest', 'alarm');
    this.root.classList.add('crashing');
    setTimeout(() => this.end(), 3200);
  }

  /** Called every frame. */
  tick(dt: number): void {
    if (this.started && !this.ended && this.sim.status === 'running') {
      this.sim.advanceTo(this.sim.clock + dt * this.sheet.clockRate);
    }
    this.clockEl.textContent = fmtClock(this.sim.clock);
    this.pendingEl.textContent = String(this.sim.pending.length);
    const v = this.sim.vitals();
    const stage = this.stage;
    if (stage) {
      const mon = stage.bay.monitor;
      mon.vitals = v;
      mon.flat = this.sim.status === 'crashed';
      mon.alarm = this.sim.status === 'crashed' || v.spo2 < 88 || v.sbp < 90;
      const d = Math.min(1, Math.max(0, (this.sim.severity - 20) / 80));
      stage.bay.figures.patientDistress = d;
      stage.bay.patient.breathRate = v.rr / 60;
    }
    if (this.vitalsEl) this.vitalsEl.textContent = `HR ${v.hr}  BP ${v.sbp}/${v.dbp}  RR ${v.rr}  SpO₂ ${v.spo2}%`;
  }

  // ── Debrief ────────────────────────────────────────────────────────
  private end(): void {
    if (this.ended) return;
    this.ended = true;
    this.closePanel();
    this.journal.hidden = true;
    this.root.classList.remove('crashing');
    const score = scoreSim(this.sim);
    this.showDebrief(score);
  }

  private showDebrief(s: ScoreBreakdown): void {
    const sh = this.sheet;
    const c = this.sim.commitInfo;
    const label = (id: string) => sh.candidates.find((x) => x.id === id)?.label ?? id;
    const dLabel = (id: string) => sh.dispositions.find((x) => x.id === id)?.label ?? id;
    const verdict = s.crashed
      ? `The patient arrested at ${fmtClock(s.clock_s)} before you committed.`
      : `You said ${label(c!.dx)} → ${dLabel(c!.disposition)} at ${fmtClock(c!.clock_s)}.`;

    const pips = h('div', { class: 'pips', 'aria-label': 'Your actions as coloured pips' }, ...this.sim.done.map((d) => h('i', { class: `pip ${d.cls}`, title: `${d.label}: ${CLASS_LABEL[d.cls]}` })));
    const yours = h('ol', { class: 'path' }, ...this.sim.done.map((d) =>
      h('li', { class: d.cls }, h('span', { class: 'mono' }, fmtClock(d.clock_s)), h('span', {}, d.label), h('em', {}, CLASS_LABEL[d.cls]), d.why ? h('small', {}, d.why) : null)));
    const best = h('ol', { class: 'path' }, ...sh.shortestPath.map((id) => h('li', { class: sh.actions[id]?.class ?? 'neutral' }, h('span', {}, BY_ID[id].label))));
    const row = (k: string, v: string | number) => h('tr', {}, h('td', {}, k), h('td', { class: 'mono' }, String(v)));
    const again = h('button', { class: 'primary' }, 'Play again (unscored)');
    again.addEventListener('click', () => location.reload());

    const modal = h('div', { class: 'modal' },
      h('div', { class: 'modal-inner debrief panel-glass' },
        h('p', { class: 'eyebrow' }, `Case ${sh.n} debrief`),
        h('h1', { class: 'slab' }, sh.title),
        h('p', { class: `verdict ${s.dx.verdict}` }, verdict),
        h('div', { class: 'rank-row' },
          h('div', { class: 'rank' }, h('small', {}, 'Rank'), h('b', { class: 'slab' }, s.rank)),
          h('div', { class: 'rank' }, h('small', {}, 'Score'), h('b', { class: 'slab' }, String(s.total))),
          h('div', { class: 'rank' }, h('small', {}, 'Clock'), h('b', { class: 'slab' }, fmtClock(s.clock_s))),
          h('div', { class: 'rank' }, h('small', {}, 'Actions'), h('b', { class: 'slab' }, String(s.nActions))),
        ),
        pips,
        h('p', {}, sh.teaching),
        h('div', { class: 'paths' },
          h('div', {}, h('h3', {}, 'Your path'), yours),
          h('div', {}, h('h3', {}, 'Shortest sufficient path'), best),
        ),
        h('table', { class: 'breakdown' },
          row('Diagnosis', s.dx.points), row('Disposition', s.disposition.points), row('Speed', s.speed), row('Efficiency', s.efficiency),
          row('Wasted actions', s.wasted), row('Harmful actions', s.harmful),
          row('Missed essentials', s.missedRequired.length ? `${s.missedRequired.join(', ')} (−${s.missedPoints})` : 'none'),
          row('Total', s.total),
        ),
        h('p', { class: 'muted' }, 'Percentiles appear once 50 players have finished a case.'),
        again,
      ),
    );
    this.root.append(modal);
  }
}
