// Sanity checks for case sheets: every action id exists, the shortest path is
// winnable, a do-nothing run crashes, and replay matches the live sim.
import { readFileSync, readdirSync } from 'node:fs';
import { BY_ID } from '../src/game/catalogue.ts';
import { Sim, replay } from '../src/game/sim.ts';
import { scoreSim } from '../src/game/scoring.ts';
import type { CaseSheet } from '../src/game/types.ts';

let failed = 0;
const fail = (m: string) => { failed++; console.error('FAIL', m); };

for (const f of readdirSync('src/cases').filter((f) => f.endsWith('.json'))) {
  const sheet = JSON.parse(readFileSync(`src/cases/${f}`, 'utf8')) as CaseSheet;
  const whenIds = Object.values(sheet.actions).flatMap((a) => (a.when ?? []).flatMap((w) => [...(w.done ?? []), ...(w.notDone ?? [])]));
  for (const id of [...Object.keys(sheet.actions), ...sheet.shortestPath, ...sheet.required.flatMap((g) => g.ids), ...whenIds])
    if (!BY_ID[id]) fail(`${f}: unknown action ${id}`);
  if (!sheet.candidates.some((c) => c.id === sheet.correctDx)) fail(`${f}: correctDx not in candidates`);
  if (sheet.candidates.length < 10 || sheet.candidates.length > 12) fail(`${f}: ${sheet.candidates.length} candidates`);

  // Shortest path, waiting for every result, then commit.
  const sim = new Sim(sheet);
  for (const id of sheet.shortestPath) {
    // Wait for any result this step's conditions depend on.
    const deps = (sheet.actions[id]?.when ?? []).flatMap((w) => [...(w.done ?? []), ...(w.notDone ?? [])]);
    while (sim.pending.some((p) => deps.includes(p.id)) && sim.status === 'running') sim.waitForNext();
    sim.act(id);
  }
  // Wait for results that come back within the case (cultures don't).
  const soon = () => sim.pending.some((p) => p.readyAt - sim.clock < 3 * 3600);
  while (soon() && sim.status === 'running') sim.waitForNext();
  sim.commit(sheet.correctDx, sheet.correctDisposition);
  const s = scoreSim(sim);
  console.log(`${f} shortest path: clock ${(s.clock_s / 60).toFixed(1)} min, severity ${sim.severity.toFixed(0)}, score ${s.total} ${s.rank}`);
  if (s.crashed) fail(`${f}: shortest path crashes`);
  if (s.rank !== 'Professor') fail(`${f}: shortest path ranks ${s.rank}`);

  const re = replay(sheet, sim.log, sim.commitInfo);
  if (scoreSim(re).total !== s.total) fail(`${f}: replay score differs`);

  for (const id of sheet.shortestPath) {
    const c = sheet.actions[id]?.class;
    if (c !== 'key' && c !== 'useful') fail(`${f}: shortest path step ${id} is ${c ?? 'unauthored'}`);
  }
  if (process.env.UNAUTHORED) {
    const un = Object.values(BY_ID).filter((e) => !sheet.actions[e.id]).map((e) => e.id);
    console.log(`${f} unauthored (${un.length}): ${un.join(' ')}`);
  }

  // Doing nothing should crash, and tell us when.
  const idle = new Sim(sheet);
  idle.advanceTo(10 * 3600);
  if (idle.status !== 'crashed') fail(`${f}: idle patient never crashes`);
  else console.log(`${f} untreated crash at ${(idle.crashClock! / 60).toFixed(0)} min (${(idle.crashClock! / sheet.clockRate / 60).toFixed(1)} real min)`);

  // Shotgun: order a lot of labs and imaging, never treat.
  const shot = new Sim(sheet);
  for (const id of ['lab_cbc', 'lab_bmp', 'lab_ddimer', 'lab_trop', 'img_cxr', 'img_cta_aorta', 'img_vq', 'tx_abx_broad', 'tx_gtn']) shot.act(id);
  while (shot.pending.length && shot.status === 'running') shot.waitForNext();
  const ss = scoreSim(shot);
  console.log(`${f} shotgun run: ${shot.status}, score ${ss.total} ${ss.rank}`);
}
if (failed) process.exit(1);
console.log('ok');
