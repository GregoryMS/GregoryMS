const assert = require('node:assert/strict');
const test = require('node:test');
const core = require('../assets/maps-bc-ferries-core.js');

const tables = {
  stops: 'stop_id,stop_name,stop_lat,stop_lon,parent_station\nA,Origin,49,-123,\nberth,Origin berth,49,-123,A\nB,Intermediate,49,-124,\nC,Destination,49,-125,',
  routes: 'route_id,route_type,route_long_name\nR,4,"Ferry, north"',
  trips: 'trip_id,route_id,service_id\nT,R,D\nU,R,N',
  stop_times: 'trip_id,stop_id,stop_sequence,departure_time,arrival_time,pickup_type,drop_off_type\nT,berth,1,07:45:00,07:45:00,0,1\nT,B,2,08:05:00,08:04:00,0,0\nT,C,3,09:00:00,09:00:00,1,0\nU,berth,1,25:00:00,25:00:00,0,1\nU,C,2,27:00:00,27:00:00,1,0',
  calendar: 'service_id,start_date,end_date,sunday,monday,tuesday,wednesday,thursday,friday,saturday\nD,20261201,20261231,1,1,1,1,1,1,1\nN,20261201,20261231,0,0,1,0,0,0,0',
  calendar_dates: 'service_id,date,exception_type\nD,20261203,2',
  feed_info: 'feed_start_date,feed_end_date\n20261201,20261231'
};
test('ferry transfers by berth use terminal IDs and route schedules include intermediate stops', () => {
  const schedule = core.read(tables);
  assert.deepEqual([...schedule.terminals.keys()], ['A', 'B', 'C']);
  assert.deepEqual([...core.destinations(schedule, 'A')], ['B', 'C']);
  const rows = core.departures(schedule, 'A', 'C', '2026-12-02');
  assert.deepEqual(rows.map(row => core.timeLabel(row.departure)), ['01:00', '07:45']);
  assert.deepEqual(rows[1].stops, ['B']);
  assert.equal(rows[1].route.name, 'Ferry, north');
  assert.equal(core.timeLabel(core.departures(schedule, 'A', 'B', '2026-12-02')[0].arrival), '08:04');
  assert.equal(core.departures(schedule, 'A', 'C', '2026-12-03').length, 0);
  assert.equal(core.departures(schedule, 'C', 'A', '2026-12-02').length, 0);
});
test('published seasonal notes limit or exclude sailings by date', () => {
  const aside = [['20261202-20270203', [
    ['monday', 59400, 66600, '', 'Only on Dec 21, 28'],
    ['monday', 32400, 34200, 'Via Shearwater', 'Not Available on: 21 Dec']
  ]]];
  assert.deepEqual(core.officialRows(aside, '2026-12-21', 'C', core.timetableURL).map(row => row.departure), [59400]);
  assert.deepEqual(core.officialRows(aside, '2026-12-07', 'C', core.timetableURL).map(row => row.departure), [32400]);
  assert.equal(core.officialRows(aside, '2027-02-05', 'C', core.timetableURL), null);
  assert.equal(core.supplemental('2505783').includes('2505789'), false);
});
test('service notices flag affected terminals and match either direction of a selected route', () => {
  const notices = core.indexAdvisories({ notices: [
    { id: '101', title: 'Berth maintenance', body: ['Expect a changed boarding location.'], routes: [
      { code: 'HSB-DEP', label: 'Horseshoe Bay – Departure Bay' },
      { code: 'HSB-BOW', label: 'Horseshoe Bay – Snug Cove' }
    ] },
    { id: '102', title: 'Ramp work', body: ['A temporary ramp is in use.'], routes: [
      { code: 'HRN-DEN', label: 'Hornby Island – Denman Island East' }
    ] },
    { id: '103', title: 'Schedule change', body: ['Consult the revised timetable.'], routes: [
      { code: 'TSA-SGI', label: 'Tsawwassen – Southern Gulf Islands' }
    ] }
  ] });
  assert.deepEqual([...notices.get('2505785')].map(note => note.id), ['101']);
  assert.equal(core.advisoriesForRoute(notices, '2505785')[0].routes.length, 2);
  const [advisory] = core.advisoriesForRoute(notices, '2505783', '2505785');
  assert.deepEqual(advisory.body, ['Expect a changed boarding location.']);
  assert.equal(advisory.routes[0].url, core.serviceNotices + '?serviceNoticeCode=101&subscriptionRoute=HSB-DEP');
  assert.deepEqual(core.advisoriesForRoute(notices, '2505783', '2505796'), []);
  assert.equal(notices.has('2505838'), true);
  assert.equal(notices.has('2505835'), false);
  assert.equal(core.advisoriesForRoute(notices, '2505789', '2505918')[0].id, '103');
  assert.equal(notices.has('hullo-nanaimo'), false);
  assert.equal(core.indexAdvisories({ notices: [] }).size, 0);
});
test('ferry AIS matches the registered vessels by MMSI and ignores namesakes', () => {
  assert.equal(core.ferryName({ id: '316030644', name: 'BAYNES SOUND CONNECT' }), 'Baynes Sound Connector');
  assert.equal(core.ferryName({ id: '316059032', name: '' }), 'Island Gwa̲’ya̲m');
  assert.equal(core.ferryName({ id: '316001999', name: 'SPIRIT OF BC' }), '');
  assert.equal(core.ferryName({ id: '366929710', name: 'COHO' }), 'MV Coho');
  assert.equal(core.ferryName({ id: '311001249', name: 'VICTORIA CLIPPER V' }), 'Victoria Clipper V');
  assert.equal(core.ferryName({ id: '316099001', name: 'COHO' }), '');
  assert.equal(core.ferryName({ id: '316099002', name: 'VICTORIA CLIPPER V' }), '');
  assert.equal(core.ferryName({ id: '316052439', name: 'SPUHELS' }), 'Spuhéls');
  assert.equal(core.ferryName({ id: '316052438', name: 'STHUQI' }), 'Sthuqi’');
  assert.equal(core.ferryName({ id: '316099003', name: 'SPUHELS' }), '');
  assert.equal(core.today(Date.parse('2026-12-02T06:59Z')), '2026-12-01');
});

