// Render a case sheet as review markdown: node --experimental-strip-types scripts/case-table.ts 002 [part]
import { readFileSync } from 'node:fs';
import { BY_ID } from '../src/game/catalogue.ts';
import type { CaseAction, CaseSheet, Effect } from '../src/game/types.ts';
const [n, part = 'all'] = process.argv.slice(2);
const s = JSON.parse(readFileSync(`src/cases/case-${n}.json`, 'utf8')) as CaseSheet;
const m = (x: number) => (x >= 3600 ? `${x / 3600} h` : `${x / 60} min`);
const eff = (e?: Effect) => !e ? '' : [e.rateMult !== undefined ? `rate ×${e.rateMult}` : '', e.severity ? `severity ${e.severity > 0 ? '+' : ''}${e.severity}` : '', e.spo2 ? `SpO2 +${e.spo2}` : ''].filter(Boolean).join(', ');
const esc = (t: string) => t.replace(/\|/g, '/');
const cond = (w: NonNullable<CaseAction['when']>[number]) => [w.severityGte !== undefined ? `severity ≥ ${w.severityGte}` : '', w.done ? `after ${w.done.map((d) => BY_ID[d].label).join(' + ')}` : '', w.notDone ? `if not yet done: ${w.notDone.map((d) => BY_ID[d].label).join(' / ')}` : ''].filter(Boolean).join(', ');
const out: string[] = [];
const cand = (id: string) => s.candidates.find((c) => c.id === id)!.label;
const dispo = (id: string) => s.dispositions.find((c) => c.id === id)!.label;
if (part === 'all' || part === 'head') {
  const t = s.triage, v = t.vitals;
  out.push(`The answer is **${s.title}**. Correct disposition: **${dispo(s.correctDisposition)}**${s.partialDisposition?.length ? ` (half credit: ${s.partialDisposition.map(dispo).join(', ')})` : ''}.`, '');
  out.push('| Field | Value |', '| --- | --- |',
    `| Patient | ${t.age}-year-old ${t.sex === 'F' ? 'woman' : 'man'}, ${t.arrival.toLowerCase()} |`,
    `| Complaint | ${t.complaint} |`,
    `| Triage vitals | HR ${v.hr}, BP ${v.sbp}/${v.dbp}, RR ${v.rr}, SpO2 ${v.spo2}% on room air, T ${v.temp} °C |`,
    `| History line 1 | ${t.history[0]} |`, `| History line 2 | ${t.history[1]} |`,
    `| Candidates (${s.candidates.length}) | ${s.candidates.map((c) => c.label).join(', ')} |`,
    `| Dispositions | ${s.dispositions.map((d) => d.label).join(', ')} |`,
    `| Debrief teaching line | ${s.teaching} |`, '');
  const st = s.deterioration;
  out.push(`**Deterioration:** severity starts at ${st.start}, rises ${st.baseRatePerMin} per game minute, arrest at ${st.crashAt}.`, '');
  out.push('| Severity | Stage | HR | BP | RR | SpO2 | Look |', '| --- | --- | --- | --- | --- | --- | --- |');
  for (const g of st.stages) out.push(`| ${g.at}${g.at === st.start ? ' (arrival)' : ''} | ${g.label} | ${g.vitals.hr} | ${g.vitals.sbp}/${g.vitals.dbp} | ${g.vitals.rr} | ${g.vitals.spo2} | ${g.look} |`);
  out.push('');
}
if (part === 'all' || part === 'flags') {
  const flags: string[] = (s.reviewFlags ?? []).map((f) => `| Whole case | ${esc(f)} |`);
  for (const [id, a] of Object.entries(s.actions)) {
    if (a.flag) flags.push(`| ${BY_ID[id].label} | ${esc(a.flag)} |`);
    for (const w of a.when ?? []) if (w.override.flag) flags.push(`| ${BY_ID[id].label} (${cond(w)}) | ${esc(w.override.flag)} |`);
  }
  out.push(`**Flagged claims (${flags.length})**`, '', '| Item | Question for you |', '| --- | --- |', ...flags, '');
}
if (part === 'all' || part === 'path') {
  out.push(`**Shortest path** (${s.shortestPath.length} actions, par ${m(s.parClock_s)}): ${s.shortestPath.map((id, i) => `${i + 1}. ${BY_ID[id].label}`).join('; ')}; then commit ${cand(s.correctDx)} and ${dispo(s.correctDisposition)}.`, '');
  out.push(`**Required before commit:** ${s.required.map((g) => `${g.label} (${g.ids.map((i) => BY_ID[i].label).join(' or ')}; −${g.penalty ?? 100})`).join('; ')}.`, '');
}
if (part === 'all' || part === 'actions') {
  const order = ['history', 'exam', 'bedside', 'lab', 'micro', 'imaging', 'treatment', 'procedure', 'consult'];
  const rows = Object.entries(s.actions).sort((a, b) => order.indexOf(BY_ID[a[0]].category) - order.indexOf(BY_ID[b[0]].category));
  out.push(`**Authored actions (${rows.length})**`, '', '| Action | Class | Time | Result in | Effect | Result shown |', '| --- | --- | --- | --- | --- | --- |');
  for (const [id, a] of rows) {
    const e = BY_ID[id];
    let cls = a.class, ef = eff(a.effect), res = a.result;
    if (a.effectAt === 'result') ef += ef ? ' (when the result arrives)' : '';
    if (a.ifSeverityGte) { const o = a.ifSeverityGte.override; cls += `; ${o.class} if severity ≥ ${a.ifSeverityGte.threshold}`; }
    for (const w of a.when ?? []) { cls += `; **${w.override.class ?? a.class}** ${cond(w)}`; if (w.override.effect) ef += `${ef ? '; ' : ''}${cond(w)}: ${eff(w.override.effect)}`; if (w.override.result && w.override.result !== a.result) res += ` *(${cond(w)}: ${w.override.result})*`; }
    if (a.why) res += ` *Debrief: ${a.why}*`;
    const d = a.delay_s ?? e.delay_s;
    out.push(`| ${e.label} | ${cls} | ${m(a.time_s ?? e.time_s)} | ${d ? m(d) : ''} | ${ef} | ${esc(res)} |`);
  }
  out.push('', 'Every other catalogue action returns a bland normal default and counts as wasted (history and exam: neutral).');
}
console.log(out.join('\n'));
