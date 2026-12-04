import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const source = 'https://hullo.com/schedule/';
const output = new URL('../data/hullo-schedule.json', import.meta.url);
const terminalIDs = new Map([['Nanaimo', 'hullo-nanaimo'], ['Vancouver', 'hullo-vancouver']]);
const statuses = new Set(['sailing', 'warning', 'not_sailing']);

function seconds(time) {
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return clock ? Number(clock[1]) * 3600 + Number(clock[2]) * 60 : NaN;
}

export function readCalendar(html) {
  const embedded = /^\s*window\.schedules\s*=\s*(\[.*\]);\s*$/m.exec(html);
  if (!embedded) throw new Error('Hullo’s published sailing calendar is missing');
  const ports = Object.fromEntries([...terminalIDs.values()].map(id => [id, {}]));
  const dates = new Set();
  for (const row of JSON.parse(embedded[1])) {
    const id = terminalIDs.get(row.port);
    const date = row.date;
    const departure = seconds(row.time_departure), arrival = seconds(row.time_return);
    if (!id || !/^20\d{2}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        !Number.isFinite(departure + arrival) || !statuses.has(row.status)) {
      throw new Error('Hullo’s published sailing calendar contains an invalid sailing');
    }
    dates.add(date);
    const sailing = [departure, arrival < departure ? arrival + 86400 : arrival, row.status];
    const note = typeof row.info === 'string' ? row.info.trim().replace(/\s+/g, ' ').slice(0, 280) : '';
    if (note) sailing.push(note);
    (ports[id][date] ??= []).push(sailing);
  }
  if (Object.values(ports).some(days => !Object.keys(days).length)) throw new Error('Hullo’s sailing calendar is missing a direction');
  for (const [port, days] of Object.entries(ports)) {
    ports[port] = Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b)).map(([date, sailings]) =>
      [date, sailings.sort((a, b) => a[0] - b[0])]));
  }
  const sortedDates = [...dates].sort();
  return { start: sortedDates[0], end: sortedDates.at(-1), ports };
}

async function main() {
  const response = await fetch(source, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Hullo calendar request returned HTTP ${response.status}`);
  const calendar = readCalendar(await response.text());
  const today = new Date(Date.now() - 7 * 3600000).toISOString().slice(0, 10);
  if (calendar.end < today) throw new Error('Hullo’s sailing calendar has expired');
  const next = JSON.stringify(calendar) + '\n';
  const previous = await readFile(output, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  if (next !== previous) await writeFile(output, next);
  console.log(`Hullo sailing calendar ${calendar.start} to ${calendar.end}${next === previous ? ' (unchanged)' : ''}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
