const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const periods = import('../scripts/bc_ferries_periods.mjs');
const date = '2026-12-17';
const row = ['friday', 80000, 90000, '', ''];
const saved = [['20261201-20261231', [row]]];

test('a seasonal fallback needs a real date range and usable sailing times', async () => {
  const { coversToday } = await periods;
  for (const day of ['2026-12-01', date, '2026-12-31']) assert.ok(coversToday(saved, day));
  for (const day of ['2026-11-30', '2027-01-01']) assert.equal(coversToday(saved, day), false);
  for (const bad of [undefined, [], [['20261201-20270230', [row]]], [['20261201-20261231', []]],
    [['20261201-20261231', [['friday', 81000, 1000, '', '']]]], [['20261201-20261231', [null]]]]) {
    assert.equal(coversToday(bad, date), false);
  }
});

test('only a transport outage can use in-period saved data, even in a partial refresh', async () => {
  const { reconcile } = await periods;
  const previous = { A: saved, B: saved, C: saved, D: saved, E: saved };
  const fresh = [['20261217-20270131', [row]]];
  const outage = { message: 'HTTP 403', unavailable: true };
  const report = reconcile(['A', 'B', 'C', 'D', 'E', 'F'], previous, {
    results: { A: fresh, B: [] },
    failures: { C: outage, D: { message: 'Invalid markup', unavailable: false }, F: outage }
  }, date);
  assert.deepEqual(report.refreshed, ['A']);
  assert.deepEqual(report.saved, ['C']);
  assert.deepEqual(Object.keys(report.errors), ['B', 'D', 'E', 'F']);
  assert.deepEqual(report.routes, { ...previous, A: fresh });
  assert.deepEqual(previous.A, saved);
});

test('collector separates upstream unavailability from broken URLs and parser failures', async () => {
  const script = readFileSync(require.resolve('../scripts/collect_bc_ferries_seasonal.js'), 'utf8');
  const window = { GregleBCFerriesCore: {
    officialPairs: ['A', 'B', 'C', 'D'],
    officialTable() { throw Error('Timetable layout changed'); }
  }};
  const fetch = async path => new Response('', { status: {A:403, B:404, C:200, D:503}[path.at(-1)] });
  vm.runInNewContext(script, {window, document:{createElement:()=>({})}, fetch, AbortSignal, setTimeout:fn=>fn()});
  const { failures } = await window.collectBCFerriesSeasonal();
  assert.equal(failures.A.unavailable, true);
  assert.equal(failures.B.unavailable, false);
  assert.equal(failures.C.unavailable, false);
  assert.equal(failures.D.unavailable, true);
});
