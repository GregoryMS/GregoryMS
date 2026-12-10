((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GregleBCFerriesCore = api;
})(typeof window === 'object' ? window : globalThis, () => {
  'use strict';
  const DAY = 86400000;
  const timetableURL = 'https://www.bcferries.com/routes-fares/schedules';
  const hulloURL = 'https://hullo.com/schedule/';
  const hulloTerminals = new Map([
    ['hullo-nanaimo', { id: 'hullo-nanaimo', name: 'Nanaimo (Hullo)', point: [49.16162, -123.92365] }],
    ['hullo-vancouver', { id: 'hullo-vancouver', name: 'Vancouver (Hullo)', point: [49.29014, -123.11659] }]
  ]);
  function hulloDestination(from) {
    if (!hulloTerminals.has(from)) return;
    return from === 'hullo-nanaimo' ? 'hullo-vancouver' : 'hullo-nanaimo';
  }
  function hulloDepartures(schedule, from, day) {
    return (schedule?.ports[from]?.[day] ?? []).map(([departure, arrival, status, note]) => ({
      departure, arrival, status, note, to: hulloDestination(from), stops: [],
      route: { name: 'Hullo Ferries', url: hulloURL }
    }));
  }
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const files = ['stops', 'routes', 'trips', 'stop_times', 'calendar', 'calendar_dates', 'feed_info'];
  const decoder = new TextDecoder();
  const terminalNames = {
    2505783: 'Nanaimo (Departure Bay)', 2505784: 'Nanaimo (Duke Point)',
    2505785: 'Vancouver (Horseshoe Bay)', 2505791: 'Sunshine Coast (Langdale)',
    2505793: 'Sunshine Coast (Earls Cove)', 2505798: 'Keats Island (Keats Landing)',
    2505799: 'Gambier Island (New Brighton)', 2505802: 'Buckley Bay', 2505804: 'Campbell River',
    2505814: 'Cormorant Island (Alert Bay)', 2505833: 'Malcolm Island (Sointula)',
    2505835: 'Denman Island West', 2505845: 'Salt Spring Island (Fulford Harbour)',
    2505851: 'Gabriola Island (Descanso Bay)', 2505853: 'Pender Island (Otter Bay)',
    2505855: 'Saturna Island (Lyall Harbour)', 2505857: 'Galiano Island (Sturdies Bay)',
    2505859: 'Brentwood Bay', 2505866: 'Crofton', 2505869: 'Thetis Island (Preedy Harbour)',
    2505914: 'Penelakut Island (Telegraph Harbour)', 2505916: 'Salt Spring Island (Vesuvius Bay)',
    2505918: 'Mayne Island (Village Bay)', 2505920: 'Moresby Island (Alliford Bay)',
    2505924: 'Bella Bella (McLoughlin Bay)', 2505934: 'Graham Island (Skidegate)',
    2505936: 'Powell River (Saltery Bay)', 2506596: 'Keats Island (Eastbourne)'
  };
  const enrolledFleet = [
    ['Baynes Sound Connector', '316030644', 'BAYNES SOUND CONNECT'],
    ['Coastal Celebration', '316011409'], ['Coastal Inspiration', '316011408'],
    ['Coastal Renaissance', '316011407'], ['Island Aurora'], ['Island Discovery', '316039864'],
    ['Island Gwa̲’ya̲m', '316059032'], ['Island G̲wawis', '316047946'], ['Island K’asa'],
    ['Island K’ulut’a', '316046934'], ['Island Kwigwis', '316047555'],
    ['Island Nagalis', '316046819'], ['Island sarlequun', '316059031'], ['Island xwsaĺux̌ul', '316059023'],
    ['Kahloke', '316001236'], ['Klitsa', '316001235'], ['Kwuna'], ['Malaspina Sky', '316012774', 'Island Sky'],
    ['Northern Adventure', '316194000'], ['Northern Expedition', '316014054'], ['Northern Sea Wolf'],
    ['Pune’luxutth', '316009547', 'Kuper'], ['Quadra Queen II', '', 'QUADRA QUEEN 2'],
    ['Queen of Alberni', '316001245'], ['Queen of Capilano', '316001247'],
    ['Queen of Coquitlam', '316001249'], ['Queen of Cowichan', '316001251'],
    ['Queen of Cumberland', '316001252'], ['Queen of New Westminster', '', 'QUEEN OF NEW WESTMIN', 'QUEEN OF NEW WEST'],
    ['Queen of Oak Bay', '316001257'], ['Queen of Surrey', '316001262'],
    ['Quinitsa', '316001265'], ['Quinsam', '316001266'],
    ['Salish Eagle', '316030626'], ['Salish Heron', '316047943'], ['Salish Orca', '316030627'],
    ['Salish Raven', '316030628'], ['Skeena Queen', '316001267'],
    ['Spirit of British Columbia', '316001268', 'SPIRIT OF BC'],
    ['Spirit of Vancouver Island', '316001269', 'SPIRIT OF VI', 'SPIRIT OF VANCOUVER'],
    ['Ava Sarah'], ['Bowen Arrow', '316053465'], ['Lucille Julia'], ['Midcoaster'],
    ['MV Coho', '366929710'], ['Victoria Clipper V', '311001249'],
    ['Spuhéls', '316052439'], ['Sthuqi’', '316052438']
  ];
  const vesselKey = value => String(value ?? '').normalize('NFKD').toUpperCase().replace(/^M\/?V\s+/, '').replace(/[^A-Z0-9]/g, '');
  const fleetNames = new Map();
  const fleetIDs = new Map();
  for (const [name, id, ...aliases] of enrolledFleet) {
    for (const alias of [name, ...aliases]) fleetNames.set(vesselKey(alias), { name, id });
    if (id) fleetIDs.set(id, name);
  }
  function ferryName(vessel) {
    const verified = fleetIDs.get(vessel.id);
    if (verified) return verified;
    const match = fleetNames.get(vesselKey(vessel.name));
    return match && !match.id && /^31[6-9]/.test(vessel.id) ? match.name : '';
  }

  // Read only needed GTFS tables from the central directory. This also handles
  // ZIPs whose local headers omit sizes and use a data descriptor.
  async function unzip(buffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    let end = bytes.length - 22;
    const minimum = Math.max(0, end - 65535);
    while (end >= minimum && (view.getUint32(end, true) !== 0x06054b50 ||
      end + 22 + view.getUint16(end + 20, true) !== bytes.length)) end--;
    if (end < minimum) throw new Error('Invalid ferry timetable archive');
    let offset = view.getUint32(end + 16, true);
    const tables = {};
    for (let i = 0; i < view.getUint16(end + 10, true); i++) {
      if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw new Error('Invalid GTFS directory');
      const method = view.getUint16(offset + 10, true);
      const size = view.getUint32(offset + 20, true);
      const expanded = view.getUint32(offset + 24, true);
      const nameSize = view.getUint16(offset + 28, true);
      const local = view.getUint32(offset + 42, true);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameSize)).replace(/\.txt$/, '');
      offset += 46 + nameSize + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
      if (!files.includes(name)) continue;
      if (expanded > 8 * 1024 * 1024 || local + 30 > end || view.getUint32(local, true) !== 0x04034b50) throw new Error('Invalid GTFS entry');
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      if (start + size > end || ![0, 8].includes(method)) throw new Error('Unsupported GTFS entry');
      const content = bytes.subarray(start, start + size);
      const result = method === 0 ? content : new Uint8Array(await new Response(
        new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      ).arrayBuffer());
      if (result.length !== expanded) throw new Error('Incomplete GTFS entry');
      tables[name] = decoder.decode(result);
    }
    return tables;
  }

  function csv(text = '') {
    const rows = [];
    let row = [], value = '', quoted = false;
    for (let i = 0; i <= text.length; i++) {
      const character = text[i];
      if (character === '"') {
        if (quoted && text[i + 1] === '"') { value += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && (character === ',' || character === '\n' || character === undefined)) {
        row.push(value.replace(/\r$/, ''));
        value = '';
        if (character !== ',') {
          if (row.some(Boolean)) rows.push(row);
          row = [];
        }
      } else if (character !== undefined) value += character;
    }
    const fields = rows.shift();
    return fields ? rows.map(values => Object.fromEntries(fields.map((field, i) => [field, values[i] ?? '']))) : [];
  }
  const iso = value => /^\d{8}$/.test(value ?? '') ? value.replace(/^(\d{4})(\d\d)/, '$1-$2-') : '';
  const dateKey = time => new Date(time).toISOString().slice(0, 10);
  const addDays = (day, delta) => dateKey(Date.parse(day + 'T00:00Z') + delta * DAY);
  const today = (now = Date.now()) => dateKey(now - 7 * 3600000);
  function timeValue(value) {
    const fields = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(value);
    return fields ? Number(fields[1]) * 3600 + Number(fields[2]) * 60 + Number(fields[3]) : null;
  }
  function timeLabel(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return [hours % 24, minutes].map(value => String(value).padStart(2, '0')).join(':') + (hours >= 24 ? ` (+${Math.floor(hours / 24)}d)` : '');
  }
  const portName = (id, name) => terminalNames[id] || name.replace(/ Ferry Terminal$/, '');
  function routeURL(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && parsed.hostname === 'www.bcferries.com') return parsed.href;
    } catch (_) {}
    return timetableURL;
  }

  function read(tables) {
    const stops = new Map(csv(tables.stops).map(stop => [stop.stop_id, stop]));
    const routes = new Map(csv(tables.routes).filter(route => route.route_type === '4').map(route => [
      route.route_id, { name: route.route_long_name, url: routeURL(route.route_url) }
    ]));
    const trips = new Map(csv(tables.trips).filter(trip => routes.has(trip.route_id)).map(trip => [
      trip.trip_id, { service: trip.service_id, route: routes.get(trip.route_id), stops: [] }
    ]));
    const terminals = new Map();
    for (const stop of stops.values()) {
      if (stop.parent_station || stop.stop_id === '4258975' || !stop.stop_lat || !stop.stop_lon) continue;
      const lat = Number(stop.stop_lat), lng = Number(stop.stop_lon);
      if (lat < 47 || lat > 57 || lng < -136 || lng > -120 || !Number.isFinite(lat + lng)) continue;
      terminals.set(stop.stop_id, { id: stop.stop_id, name: portName(stop.stop_id, stop.stop_name), point: [lat, lng] });
    }
    for (const row of csv(tables.stop_times)) {
      const trip = trips.get(row.trip_id), stop = stops.get(row.stop_id);
      const id = stop?.parent_station || row.stop_id;
      if (!trip || !terminals.has(id)) continue;
      const arrival = timeValue(row.arrival_time || row.departure_time);
      const departure = timeValue(row.departure_time || row.arrival_time);
      trip.stops.push({ id, seq: Number(row.stop_sequence), arrival, departure, pickup: row.pickup_type, dropoff: row.drop_off_type });
    }
    const calendar = new Map(csv(tables.calendar).map(service => [
      service.service_id, { start: iso(service.start_date), end: iso(service.end_date), days: weekdays.map(day => service[day] === '1') }
    ]));
    const exceptions = new Map(csv(tables.calendar_dates).map(row => [row.service_id + iso(row.date), row.exception_type === '1']));
    const byPort = new Map([...terminals.keys()].map(id => [id, []]));
    for (const trip of trips.values()) {
      if (trip.stops.length < 2) continue;
      trip.stops.sort((a, b) => a.seq - b.seq);
      for (const [index, stop] of trip.stops.entries()) {
        if (index === trip.stops.length - 1 || stop.pickup === '1' || stop.departure === null) continue;
        byPort.get(stop.id).push({ trip, index });
      }
    }
    const info = csv(tables.feed_info)[0];
    const periods = [...calendar.values()];
    const start = iso(info?.feed_start_date) || periods.map(p => p.start).sort()[0];
    const end = iso(info?.feed_end_date) || periods.map(p => p.end).sort().at(-1);
    if (!terminals.size || !start || !end || ![...byPort.values()].some(rows => rows.length)) throw new Error('Incomplete ferry timetable');
    return { terminals, byPort, calendar, exceptions, start, end };
  }

  function active(schedule, service, day, weekday) {
    const exception = schedule.exceptions.get(service + day);
    if (exception !== undefined) return exception;
    const regular = schedule.calendar.get(service);
    return regular?.days[weekday] && regular.start <= day && regular.end >= day;
  }
  function destinations(schedule, from) {
    const ids = new Set();
    for (const { trip, index } of schedule.byPort.get(from) ?? []) {
      for (const stop of trip.stops.slice(index + 1)) {
        if (stop.id !== from && stop.dropoff !== '1') ids.add(stop.id);
      }
    }
    return ids;
  }
  function departures(schedule, from, to, day) {
    const rows = new Map();
    for (const daysBack of [0, 1]) {
      const serviceDay = daysBack ? addDays(day, -1) : day;
      const weekday = new Date(serviceDay + 'T00:00Z').getUTCDay();
      for (const { trip, index } of schedule.byPort.get(from) ?? []) {
        const boarding = trip.stops[index];
        const departure = boarding.departure - daysBack * 86400;
        if (departure < 0 || departure >= 86400 || !active(schedule, trip.service, serviceDay, weekday)) continue;
        const later = trip.stops.slice(index + 1);
        const arrivalIndex = to ? later.findIndex(stop => stop.id === to && stop.dropoff !== '1') : later.findLastIndex(stop => stop.id !== from && stop.dropoff !== '1');
        if (arrivalIndex < 0) continue;
        const arrival = later[arrivalIndex];
        const stops = later.slice(0, arrivalIndex).map(stop => stop.id);
        const time = arrival.arrival === null ? null : arrival.arrival - daysBack * 86400;
        const row = { departure, arrival: time, to: arrival.id, stops, route: trip.route,
          request: ['2', '3'].includes(boarding.pickup) || ['2', '3'].includes(arrival.dropoff) };
        rows.set(JSON.stringify([departure, time, row.to, stops, row.route.name, row.request]), row);
      }
    }
    return [...rows.values()].sort((a, b) => a.departure - b.departure || a.to.localeCompare(b.to));
  }
  const officialCodes = { 2505789: 'TSA', 2505783: 'NAN', 2505921: 'BEC', 2505924: 'PBB', 2505926: 'POF', 2505928: 'PPH', 2505932: 'SHW' };
  const advisoryTerminalIDs = {
    ...Object.fromEntries(Object.entries(officialCodes).map(([id, code]) => [code, id])),
    ALF: '2505920', ALR: '2505814', BKY: '2505802', BOW: '2505796',
    BTW: '2505859', CAM: '2505804', CFT: '2505866', CHM: '2505864', CMX: '2505800',
    COR: '2505843', DEP: '2505783', DNE: '2505838', DNM: '2505835', DUK: '2505784',
    ERL: '2505793', FUL: '2505845', GAB: '2505851', HRB: '2505808', HRN: '2505840',
    HSB: '2505785', KLE: '2505923', LNG: '2505791', MCN: '2505810', MIL: '2505868',
    NAH: '2505849', PEN: '2505914', PLH: '2505847', POB: '2505853', PPR: '2505930',
    PSB: '2505857', PSK: '2505934', PST: '2505855', PVB: '2505918', PWR: '2505812',
    QDR: '2505806', SLT: '2505936', SOI: '2505833', SWB: '2505787', TEX: '2505834',
    THT: '2505869', VES: '2505916', VSE: '2505916'
  };
  const serviceNotices = 'https://www.bcferries.com/current-conditions/service-notices';
  function advisoryTerminals(code, routeCodes) {
    if (code === 'SGI') return ['PLH', 'POB', 'PSB', 'PST', 'PVB'].map(key => advisoryTerminalIDs[key]);
    if (code === 'KTS') return ['2505798', '2506596']; // Keats Landing and Eastbourne
    if (code === 'GAM') return ['2505799']; // New Brighton
    if (code === 'CHE') code = 'CHM';
    if (code === 'KPR') code = 'PEN';
    if (code === 'DEN') code = routeCodes.includes('HRN') ? 'DNE' : 'DNM';
    return advisoryTerminalIDs[code] ? [advisoryTerminalIDs[code]] : [];
  }
  function indexAdvisories(data) {
    if (!Array.isArray(data?.notices)) throw new Error('BC Ferries service notices are unavailable');
    const byPort = new Map();
    for (const notice of data.notices) {
      if (!/^\d+$/.test(notice?.id) || !notice.title || !Array.isArray(notice.body) || !Array.isArray(notice.routes)) continue;
      const routes = notice.routes.flatMap(route => {
        if (!/^[A-Z]{3}(?:-[A-Z]{3})+$/.test(route?.code)) return [];
        const codes = route.code.split('-');
        const groups = codes.map(code => advisoryTerminals(code, codes));
        const params = new URLSearchParams({ serviceNoticeCode: notice.id, subscriptionRoute: route.code });
        return [{ groups, label: route.label, url: serviceNotices + '?' + params }];
      });
      const ports = new Set(routes.flatMap(route => route.groups.flat()));
      for (const id of ports) {
        if (!byPort.has(id)) byPort.set(id, []);
        byPort.get(id).push({ id: notice.id, title: notice.title, body: notice.body, routes });
      }
    }
    return byPort;
  }
  function advisoriesForRoute(byPort, origin, destination) {
    return (byPort.get(origin) ?? []).flatMap(notice => {
      // Match distinct published route groups without inferring scheduled sailings.
      const routes = notice.routes.filter(({ groups }) => groups.some((ports, index) =>
        ports.includes(origin) && (!destination || (origin !== destination &&
          groups.some((other, otherIndex) => otherIndex !== index && other.includes(destination))))));
      return routes.length ? [{ ...notice, routes }] : [];
    });
  }

  const central = ['2505921', '2505924', '2505926', '2505928', '2505932'];
  const missing = new Set(['2505921', '2505926', '2505932']);
  function supplemental(from) {
    if (from === '2505789') return ['2505783'];
    if (!central.includes(from)) return [];
    return central.filter(to => from !== to && (missing.has(from) || missing.has(to)));
  }
  const officialRoute = (from, to) => officialCodes[from] + '-' + officialCodes[to];
  const officialURL = (from, to) => timetableURL + '/seasonal/' + officialRoute(from, to);
  const compact = day => day.replace(/-/g, '');
  const datePeriod = /^20\d{6}-20\d{6}$/;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function labelledPeriod(label) {
    const dates = [...label.matchAll(/([A-Za-z]{3}) (\d{1,2}), (20\d{2})/g)];
    if (dates.length !== 2) return '';
    return dates.map(([, month, day, year]) =>
      year + String(months.indexOf(month) + 1).padStart(2, '0') + day.padStart(2, '0')).join('-');
  }
  function officialTable(root) {
    const table = root.querySelector('[data-schedule-day]')?.closest('table');
    if (!table) throw new Error('Official timetable table unavailable');
    const controls = root.querySelector('#tabs-2-Onward') || root;
    const current = [...controls.querySelectorAll('a[href="#dateRangeModal"]')].map(link =>
      link.textContent.trim().replace(/\s+/g, ' ')).find(label => labelledPeriod(label));
    const choices = [...root.querySelectorAll('a[href*="departureDate="]')].map(link => ({
      text: link.textContent.trim().replace(/\s+/g, ' '),
      period: new URL(link.getAttribute('href'), timetableURL).searchParams.get('departureDate')
    })).filter(item => datePeriod.test(item.period ?? ''));
    const period = choices.find(item => item.text === current)?.period || labelledPeriod(current || '');
    return { table, current: period, periods: [...new Set([period, ...choices.map(item => item.period)].filter(Boolean))].sort() };
  }
  function noteApplies(note, day) {
    const condition = /^(only on|not available on)\s*:?\s*(.*)$/i.exec(note);
    if (!condition) return true;
    const month = months[Number(day.slice(5, 7)) - 1];
    const number = Number(day.slice(8));
    const parts = condition[2].split(/[,;]|\band\b/i);
    const entries = parts.map(part => ({
      month: months.find(value => new RegExp(value + '[a-z]*', 'i').test(part)),
      days: [...part.matchAll(/\b(\d{1,2})\b/g)].map(x => Number(x[1]))
    }));
    if (entries.some(entry => !entry.days.length) || !entries.some(entry => entry.month)) return true;
    const monthFirst = /^[a-z]/i.test(condition[2].trim());
    if (!monthFirst) entries.reverse();
    let currentMonth = entries.find(entry => entry.month)?.month;
    const match = entries.some(entry => {
      currentMonth = entry.month || currentMonth;
      return currentMonth === month && entry.days.includes(number);
    });
    return /^only/i.test(condition[1]) ? match : !match;
  }
  function officialTime(text) {
    const match = /\b(\d{1,2}):([0-5]\d)\s*(am|pm)\b/i.exec(text);
    return match ? (Number(match[1]) % 12 + (/pm/i.test(match[3]) ? 12 : 0)) * 3600 + Number(match[2]) * 60 : null;
  }
  function readOfficialTimes(table) {
    let weekday = '';
    const rows = [];
    for (const row of table.querySelectorAll('tr[data-schedule-day], tr.schedule-table-row')) {
      const days = row.getAttribute('data-schedule-day');
      if (days) { weekday = days.toLowerCase(); continue; }
      if (row.cells.length < 5) continue;
      const [, dep, arr, , details] = row.cells;
      const departure = officialTime(dep.textContent);
      let arrival = officialTime(arr.textContent);
      if (departure === null) continue;
      const note = dep.querySelector('p.red-text')?.textContent.trim().replace(/\s+/g, ' ') || '';
      if (arrival !== null && arrival < departure) arrival += 86400;
      const detail = details.textContent.trim().replace(/\s+/g, ' ');
      rows.push([weekday, departure, arrival, detail && !/^non.stop$/i.test(detail) ? detail : '', note]);
    }
    return rows;
  }
  function officialRows(periods, day, to, url) {
    const key = compact(day);
    const period = periods?.find(([range]) => range.slice(0, 8) <= key && range.slice(9) >= key);
    if (!period) return null;
    const weekday = weekdays[new Date(day + 'T00:00Z').getUTCDay()];
    return period[1].filter(([days, , , , note]) => (days.includes(weekday) || /daily|every day/i.test(days)) && noteApplies(note, day))
      .map(([, departure, arrival, detail, note]) => ({ departure, arrival, detail, note, to, stops: [], route: { name: '', url } }));
  }
  const officialPairs = Object.keys(officialCodes).flatMap(from => supplemental(from).map(to => officialRoute(from, to)));
  return { unzip, read, today, addDays, timeLabel, portName, departures, destinations, ferryName, timetableURL, supplemental, officialRoute, officialURL, officialTable, officialRows, readOfficialTimes, officialPairs, noteApplies, hulloURL, hulloTerminals, hulloDestination, hulloDepartures, serviceNotices, indexAdvisories, advisoriesForRoute };
});
