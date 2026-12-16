import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const run = promisify(execFile);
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
  const index = await page.goto('https://www.bcferries.com/routes-fares/schedules', {
    waitUntil: 'domcontentloaded', timeout: 30000
  }).catch(error => console.warn(error.message));
  if (!index?.ok()) {
    console.warn('Schedules index unavailable:', index?.status(), 'Trying direct timetable downloads.');
    // The collector only needs a same-origin document for relative timetable URLs.
    // Serve an empty document locally so the schedules index cannot block a refresh.
    const origin = 'https://www.bcferries.com/';
    await page.route(origin, route => route.fulfill({
      contentType: 'text/html', body: '<!doctype html><title>Seasonal timetables</title>'
    }), { times: 1 });
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 30000 });
    // Download only public timetable HTML. Use curl for HTTP and Chromium for DOM parsing.
    await page.route(origin + 'routes-fares/schedules/seasonal/**', async route => {
      try {
        const { stdout } = await run('curl', [
          '--silent', '--show-error', '--location', '--proto', '=https',
          '--max-time', '25', '--write-out', '%{http_code}', route.request().url()
        ], { maxBuffer: 8 * 1024 * 1024 });
        await route.fulfill({
          status: Number(stdout.slice(-3)), contentType: 'text/html; charset=utf-8',
          body: stdout.slice(0, -3)
        });
      } catch (error) {
        console.warn('Timetable request failed:', error.message);
        await route.abort().catch(() => {});
      }
    });
  }
  await page.addScriptTag({ content: core });
  await page.addScriptTag({ content: collector });
  const { results, failures } = await page.evaluate(() => window.collectBCFerriesSeasonal());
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
