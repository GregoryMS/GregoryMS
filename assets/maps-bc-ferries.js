(() => {
  'use strict';
  window.GregleBCFerries = ({ map }) => {
    const core = window.GregleBCFerriesCore;
    const ais = window.GregleVesselsCore;
    const provider = 'https://gregle-bc-ferries.square-rain-5ded.workers.dev';
    const vesselsURL = 'https://gregle-vessels.square-rain-5ded.workers.dev/vessels';
    const areas = ['-128,47,-121,52', '-134,50,-125,56'];
    const scheduleInterval = 30 * 60000;
    const serviceNotices = 'https://www.bcferries.com/current-conditions/service-notices';
    const output = document.getElementById('bc-ferries-layer-status');
    const show = document.getElementById('bc-ferries-fit');
    const terminalLayer = L.layerGroup(), vesselLayer = L.layerGroup();
    const terminals = new Map(), ships = new Map(), portMarkers = new Map(), shipMarkers = new Map();
    const portCredit = 'Timetables: <a href="https://www.bcferries.com/routes-fares/schedules" target="_blank" rel="noopener">BC Ferries</a>';
    const aisCredit = 'Ferry AIS: <a href="https://openwaters.io/ais/" target="_blank" rel="noopener">Open Waters</a>';
    const popup = L.popup({ className: 'bc-ferries-popup', maxWidth: 340, closeOnClick: false, autoPanPadding: [18, 26] });
    const terminalIcon = L.divIcon({ className: 'bc-ferry-terminal', iconSize: [27, 27], iconAnchor: [13, 13],
      html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13V7h14v6m-10-6V4h6v3M3 14l9-4 9 4-3 5H6l-3-5Zm9-4v9M3 21h18"/></svg>' });
    const vesselIcon = (size, body, hull, windows, details = '', variant = '') => L.divIcon({
      className: `bc-ferry-vessel ${variant}`.trim(), iconSize: size, iconAnchor: [size[0] / 2, size[1] * 0.72],
      html: `<svg viewBox="0 0 48 30" aria-hidden="true"><path class="bc-ferry-superstructure" d="${body}"/><path class="bc-ferry-hull" d="${hull}"/>
        <path class="bc-ferry-windows" d="${windows}"/>${details}</svg>`
    });
    const vesselIcons = {
      large: vesselIcon([44, 28], 'M2 20h6l2-5h5l3-5h12V6h5v6l4 3h3l2 5h2l-6 7H10Z',
        'M2 20h44l-6 7H10Z', 'M20 13h8m5 0h3M12 17h3m2 0h3m2 0h3m2 0h3m2 0h3m2 0h4',
        '<path class="bc-ferry-hull" d="M30 6h5v4h-5z"/>'),
      island: vesselIcon([37, 24], 'M2 20l4-3h8l3-5h4V8h9v4h4l3 5h5l4 3-6 6H8Z',
        'M2 20h44l-6 6H8Z', 'M23 10.5h5m-10 5h3m3 0h3m3 0h3M8 18h5m25 0h3'),
      local: vesselIcon([32, 23], 'M2 20l5-3h20l2-7h8l2 7h3l4 3-5 5H8Z',
        'M2 20h44l-5 5H8Z', 'M31 13h4m-5 3h6')
    };
    const visitingFerries = new Map([
      ['MV Coho', {
        operator: 'Black Ball Ferry Line',
        icon: vesselIcon([47, 30], 'M2 19h5l1-5h6v-3h18l2-3h6l3 6v4l3 1-6 8H9l-5-3Z',
          'M2 19h44l-6 8H9l-5-3Z', 'M10 16h3m3 0h3m3 0h3m3 0h3m3 0h5M35 11h4',
          '<path fill="#25282b" d="M19 4h7l-1 7h-7Z"/><path stroke="#d13c3e" stroke-width="1.8" d="M19 7h6"/><path stroke="#c32734" d="M7 25h34"/>',
          'bc-ferry-vessel--coho')
      }],
      ['Victoria Clipper V', {
        operator: 'FRS Clipper',
        icon: vesselIcon([43, 26], 'M2 19h5l2-5h5l3-4h14l6 2 5 6 4 1-6 5H7Z',
          'M2 19h44l-5 5H6ZM7 25h29l-3 1H9Z', 'M18 12.8h12l4 1.2M10 16.8h25l3 1',
          '<path fill="#d82f45" d="M9 19h14l-4 2h-9Zm25 0h11l-2 2H31Z"/>',
          'bc-ferry-vessel--clipper')
      }]
    ]);
    function iconForVessel(name) {
      const visiting = visitingFerries.get(name);
      if (visiting) return visiting.icon;
      if (/^(Coastal |Spirit of |Northern (Adventure|Expedition)|Queen of (Alberni|Coquitlam|Cowichan|New Westminster|Oak Bay|Surrey)$)/.test(name)) return vesselIcons.large;
      if (/^(Island |Salish |Northern Sea Wolf$|Malaspina Sky$|Skeena Queen$|Queen of )/.test(name)) return vesselIcons.island;
      return vesselIcons.local;
    }
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Etc/GMT+7', hour: '2-digit', minute: '2-digit' });
    const stamp = new Intl.DateTimeFormat('en-GB', { timeZone: 'Etc/GMT+7', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    let enabled = false, generation = 0, controller, aisTimer, timetableTimer, schedule, seasonal, fetchedAt;
    let scheduleTask, aisTask, scheduleError = false, aisError = false, scheduleNext = 0, aisNext = 0;
    let from = '', to = '', popupAnchor = '', day = core.today();
    const make = (tag, text, className) => {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      if (className) node.className = className;
      return node;
    };
    function link(text, href) {
      const node = make('a', text);
      node.href = href;
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
      return node;
    }
    function button(text, action) {
      const node = make('button', text);
      node.type = 'button';
      node.addEventListener('click', action);
      return node;
    }
    function load(url, timeout) {
      return fetch(url, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]) }).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response;
      });
    }
    function report() {
      const ports = terminals.size ? `${terminals.size} terminals` : scheduleError ? 'Terminals unavailable' : 'Loading terminals…';
      const fleet = aisError ? (ships.size ? `${ships.size} recent AIS positions · partial coverage` : 'AIS positions unavailable') :
        aisTask && !ships.size ? 'Loading AIS positions…' : `${ships.size} ferries reporting on AIS`;
      output.textContent = `${ports} · ${fleet}`;
    }
    function syncPorts(ports) {
      for (const terminal of ports.values()) {
        const existing = portMarkers.get(terminal.id);
        if (existing) { existing.setLatLng(terminal.point); continue; }
        const marker = L.marker(terminal.point, { icon: terminalIcon, title: terminal.name, alt: terminal.name, zIndexOffset: 500 });
        marker.on('click', () => select(terminal.id));
        marker.addTo(terminalLayer);
        portMarkers.set(terminal.id, marker);
      }
      for (const [id, marker] of portMarkers) {
        if (ports.has(id)) continue;
        marker.removeFrom(terminalLayer);
        portMarkers.delete(id);
      }
      terminals.clear();
      for (const [id, terminal] of ports) terminals.set(id, terminal);
      if (from && !terminals.has(from)) popup.remove();
      else if (to && !terminals.has(to)) to = '';
      syncSelection();
    }
    function syncSelection() {
      for (const [id, marker] of portMarkers) {
        const element = marker.getElement();
        const selected = id === from || id === to;
        element?.classList.toggle('bc-ferry-selected', selected);
        element?.setAttribute('aria-label', marker.options.title + (id === from ? ', origin terminal' : id === to ? ', destination terminal' : ''));
      }
    }
    async function fallbackPorts() {
      const response = await load('/data/drivebc-ferries.json', 8000);
      const data = await response.json();
      return new Map(data.ferries.filter(item => item.kind === 'coastal' && /^coastal\/250\d{4}$/.test(item.id)).map(item => {
        const id = item.id.split('/')[1];
        return [id, { id, name: core.portName(id, item.name), point: item.point }];
      }));
    }
    function refreshSchedules() {
      if (!enabled || document.hidden || scheduleTask || Date.now() < scheduleNext) return;
      const version = generation;
      scheduleTask = (async () => {
        const supplemental = load('/data/bc-ferries-seasonal.json', 8000).then(response => response.json())
          .then(data => { if (version === generation && data.routes) seasonal = data.routes; }).catch(() => {});
        try {
          const response = await load(provider + '/timetable', 14000);
          const data = core.read(await core.unzip(await response.arrayBuffer()));
          if (version !== generation) return;
          schedule = data;
          fetchedAt = Date.parse(response.headers.get('X-Timetable-Fetched'));
          scheduleError = false;
          scheduleNext = Date.now() + scheduleInterval;
          syncPorts(data.terminals);
        } catch {
          if (version !== generation) return;
          scheduleError = true;
          scheduleNext = Date.now() + 60000;
          if (!terminals.size) {
            try {
              const ports = await fallbackPorts();
              if (version === generation) syncPorts(ports);
            } catch {}
          }
        } finally {
          await supplemental;
          if (version === generation) {
            scheduleTask = null;
            report();
            if (from && map.hasLayer(popup)) renderSchedule();
          }
        }
      })();
    }

    function select(id, { anchor = id, focusHeading = false } = {}) {
      if (!from) from = id;
      else to = id === from ? '' : id;
      popupAnchor = anchor;
      renderSchedule(true, focusHeading);
    }
    popup.on('remove', () => {
      from = ''; to = ''; popupAnchor = '';
      syncSelection();
    });
    function renderSchedule(open = false, focusHeading = false) {
      if (!from || !terminals.has(from)) return;
      const origin = from, destination = to, date = day;
      const fallback = core.supplemental(origin).filter(id => terminals.has(id));
      const known = schedule ? core.destinations(schedule, origin) : new Set();
      const related = [...new Set([...known, ...fallback])].map(id => terminals.get(id)).filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name));
      const title = destination ? terminals.get(destination).name : terminals.get(origin).name;
      const wrapper = make('section', '', 'bc-ferry-card');
      const heading = make('h3', title);
      if (destination) wrapper.append(make('p', `From ${terminals.get(origin).name}`, 'bc-ferry-from'));
      wrapper.append(heading);
      const controls = make('div', '', 'bc-ferry-controls');
      const calendar = make('input');
      calendar.type = 'date'; calendar.value = date; calendar.setAttribute('aria-label', 'Sailing date');
      if (schedule?.start <= date && schedule?.end >= date) {
        calendar.min = schedule.start;
        calendar.max = schedule.end;
      }
      const changeDay = value => { if (value) { day = value; renderSchedule(); } };
      calendar.addEventListener('change', () => changeDay(calendar.value));
      const previous = button('‹', () => changeDay(core.addDays(date, -1)));
      const next = button('›', () => changeDay(core.addDays(date, 1)));
      previous.setAttribute('aria-label', 'Previous day'); next.setAttribute('aria-label', 'Next day');
      previous.disabled = Boolean(calendar.min && date <= calendar.min);
      next.disabled = Boolean(calendar.max && date >= calendar.max);
      controls.append(previous, calendar, next);
      wrapper.append(controls);
      const routeActions = make('div', '', 'bc-ferry-route-actions');
      if (destination) {
        routeActions.append(button('All departures', () => { to = ''; renderSchedule(true); }),
          button('Reverse route', () => { [from, to] = [to, from]; renderSchedule(true); }));
      } else {
        const chooser = make('select');
        chooser.setAttribute('aria-label', 'Destination terminal');
        chooser.append(new Option('Choose or tap a destination', ''));
        for (const terminal of related) chooser.append(new Option(terminal.name, terminal.id));
        chooser.addEventListener('change', () => {
          if (chooser.value) select(chooser.value, { anchor: popupAnchor, focusHeading: true });
        });
        if (related.length) routeActions.append(chooser);
      }
      wrapper.append(routeActions);
      const body = make('div', '', 'bc-ferry-departures');
      body.setAttribute('aria-live', 'polite');
      L.DomEvent.disableScrollPropagation(body);
      wrapper.append(body);
      const footer = make('div', '', 'bc-ferry-footer');
      const officialLink = destination && fallback.includes(destination) ? core.officialURL(origin, destination) : core.timetableURL;
      footer.append(link('BC Ferries schedules', officialLink), link('Service notices', serviceNotices));
      const freshness = Number.isFinite(fetchedAt) ? ` · timetable fetched ${stamp.format(fetchedAt)}` : '';
      wrapper.append(footer, make('p', `Scheduled times in Pacific Time${freshness}`, 'bc-ferry-meta'));
      const covered = schedule && date >= schedule.start && date <= schedule.end;
      const base = covered ? core.departures(schedule, origin, destination, date) : [];
      const extras = fallback.filter(id => (!destination || destination === id) && (!known.has(id) || !covered));
      function display(rows, gaps) {
        const board = make('table');
        const titles = board.createTHead().insertRow();
        for (const label of ['Depart', 'Arrive', destination ? 'Sailing' : 'Destination']) {
          const column = make('th', label); column.scope = 'col'; titles.append(column);
        }
        const listing = board.createTBody();
        for (const item of rows) {
          const row = listing.insertRow();
          row.insertCell().textContent = core.timeLabel(item.departure);
          row.insertCell().textContent = item.arrival === null ? '—' : core.timeLabel(item.arrival);
          const details = row.insertCell();
          const via = item.stops.map(id => terminals.get(id)?.name).filter(Boolean).join(', ');
          details.append(link(destination ? item.route.name || 'BC Ferries' : terminals.get(item.to).name, item.route.url));
          if (via || item.detail || item.request || item.note) {
            details.append(make('small', [via && `Via ${via}`, item.detail, item.request && 'On request', item.note].filter(Boolean).join(' · ')));
          }
        }
        body.replaceChildren();
        if (rows.length) body.append(board);
        if (gaps.length) {
          body.append(make('p', 'Check BC Ferries for times on these routes:'));
          const list = make('ul');
          for (const id of gaps) {
            const entry = make('li');
            entry.append(link(terminals.get(id).name, core.officialURL(origin, id))); list.append(entry);
          }
          body.append(list);
        }
        if (!rows.length && !gaps.length) {
          const message = destination && !known.has(destination) && !fallback.includes(destination) && schedule
            ? 'No direct sailing between these terminals in the published timetable.'
            : !schedule && scheduleError && !extras.length ? 'The timetable is temporarily unavailable.'
              : !covered && !extras.length ? 'This date is outside the published timetable.'
                : 'No sailings are scheduled for this date.';
          body.append(make('p', message));
        }
      }
      const gaps = [], other = [];
      for (const id of extras) {
        const rows = core.officialRows(seasonal?.[core.officialRoute(origin, id)], date, id, core.officialURL(origin, id));
        if (rows === null) gaps.push(id);
        else other.push(...rows);
      }
      display([...base, ...other].sort((a, b) => a.departure - b.departure), gaps);
      const point = terminals.get(popupAnchor)?.point || terminals.get(origin).point;
      if (!popup.getLatLng()?.equals(point)) popup.setLatLng(point);
      popup.setContent(wrapper);
      if (open && !map.hasLayer(popup)) popup.openOn(map);
      if (focusHeading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      syncSelection();

    }

    function vesselPopup(vessel) {
      const box = make('div', '', 'bc-ferry-card');
      box.append(make('h3', vessel.name));
      const visiting = visitingFerries.get(vessel.name);
      if (visiting) box.append(make('p', visiting.operator, 'bc-ferry-meta'));
      if (vessel.speed !== null) box.append(make('p', `Speed ${vessel.speed.toFixed(1)} kn`));
      if (vessel.course !== null) box.append(make('p', `Course ${Math.round(vessel.course)}°`));
      const minutes = Math.floor((Date.now() - vessel.updated) / 60000);
      box.append(make('p', `AIS position at ${clock.format(vessel.updated)} Pacific Time · ${minutes ? `${minutes} min ago` : 'less than a minute ago'}`, 'bc-ferry-meta'),
        make('p', `MMSI ${vessel.id} · ${vessel.source}`, 'bc-ferry-meta'));
      return box;
    }
    function syncShips() {
      const now = Date.now();
      for (const [id, ship] of ships) {
        if (now - ship.updated >= ais.maxAge) ships.delete(id);
      }
      for (const [id, marker] of shipMarkers) {
        if (ships.has(id)) continue;
        marker.removeFrom(vesselLayer); shipMarkers.delete(id);
      }
      for (const [id, ship] of ships) {
        const marker = shipMarkers.get(id);
        if (marker) {
          marker.setLatLng(ship.point);
          if (marker.isPopupOpen()) marker.setPopupContent(vesselPopup(ship));
          continue;
        }
        const next = L.marker(ship.point, { title: ship.name, alt: ship.name, icon: iconForVessel(ship.name), zIndexOffset: 400 });
        next.bindPopup(() => vesselPopup(ships.get(id)), { className: 'bc-ferries-popup', maxWidth: 290 });
        next.addTo(vesselLayer);
        shipMarkers.set(id, next);
      }
    }
    function refreshAIS() {
      if (!enabled || document.hidden || aisTask || Date.now() < aisNext) return;
      const version = generation;
      aisTask = (async () => {
        const results = await Promise.allSettled(areas.map(async box => {
          const response = await load(vesselsURL + '?bbox=' + box, 16000);
          return ais.read(await response.json());
        }));
        if (version !== generation) return;
        for (const result of results) {
          if (result.status !== 'fulfilled') continue;
          for (const vessel of result.value.vessels) {
            const name = core.ferryName(vessel);
            if (name && (ships.get(vessel.id)?.updated ?? 0) < vessel.updated) ships.set(vessel.id, { ...vessel, name });
          }
        }
        aisError = results.some(result => result.status === 'rejected' || result.value.limited);
        aisNext = Date.now() + 55000;
        aisTask = null;
        syncShips();
        report();
      })();
    }
    function fit(onlyWhenOutside = false) {
      const points = [...terminals.values()].map(port => port.point);
      const bounds = L.latLngBounds(points.length ? points : [[48.55, -132.15], [54.4, -123.05]]);
      if (onlyWhenOutside && (points.length ? points.some(point => map.getBounds().contains(point)) : bounds.contains(map.getCenter()) && map.getZoom() <= 10)) return;
      map.fitBounds(bounds, { padding: [34, 34], maxZoom: 9 });
    }
    show.addEventListener('click', () => fit());
    document.addEventListener('visibilitychange', () => {
      if (!enabled || document.hidden) return;
      syncShips();
      refreshSchedules();
      refreshAIS();
    });
    return {
      fit,
      setEnabled(on) {
        if (enabled === on) return;
        enabled = on;
        generation++;
        if (on) {
          controller = new AbortController();
          terminalLayer.addTo(map);
          vesselLayer.addTo(map);
          map.attributionControl?.addAttribution(portCredit).addAttribution(aisCredit);
          scheduleNext = 0; aisNext = 0;
          refreshSchedules(); refreshAIS(); report();
          aisTimer = setInterval(() => { syncShips(); refreshAIS(); report(); }, 60000);
          timetableTimer = setInterval(refreshSchedules, 60000);
        } else {
          controller?.abort(); clearInterval(aisTimer); clearInterval(timetableTimer);
          scheduleTask = null; aisTask = null;
          popup.remove(); terminalLayer.remove(); vesselLayer.remove(); vesselLayer.clearLayers(); shipMarkers.clear(); ships.clear();
          map.attributionControl?.removeAttribution(portCredit).removeAttribution(aisCredit);
        }
      }
    };
  };
})();
