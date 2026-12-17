// A published seasonal schedule is a dated fallback, never a live observation.
function validDay(day) {
  if (!/^20\d{6}$/.test(day)) return false;
  const iso = day.slice(0, 4) + '-' + day.slice(4, 6) + '-' + day.slice(6);
  const time = Date.parse(iso);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(iso);
}

function validSailing(row) {
  if (!Array.isArray(row) || row.length !== 5) return false;
  const [days, departure, arrival, detail, note] = row;
  return typeof days === 'string' && /monday|tuesday|wednesday|thursday|friday|saturday|sunday|daily|every day/i.test(days) &&
    Number.isInteger(departure) && departure >= 0 && departure < 86400 &&
    Number.isInteger(arrival) && arrival > departure && arrival - departure <= 86400 &&
    typeof detail === 'string' && typeof note === 'string';
}

export function coversToday(periods, date) {
  if (!Array.isArray(periods)) return false;
  const today = date.replaceAll('-', '');
  let covered = false;
  for (const period of periods) {
    if (!Array.isArray(period) || period.length !== 2) return false;
    const [range, rows] = period;
    if (typeof range !== 'string' || !/^20\d{6}-20\d{6}$/.test(range)) return false;
    const [start, end] = range.split('-');
    if (!validDay(start) || !validDay(end) || start > end || !Array.isArray(rows) || !rows.every(validSailing)) return false;
    if (start <= today && today <= end && rows.length) covered = true;
  }
  return covered;
}

export function reconcile(pairs, previous, {results, failures}, date) {
  const routes = { ...previous }, refreshed = [], saved = [], errors = {};
  for (const pair of pairs) {
    const failure = failures[pair];
    if (failure?.unavailable && coversToday(previous[pair], date)) {
      saved.push(pair);
    } else if (failure || !coversToday(results[pair], date)) {
      errors[pair] = failure?.message || 'Missing or invalid schedule for ' + date;
    } else {
      routes[pair] = results[pair];
      refreshed.push(pair);
    }
  }
  return {routes, refreshed, saved, errors};
}