test('Hullo calendar supplies directional rows with cancellations and next-day arrivals', async () => {
  const { readCalendar } = await import('../scripts/update_hullo_schedule.mjs');
  const sailings = [
    { port: 'Vancouver', date: '2026-12-04', time_departure: '23:00', time_return: '00:20', status: 'sailing' },
    { port: 'Nanaimo', date: '2026-12-04', time_departure: '07:00', time_return: '08:20', status: 'not_sailing', info: 'Adverse weather' },
    { port: 'Vancouver', date: '2026-12-04', time_departure: '09:00', time_return: '10:20', status: 'warning', info: 'Weather advisory' }
  ];
  const embed = rows => `<script>\nwindow.schedules = ${JSON.stringify(rows)};\n</script>`;
  const schedule = readCalendar(embed(sailings));
  const fromVancouver = core.hulloDepartures(schedule, 'hullo-vancouver', '2026-12-04');
  assert.deepEqual(fromVancouver.map(row => core.timeLabel(row.departure)), ['09:00', '23:00']);
  assert.equal(core.timeLabel(fromVancouver[1].arrival), '00:20 (+1d)');
  assert.equal(fromVancouver[0].status, 'warning');
  assert.equal(fromVancouver[1].to, 'hullo-nanaimo');
  const [fromNanaimo] = core.hulloDepartures(schedule, 'hullo-nanaimo', '2026-12-04');
  assert.equal(fromNanaimo.to, 'hullo-vancouver');
  assert.equal(fromNanaimo.status, 'not_sailing');
  assert.equal(fromNanaimo.note, 'Adverse weather');
  assert.equal(fromNanaimo.route.url, core.hulloURL);
  assert.deepEqual(core.hulloDepartures(schedule, 'hullo-nanaimo', '2026-12-05'), []);
  assert.throws(() => readCalendar(embed(sailings.slice(0, 1))), /missing a direction/);
});

test('multi-terminal ferry advisories reach every relevant terminal and retain operator links', () => {
  const data = [
    ['8804285263624', 'CHE-THT-KPR', 'Chemainus – Thetis – Penelakut', ['2505864', '2505869', '2505914']],
    ['8804285165320', 'GAM-KTS-LNG', 'Gambier – Keats – Langdale', ['2505799', '2505798', '2506596', '2505791']],
  ];
  const notices = core.indexAdvisories({ notices: data.map(([id, code, label]) =>
    ({ id, title: 'Service update', body: ['See details.'], routes: [{ code, label }] })) });
  for (const [id, code, label, ports] of data) {
    for (const port of ports) {
      assert.deepEqual(notices.get(port).map(notice => notice.id), [id]);
      const [notice] = core.advisoriesForRoute(notices, port);
      assert.equal(notice.routes[0].label, label);
      assert.equal(new URL(notice.routes[0].url).searchParams.get('subscriptionRoute'), code);
    }
  }
  for (const [from, to, id] of [
    ['2505864', '2505869', '8804285263624'], ['2505869', '2505914', '8804285263624'],
    ['2505798', '2505791', '8804285165320'], ['2505799', '2506596', '8804285165320'],
  ]) {
    assert.equal(core.advisoriesForRoute(notices, from, to)[0].id, id);
    assert.equal(core.advisoriesForRoute(notices, to, from)[0].id, id);
  }
  assert.deepEqual(core.advisoriesForRoute(notices, '2505798', '2506596'), []);
  assert.deepEqual(core.advisoriesForRoute(notices, '2505869', '2505791'), []);
  assert.equal(notices.has('2505787'), false);
});
