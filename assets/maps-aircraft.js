(() => {
  'use strict';
  window.GregleAircraft = ({ map, notify }) => {
    const core = window.GregleAircraftCore;
    const infoCard = window.GregleMapInfoCard?.({feature:'aircraft',onClose:()=>map.closePopup()});
    const output = document.getElementById('aircraft-layer-status'), refresh = document.getElementById('aircraft-refresh');
    document.getElementById('aircraft-altitude-gradient').style.background = core.altitudeGradient;
    document.getElementById('aircraft-altitude-neutral').style.background = core.neutralColour;
    const group = L.layerGroup(), displayed = new Map(), pathGroup = L.layerGroup();
    const histories = new Map(), tracks = new Map();
    const historyToggle = document.getElementById('aircraft-history'), historyPreference = 'gregle-maps-aircraft-history';
    let historyEnabled = true, trackTimer;
    try { historyEnabled = localStorage.getItem(historyPreference) !== 'off'; } catch {}
    if (historyToggle) historyToggle.checked = historyEnabled;
    let selectedAircraft = null, pinnedAircraft = null, hoveredAircraft = null, hoverTimer, trackRequest = null, trackVersion = 0, trackRetryAt = 0, pathState = '';
    const credit = 'Aircraft: <a href="https://pocketworld.org/api" target="_blank" rel="noopener">PocketWorld</a> / <a href="https://adsb.fi" target="_blank" rel="noopener">adsb.fi</a> / <a href="https://opensky-network.org" target="_blank" rel="noopener">OpenSky</a> / <a href="https://adsb.lol" target="_blank" rel="noopener">ADSB.lol</a>';
    const endpoint = 'https://gregle-aircraft.square-rain-5ded.workers.dev/aircraft', interval = 15000;
    let enabled = false, suspended = false, active, snapshot, timer, expiryTimer, version = 0, nextRequest = 0, retryAt = 0, serverRetryAt = 0, failures = 0, lastRequestArea = '', lastInterval = interval;
    const bounds = () => { const b = map.getBounds(); return [b.getWest(), Math.max(-85.05113, b.getSouth()), b.getEast(), Math.min(85.05113, b.getNorth())]; };
    const report = (message, error = false) => { output.textContent = message; output.dataset.state = error ? 'error' : 'ready'; refresh.textContent = failures ? 'Retry aircraft' : 'Refresh aircraft'; };
    const make = (tag, text, className) => { const el = document.createElement(tag); if (text) el.textContent = text; if (className) el.className = className; return el; };
    const clock = time => new Date(time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const symbols = {
      airliner: { label: 'Aircraft', shape: '<path d="M14 2h4l1 11 10 6v3l-10-4v8l4 3v2l-7-2-7 2v-2l4-3v-8L3 22v-3l10-6Z"/>' },
      'regional-jet': { label: 'Regional jet', shape: '<path d="M16 2q2 1 2 5v6l9 5 3-2v5l-12-4v9l6 1v3l-8-1-8 1v-3l6-1v-9L2 21v-5l3 2 9-5V7q0-4 2-5Z"/><path d="M9 13h2v7H9zm12 0h2v7h-2z"/>' },
      'widebody-jet': { label: 'Widebody twinjet', shape: '<path d="M16 1q3 0 3 5v6l11 8v2l-11-4-.5 7 5.5 3v2l-8-1-8 1v-2l5.5-3L13 18 2 22v-2l11-8V6q0-5 3-5Z"/><rect x="6" y="12" width="4" height="8" rx="1.6"/><rect x="22" y="12" width="4" height="8" rx="1.6"/>' },
      'three-engine-jet': { label: 'Three-engine jet', shape: '<path d="M16 1q2.5 0 2.5 5v6L30 19v3l-11.5-4-.5 6 7 3v3l-9-2-9 2v-3l7-3-.5-6L2 22v-3l11.5-7V6q0-5 2.5-5Z"/><rect x="7" y="13" width="3.5" height="7" rx="1.5"/><rect x="21.5" y="13" width="3.5" height="7" rx="1.5"/><path d="M16 23v6" class="aircraft-detail"/>' },
      'four-engine-jet': { label: 'Four-engine jet', shape: '<path d="M16 1q3.5 0 3.5 5v6L31 21v2l-11.5-4.5-.5 7L24 28v2l-8-1-8 1v-2l5-2.5-.5-7L1 23v-2l11.5-9V6q0-5 3.5-5Z"/><path d="M5 15h2.5v7H5zm4.5-3.5H12V19H9.5zm10.5 0h2.5V19H20zm4.5 3.5H27v7h-2.5z"/>' },
      'business-jet': { label: 'Business jet', shape: '<path d="M16 2q2.4 1 2.4 5v7l11 7v2l-11-4.5V27l5.6 1v2l-8-1.1-8 1.1v-2l5.6-1v-8.5L2.6 23v-2l11-7V7q0-4 2.4-5Z"/><rect x="9.8" y="19.5" width="3.2" height="8.5" rx="1.5"/><rect x="19" y="19.5" width="3.2" height="8.5" rx="1.5"/>' },
      'small-plane': { label: 'Small plane', shape: '<path d="M14.5 6Q16 2 17.5 6L18 12l12 1v4l-12-.5-.5 9.5 5 2v2L16 29l-6.5 1v-2l5-2-.5-9.5L2 17v-4l12-1Z"/><path d="M11 5h10" class="aircraft-detail"/>' },
      'twin-piston': { label: 'Twin piston', shape: '<path d="M14 5q2-3 4 0l1 7 10 1 1 4-11-.5-.5 8.5 5 3v2l-7.5-1.5L8.5 30v-2l5-3-.5-8.5L2 17l1-4 10-1Z"/><rect x="7" y="10" width="4" height="9" rx="2"/><rect x="21" y="10" width="4" height="9" rx="2"/><path d="M5 10h8m6 0h8" class="aircraft-detail"/>' },
      'single-turboprop': { label: 'Single turboprop', shape: '<path d="M14 4q2-3 4 0l1 8 10 2 2 4-12-1-.5 8 5.5 2v3l-8-1-8 1v-3l5.5-2-.5-8-12 1 2-4 10-2Z"/><path d="M10 4h12" class="aircraft-detail"/>' },
      'twin-turboprop': { label: 'Twin turboprop', shape: '<path d="M16 1q2.6 0 2.6 5v6L30 12l1 5-12.4-.2L18 26l6 1v3h-16v-3l6-1-.6-9.2L1 17l1-5h11.4V6q0-5 2.6-5Z"/><rect x="6.5" y="8" width="4.5" height="13" rx="2"/><rect x="21" y="8" width="4.5" height="13" rx="2"/><path d="M4 8h9m6 0h9" class="aircraft-detail"/>' },
      seaplane: { label: 'Seaplane / amphibian', shape: '<path d="M13.5 6q2.5-4 5 0l.8 6L30 13v4l-10.7-.5-1 9 5 2v2L16 28.5l-7.3 1v-2l5-2-1-9L2 17v-4l10.7-1Z"/><path d="M7.5 7q1.5 0 1.5 3v11H6V10q0-3 1.5-3Zm17 0q1.5 0 1.5 3v11h-3V10q0-3 1.5-3Z"/><path d="M12 5h8m-9 17-3 2-3-2m22 0-3 2-3-2" class="aircraft-detail"/>' },
      helicopter: { label: 'Helicopter', shape: '<path d="M5 1 28 22l-2 2L3 3Z"/><path d="m27 1 2 2L6 24l-2-2Z"/><path d="M14.5 18h3l1 10h3v3h-11v-3h3Z"/><ellipse cx="16" cy="12" rx="4.5" ry="7.5"/><path d="M13 9q3-2 6 0" class="aircraft-detail"/>' },
      glider: { label: 'Glider', shape: '<path d="M15 4q1-3 2 0l.5 8L30 14l1 2-13.5-.5v10l5 2v2L16 29l-6.5.5v-2l5-2v-10L1 16l1-2 12.5-2Z"/>' },
      balloon: { label: 'Balloon / airship', upright: true, shape: '<path d="M16 2c7 0 11 5 11 11 0 5-5.5 9-7.5 13h-7C10.5 22 5 18 5 13 5 7 9 2 16 2Zm-3.5 25h7l-.7 4h-5.6Z"/><path d="M14 23C9.5 15 10 7 14 4m4 19c4.5-8 4-16 0-19" class="aircraft-detail"/>' }
    };
    const typeKey = document.getElementById('aircraft-type-key');
    if (typeKey) {
      for (const symbol of Object.values(symbols)) {
        const item = make('li'), sample = make('span', null, 'aircraft-marker aircraft-type-sample');
        sample.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${symbol.shape}</svg>`;
        item.append(sample, make('span', symbol.label));
        typeKey.append(item);
      }
    }
    function popup(plane, marker) {
      const box = make('div', null, 'aircraft-popup'), facts = make('dl');
      const width = Math.max(140, Math.min(270, map.getSize().x - 120));
      box.style.width = `${width}px`;
      Object.assign(marker.getPopup().options, { minWidth: width, maxWidth: width, maxHeight: Math.max(100, map.getSize().y - 220) });
      box.append(make('strong', plane.callsign || plane.registration || plane.id.toUpperCase(), 'aircraft-title'));
      if (plane.description || plane.type) box.append(make('p', plane.description || plane.type));
      const add = (label, value) => { if (value !== '' && value != null) facts.append(make('dt', label), make('dd', String(value))); };
      add('Registration', plane.registration); add('Aircraft type', plane.type);
      if (plane.kind !== 'airliner') add('Category', symbols[plane.kind]?.label);
      add('Altitude', plane.ground ? 'On the ground' : plane.altitude === null ? 'Not reported' : `${Math.round(plane.altitude).toLocaleString()} ft`);
      add('Ground speed', plane.speed === null ? 'Not reported' : `${Math.round(plane.speed)} kn`);
      add('Track', plane.heading === null ? 'Not reported' : `${Math.round(plane.heading)}°`);
      add('Vertical speed', plane.verticalRate === null ? null : `${plane.verticalRate > 0 ? '+' : ''}${Math.round(plane.verticalRate).toLocaleString()} ft/min`);
      add('Squawk', plane.squawk); add('ICAO address', plane.id.toUpperCase());
      box.append(facts, make('p', `${plane.source} · position reported ${clock(plane.updated)}`, 'aircraft-meta'));
      box.append(make('p', pathMessage(plane.id), 'aircraft-meta aircraft-path-status'));
      const link = make('a', 'Open flight map ↗'); link.href = `https://pocketworld.org/?mode=flights&lat=${plane.point[0]}&lng=${plane.point[1]}&zoom=10`; link.target = '_blank'; link.rel = 'noopener noreferrer'; box.append(link);
      return box;
    }
    function icon(plane) {
      const kind = Object.hasOwn(symbols, plane.kind) ? plane.kind : 'airliner';
      const symbol = symbols[kind], heading = symbol.upright ? 0 : plane.heading ?? 0;
      return L.divIcon({ className: `aircraft-marker aircraft-${kind}`, iconSize: [34, 34], iconAnchor: [17, 17], html: `<svg viewBox="0 0 32 32" style="fill:${core.altitudeColour(plane.altitude, plane.ground)};transform:rotate(${heading}deg)" aria-hidden="true">${symbol.shape}</svg>` });
    }
    function pathMessage(id) {
      if (!historyEnabled) return 'Aircraft history is off. Turn it on in Layers to show past flight paths.';
      if (id !== selectedAircraft) return 'Hover over or click this aircraft to show up to 24 hours of its past flight path, where available.';
      const points = core.mergeTrack(tracks.get(id)?.points || [], histories.get(id) || [], Date.now());
      const segments = core.trackSegments(points, displayed.get(id)?.worldLng ?? 0);
      if (segments.length) return `${tracks.get(id)?.points.length > 1 ? 'Past flight path' : 'Live trail'} · ${points.length} reported positions since ${clock(points[0].updated)}.${pathState === 'loading' ? ' Loading earlier history…' : pathState === 'unavailable' ? ' Earlier history unavailable.' : ''}`;
      return pathState === 'loading' ? 'Loading past flight path…' : 'No continuous past path available yet. A trail builds as new positions arrive.';
    }
    function updatePathPopup(id = selectedAircraft) {
      const entry = displayed.get(id);
      if (!entry) return;
      const card = entry.marker.getPopup(), autoPan = card.options.autoPan;
      card.options.autoPan = false;
      entry.marker.setPopupContent(() => popup(entry.plane, entry.marker));
      card.options.autoPan = autoPan;
      if (pinnedAircraft === id) infoCard?.show(popup(entry.plane, entry.marker));
    }
    function renderPath() {
      pathGroup.clearLayers();
      const entry = displayed.get(selectedAircraft);
      if (!entry || !enabled || !historyEnabled || suspended || document.hidden) return;
      const points = core.mergeTrack(tracks.get(selectedAircraft)?.points || [], histories.get(selectedAircraft) || [], Date.now());
      const segments = core.trackSegments(points, entry.worldLng);
      if (!segments.length) return;
      const options = {interactive: false, bubblingMouseEvents: false, lineCap: 'round', lineJoin: 'round'};
      L.polyline(segments.map(segment => segment.points), {...options, color: '#ffffff', weight: 6, opacity: 0.8}).addTo(pathGroup);
      for (const segment of segments) L.polyline(segment.points, {...options, color: segment.colour, weight: 3, opacity: 1}).addTo(pathGroup);
    }
    function clearPath() {
      clearTimeout(trackTimer);
      selectedAircraft = null; trackVersion++; trackRequest?.abort(); trackRequest = null; pathState = ''; pathGroup.clearLayers();
    }
    function rememberPositions(planes) {
      if (!historyEnabled) return;
      const now = Date.now();
      for (const plane of planes) {
        const previous = histories.get(plane.id) || [];
        histories.delete(plane.id); histories.set(plane.id, core.mergeTrack(previous, [plane], now));
      }
      for (const [id, points] of histories) if (!points.length || now - points.at(-1).updated > core.trackAge) histories.delete(id);
      if (histories.has(selectedAircraft)) { const points = histories.get(selectedAircraft); histories.delete(selectedAircraft); histories.set(selectedAircraft, points); }
      while (histories.size > 300) histories.delete(histories.keys().next().value);
      // Bound memory even when the layer stays open for a full day in busy airspace.
      let count = [...histories.values()].reduce((sum, points) => sum + points.length, 0);
      while (count > 100000 && histories.size > 1) {
        const id = histories.keys().next().value;
        count -= histories.get(id).length; histories.delete(id);
      }
    }
    function scheduleTrackRefresh(id) {
      clearTimeout(trackTimer);
      if (enabled && historyEnabled && !suspended && !document.hidden && selectedAircraft === id) {
        trackTimer = setTimeout(() => selectAircraft(id, true), Math.max(60000, trackRetryAt - Date.now()));
      }
    }
    async function selectAircraft(id, refreshHistory = false) {
      if (!enabled || !historyEnabled || suspended || document.hidden || selectedAircraft === id && (!refreshHistory || trackRequest)) return;
      if (selectedAircraft !== id) { clearPath(); selectedAircraft = id; }
      clearTimeout(trackTimer);
      const cached = tracks.get(id);
      if (cached && Date.now() - cached.checked < 30000) { pathState = cached.state; renderPath(); updatePathPopup(); scheduleTrackRefresh(id); return; }
      if (!/^[a-f0-9]{6}$/.test(id) || Date.now() < trackRetryAt) { pathState = 'unavailable'; renderPath(); updatePathPopup(); if (/^[a-f0-9]{6}$/.test(id)) scheduleTrackRefresh(id); return; }
      pathState = 'loading'; renderPath(); updatePathPopup();
      const controller = new AbortController(), token = trackVersion; trackRequest = controller;
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(`${endpoint}/track/${id}`, {credentials: 'omit', signal: controller.signal});
        if (!response.ok) {
          const value = response.headers.get('Retry-After');
          const wait = value && /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value || '') - Date.now();
          trackRetryAt = Math.max(trackRetryAt, Date.now() + Math.min(900000, Math.max(30000, Number.isFinite(wait) ? wait : 0)));
          throw new Error('History unavailable');
        }
        const points = core.mergeTrack(cached?.points || [], core.readTrack(await response.json(), id, Date.now()), Date.now());
        if (token !== trackVersion || selectedAircraft !== id) return;
        pathState = points.length > 1 ? 'ready' : 'unavailable';
        tracks.delete(id); tracks.set(id, {points, state: pathState, checked: Date.now()});
        while (tracks.size > 20) tracks.delete(tracks.keys().next().value);
      } catch {
        if (token !== trackVersion || selectedAircraft !== id) return;
        pathState = 'unavailable';
        trackRetryAt = Math.max(trackRetryAt, Date.now() + 30000);
      } finally {
        clearTimeout(timeout);
        if (token === trackVersion && selectedAircraft === id) { trackRequest = null; renderPath(); updatePathPopup(); scheduleTrackRefresh(id); }
      }
    }
    function updatePathSelection() {
      const id = hoveredAircraft || pinnedAircraft;
      if (id && historyEnabled) selectAircraft(id);
      else clearPath();
    }
    function clear() {
      clearTimeout(hoverTimer); pinnedAircraft = null; hoveredAircraft = null; infoCard?.hide();
      clearPath(); group.clearLayers(); displayed.clear();
    }
    function render() {
      if (!enabled || suspended || document.hidden) return;
      const view = bounds(), area = core.area(view, map.getZoom()), now = Date.now();
      if (!area) { clear(); report('Zoom in to show aircraft across this view.'); return; }
      const records = new Map((snapshot?.aircraft || []).filter(p => now - p.updated < core.maxAge && core.visible(p.point, view)).map(p => [p.id, p]));
      for (const [id, entry] of displayed) if (!records.has(id)) {
        if (id === pinnedAircraft) pinnedAircraft = null;
        if (id === hoveredAircraft) hoveredAircraft = null;
        group.removeLayer(entry.marker); displayed.delete(id);
      }
      if (selectedAircraft && !records.has(selectedAircraft)) updatePathSelection();
      for (const plane of records.values()) {
        const altitudeLabel = plane.ground ? 'On the ground' : plane.altitude === null ? 'Altitude not reported' : `${Math.round(plane.altitude).toLocaleString()} ft`;
        const title = `${symbols[plane.kind]?.label || 'Aircraft'}: ${plane.callsign || plane.registration || plane.id.toUpperCase()} · ${altitudeLabel}`;
        const point = [plane.point[0], plane.point[1] + 360 * Math.round((map.getCenter().lng - plane.point[1]) / 360)];
        const previous = displayed.get(plane.id);
        if (previous) {
          if (previous.plane === plane && previous.worldLng === point[1]) continue;
          previous.plane = plane; previous.worldLng = point[1];
          // Updating a live plane must not repeatedly pan the map after its popup opens.
          const card = previous.marker.getPopup(), autoPan = card.options.autoPan;
          card.options.autoPan = false;
          previous.marker.setLatLng(point);
          previous.marker.options.rotateWithView = !symbols[plane.kind]?.upright;
          previous.marker.options.title = title; previous.marker.options.alt = title; previous.marker.setIcon(icon(plane));
          previous.marker.setPopupContent(() => popup(plane, previous.marker));
          card.options.autoPan = autoPan;
          if (pinnedAircraft === plane.id) infoCard?.show(popup(plane, previous.marker));
        } else {
          const marker = L.marker(point, { rotateWithView: !symbols[plane.kind]?.upright, title, alt: title, icon: icon(plane), keyboard: true, riseOnHover: true, bubblingMouseEvents: false, zIndexOffset: 100 });
          marker.bindPopup(() => popup(plane, marker), { ...(infoCard ? {className:'aircraft-map-popup',autoPan:false} : {}), minWidth: 140, maxWidth: 290, autoPanPaddingTopLeft: [12, 90], autoPanPaddingBottomRight: [68, 35] }).addTo(group);
          displayed.set(plane.id, { marker, plane, worldLng: point[1] });
          marker.on('mouseover', () => {
            clearTimeout(hoverTimer);
            hoverTimer = setTimeout(() => {
              if (!enabled || suspended || document.hidden || !displayed.has(plane.id)) return;
              hoveredAircraft = plane.id; updatePathSelection();
            }, 150);
          });
          marker.on('mouseout', () => {
            clearTimeout(hoverTimer);
            if (hoveredAircraft === plane.id) { hoveredAircraft = null; updatePathSelection(); }
          });
          marker.on('popupopen', () => {
            clearTimeout(hoverTimer); hoveredAircraft = null; pinnedAircraft = plane.id; updatePathSelection();
            const entry = displayed.get(plane.id); if(entry) infoCard?.show(popup(entry.plane, marker));
          });
          marker.on('popupclose', () => {
            if (pinnedAircraft === plane.id) { pinnedAircraft = null; infoCard?.hide(); updatePathSelection(); }
          });
        }
      }
      renderPath();
      const count = records.size, message = `${count} aircraft in this view.`;
      if (failures) report(`${message} Aircraft feed unavailable; retrying after a short pause. Positions disappear after two minutes.`, true);
      else if (active || !snapshot || !core.covers(snapshot.area, view)) report(`${count ? message + ' ' : ''}Loading aircraft for this area…`);
      else report(`${message} Updated ${clock(snapshot.time)} · refreshes every ${snapshot.refresh / 1000} seconds. Coverage varies.${snapshot.limited ? ' Results limited; zoom in for more.' : ''}`);
    }
    function scheduleExpiry() {
      clearTimeout(expiryTimer);
      if (enabled && !suspended && !document.hidden) expiryTimer = setTimeout(() => { render(); scheduleExpiry(); }, 5000);
    }
    function cancel() { version++; active?.controller.abort(); active = null; clearTimeout(timer); clearTimeout(expiryTimer); }
    function requestTime(area) {
      // New map areas need not wait for the periodic refresh of the previous area.
      return area?.key === lastRequestArea ? nextRequest : nextRequest - lastInterval + 1200;
    }
    function schedule(delay = interval) {
      clearTimeout(timer);
      if (enabled && !suspended && !document.hidden) timer = setTimeout(load, Math.max(delay, retryAt - Date.now(), requestTime(core.area(bounds(), map.getZoom())) - Date.now()));
    }
    async function load(manual = false) {
      clearTimeout(timer);
      if (!enabled || suspended || document.hidden) return;
      const area = core.area(bounds(), map.getZoom()); render();
      if (!area || active) return;
      // A deliberate retry can skip client backoff, but never the server's
      // Retry-After or the normal request cadence.
      if (manual === true) retryAt = serverRetryAt;
      const now = Date.now(), wait = Math.max(requestTime(area), retryAt) - now;
      if (wait > 0) { schedule(wait); return; }
      const tiles = area.tiles || [area], cadence = tiles.length > 4 ? 60000 : interval;
      const token = version, request = { controller: new AbortController() }; active = request; lastRequestArea = area.key; lastInterval = cadence; nextRequest = now + cadence;
      const timeout = setTimeout(() => request.controller.abort(), tiles.length > 1 ? 60000 : 12000);
      render();
      try {
        const records = new Map(); let limited = false;
        const readTile = async tile => {
          const url = new URL(endpoint); url.search = new URLSearchParams({ lat: tile.lat, lon: tile.lng, radius: tile.radius });
          const response = await fetch(url.href, { signal: request.controller.signal, credentials: 'omit' });
          if (!response.ok) {
            const error = new Error('Aircraft unavailable'), value = response.headers.get('Retry-After');
            error.retryAfter = value && /^\d+$/.test(value) ? Number(value) * 1000 : Math.max(0, Date.parse(value || '') - Date.now()) || 0;
            serverRetryAt = Math.max(serverRetryAt, Date.now() + Math.min(900000, error.retryAfter));
            throw error;
          }
          return core.read(await response.json(), Date.now());
        };
        // Limit parallel requests and collapse overlapping circles to one marker per aircraft.
        for (let offset = 0; offset < tiles.length; offset += 4) {
          if (token !== version || request.controller.signal.aborted) return;
          const results = await Promise.all(tiles.slice(offset, offset + 4).map(readTile));
          if (token !== version) return;
          for (const result of results) {
            limited ||= result.limited;
            for (const plane of result.aircraft) if (!records.has(plane.id) || records.get(plane.id).updated < plane.updated) records.set(plane.id, plane);
          }
        }
        const result = {aircraft: [...records.values()].filter(p => core.visible(p.point, bounds())).slice(0, 1500), limited: limited || records.size > 1500};
        if (token !== version) return;
        snapshot = { ...result, area, refresh: cadence, time: Date.now() }; rememberPositions(result.aircraft); failures = 0; retryAt = 0; serverRetryAt = 0;
      } catch (error) {
        request.controller.abort();
        if (token !== version) return;
        failures++;
        retryAt = Math.max(serverRetryAt, Date.now() + Math.min(60000, 30000 * 2 ** Math.min(failures - 1, 1)));
        if (failures === 1) notify('Live aircraft are temporarily unavailable. Open Layers to retry.', 'aircraft');
      } finally {
        clearTimeout(timeout);
        if (token === version) { active = null; render(); schedule(core.area(bounds(), map.getZoom())?.key === area.key ? cadence : 650); }
      }
    }
    function setEnabled(value) {
      if (enabled === (value === true)) return;
      enabled = value === true; cancel();
      if (enabled) { group.addTo(map); pathGroup.addTo(map); map.attributionControl.addAttribution(credit); load(); scheduleExpiry(); }
      else { snapshot = null; clear(); histories.clear(); tracks.clear(); map.removeLayer(group); map.removeLayer(pathGroup); map.attributionControl.removeAttribution(credit); }
    }
    refresh.addEventListener('click', () => load(true));
    historyToggle?.addEventListener('change', () => {
      historyEnabled = historyToggle.checked;
      try { localStorage.setItem(historyPreference, historyEnabled ? 'on' : 'off'); } catch {}
      const previous = selectedAircraft;
      updatePathSelection();
      if (previous) updatePathPopup(previous);
      if (pinnedAircraft && pinnedAircraft !== previous) updatePathPopup(pinnedAircraft);
    });
    map.on('moveend', () => { if (enabled && !suspended && !document.hidden) { render(); schedule(650); } });
    document.addEventListener('visibilitychange', () => {
      if (!enabled) return;
      if (document.hidden) { cancel(); snapshot = null; clear(); }
      else { load(); scheduleExpiry(); }
    });
    window.addEventListener('pagehide', () => { suspended = true; cancel(); snapshot = null; clear(); });
    window.addEventListener('pageshow', event => { if (event.persisted) { suspended = false; if (enabled) { load(); scheduleExpiry(); } } });
    return { setEnabled };
  };
})();

