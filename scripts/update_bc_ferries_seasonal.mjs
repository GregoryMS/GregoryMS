import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const provider = 'https://gregle-bc-ferries.square-rain-5ded.workers.dev';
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
  // Keep downloaded markup inert. Only the local collector runs in this document.
  await page.route(origin, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }), { times: 1 });
  await page.goto(origin);
  let workerHits = 0;
  await page.route(origin + 'routes-fares/schedules/seasonal/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.slice('/routes-fares/schedules'.length) + url.search;
    try {
      const response = await fetch(provider + path, { signal: AbortSignal.timeout(18000) });
      if (response.ok) {
        const body = await response.text();
        if (body.includes('data-schedule-day')) {
          workerHits++;
          return route.fulfill({ contentType: 'text/html', body });
        }
      }
    } catch (error) { console.warn('Worker:', error.message); }
    await route.continue();
  });
  try {
    const response = await fetch(provider + '/today', { signal: AbortSignal.timeout(18000) });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const { date, routes } = await response.json();
    console.log('Verified daily API pairs for', date, Object.keys(routes).sort());
  } catch (error) { console.warn('Optional daily feed:', error.message); }
  await page.addScriptTag({ content: core });
  await page.addScriptTag({ content: collector });
  const { results, failures } = await page.evaluate(() => window.collectBCFerriesSeasonal());
  console.log('Seasonal documents from Cloudflare:', workerHits);
  const routes = Object.fromEntries(Object.entries({ ...previous.routes, ...results }).sort(([a], [b]) => a.localeCompare(b)));
  if (Object.keys(results).length && JSON.stringify(previous.routes) !== JSON.stringify(routes)) {
    await writeFile(output, JSON.stringify({ routes }) + '\n');
  }
  console.log(`Updated ${Object.keys(results).length} seasonal schedules.`);
  if (Object.keys(failures).length) {
    console.error('Seasonal timetables that could not be refreshed:', failures);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
