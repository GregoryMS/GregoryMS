import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { reconcile } from './bc_ferries_periods.mjs';
import { chromium } from 'playwright';

const provider = 'https://gregle-bc-ferries.square-rain-5ded.workers.dev';
const headers = { 'User-Agent': 'GregleMaps/1.0 (+https://maps.gregle.uk/)' };
const root = new URL('../', import.meta.url);
const output = new URL('data/bc-ferries-seasonal.json', root);
const core = await readFile(new URL('assets/maps-bc-ferries-core.js', root), 'utf8');
const collector = await readFile(new URL('scripts/collect_bc_ferries_seasonal.js', root), 'utf8');
let previous = { routes: {} };
try { previous = JSON.parse(await readFile(output, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const origin = 'https://www.bcferries.com/';
  const index = await page.goto(origin + 'routes-fares/schedules', {
    waitUntil: 'domcontentloaded', timeout: 30000
  }).catch(error => console.warn(error.message));
  if (!index?.ok()) {
    await page.route(origin, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }), { times: 1 });
    await page.goto(origin);
  }
  let workerHits = 0;
  await page.route(origin + 'routes-fares/schedules/seasonal/**', async route => {
    let invalidMarkup = false, directStatus = 503;
    if (index?.ok()) {
      try {
        const direct = await route.fetch({ timeout: 10000 });
        if (direct.ok() && (await direct.text()).includes('data-schedule-day')) return route.fulfill({ response: direct });
        invalidMarkup = direct.ok();
        directStatus = direct.status();
      } catch (error) { console.warn('Direct timetable:', error.message); }
    }
    const url = new URL(route.request().url());
    const path = url.pathname.slice('/routes-fares/schedules'.length) + url.search;
    try {
      const response = await fetch(provider + path, { headers, signal: AbortSignal.timeout(18000) });
      if (response.ok) {
        const body = await response.text();
        if (body.includes('data-schedule-day')) {
          workerHits++;
          return route.fulfill({ contentType: 'text/html', body });
        }
        invalidMarkup = true;
      }
    } catch (error) { console.warn('Worker:', error.message); }
    if (invalidMarkup) return route.fulfill({ status: 422, body: 'Unrecognised timetable markup' });
    if (index?.ok()) return route.fulfill({ status: directStatus, body: 'Timetable unavailable' });
    await route.continue();
  });
  try {
    const response = await fetch(provider + '/today', { headers, signal: AbortSignal.timeout(18000) });
    if (!response.ok) throw Error(response.headers.get('X-Ferry-Error') || 'HTTP ' + response.status);
    const { date, routes } = await response.json();
    console.log('Verified daily API pairs for', date, Object.keys(routes).sort());
  } catch (error) { console.warn('Optional daily feed:', error.message); }
  await page.addScriptTag({ content: core });
  await page.addScriptTag({ content: collector });
  const { pairs, date, results, failures } = await page.evaluate(async () => ({
    pairs: window.GregleBCFerriesCore.officialPairs,
    date: window.GregleBCFerriesCore.today(),
    ...await window.collectBCFerriesSeasonal()
  }));
  console.log('Seasonal documents from Cloudflare:', workerHits);
  const { routes, refreshed, saved, errors } = reconcile(pairs, previous.routes, { results, failures }, date);
  const sorted = Object.fromEntries(Object.entries(routes).sort(([a], [b]) => a.localeCompare(b)));
  if (refreshed.length && JSON.stringify(previous.routes) !== JSON.stringify(sorted)) {
    await writeFile(output, JSON.stringify({ routes: sorted }) + '\n');
  }
  const report = [
    `BC Ferries seasonal schedules for ${date}: ${refreshed.length} fetched, ${saved.length} saved, ${Object.keys(errors).length} failed.`
  ];
  if (saved.length) {
    report.push('Live source unavailable. Retained previously published periods covering today for ' + saved.join(', '));
    console.warn('::warning::' + report[1]);
    for (const pair of saved) console.warn(pair, failures[pair].message);
  }
  if (Object.keys(errors).length) {
    report.push('Invalid timetable or no usable fallback for ' + Object.keys(errors).join(', '));
    console.error('Seasonal timetables requiring attention:', errors);
    process.exitCode = 1;
  }
  console.log(report[0]);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report.join('\n\n') + '\n');
} finally {
  await browser.close();
}
