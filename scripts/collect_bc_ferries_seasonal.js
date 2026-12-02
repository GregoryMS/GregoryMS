// Runs in a browser on the BC Ferries schedules origin.
window.collectBCFerriesSeasonal = async () => {
  const core = window.GregleBCFerriesCore;
  const results = {};
  const failures = {};
  const pending = [...core.officialPairs];
  async function table(path) {
    const response = await fetch(path, { signal: AbortSignal.timeout(16000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    return core.officialTable(template.content);
  }
  async function collect(pair) {
    const path = '/routes-fares/schedules/seasonal/' + pair;
    const first = await table(path);
    if (!first.current || !first.periods.length) throw new Error('No dated schedule periods');
    const periods = [];
    for (const period of first.periods) {
      const current = period === first.current ? first : await table(path + '?departureDate=' + period);
      if (current.current !== period) throw new Error('Incorrect timetable period ' + period);
      const rows = core.readOfficialTimes(current.table);
      periods.push([period, rows]);
    }
    if (!periods.some(([, rows]) => rows.length)) throw new Error('No sailing times in any period');
    return periods;
  }
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (pending.length) {
      const pair = pending.shift();
      try { results[pair] = await collect(pair); }
      catch (error) { failures[pair] = error.message; }
    }
  }));
  return { results, failures };
};
