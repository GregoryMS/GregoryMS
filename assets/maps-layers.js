(() => {
  'use strict';
  window.GregleMapLayers = ({ map, config, initial, notify, onChange, onOpen = () => {}, getSelected = () => null, onStreetViewOpen = () => {}, onStreetViewSelect = () => {}, onTrafficKeyChange = () => {} }) => {
    const core = window.GregleMaps, $ = id => document.getElementById(id);
    const panel = $('map-layers-panel'), toggle = $('map-layers-toggle'), embedToggle = $('embedded-layers-toggle');
    const basePanel = $('map-base-panel'), baseToggle = $('map-base-toggle');
    const preferenceKey = 'gregle-maps-layers', credentialKey = 'gregle-maps-tomtom-key';
    let saved, apiKey = '', connectForRouting = false;
    const hasTrafficAccess = () => !!apiKey || config.serverTomTom === true;
    try { saved = JSON.parse(localStorage.getItem(preferenceKey)); apiKey = localStorage.getItem(credentialKey) || ''; } catch {}
    let state = core.normalizeLayers(initial || (saved?.ev === true && saved.teslaDefault !== true ? {...saved, tesla: true} : saved));
    let pageDark = document.documentElement.classList.contains('dark-mode');
    let lightBase = state.base === 'dark' ? 'street' : state.base;
    const keepsOwnStyle = base => ['satellite', 'cycle', 'transit', 'trainsfyi', '3d'].includes(base);
    if (pageDark && !keepsOwnStyle(state.base)) state.base = 'dark';
    const drivebc = window.GregleDriveBC({ map, notify });
    const cameras = window.GregleDriveBCCameras({ map, config, notify });
    const signs = window.GregleDriveBCSigns({ map, config, notify });
    const ferries = window.GregleDriveBCFerries({ map, config, notify });
    const bcFerries = window.GregleBCFerries?.({ map });
    const fuel = window.GregleFuel({map, config});
    const ev = window.GregleEVCharging({ map, config: {...config,evSource:state.evSource}, notify });
    const googleTraffic = window.GregleGoogleTraffic({ map, config, notify });
    const aviation = window.GregleAviation({ map, config, notify });
    const aircraft = window.GregleAircraft({ map, notify });
    const vessels = window.GregleVessels({ map, notify });
    const embed = window.GregleMapEmbed({ map });
    const native3D = window.GregleNative3D?.({map,onStatus:text=>{ $('base-layer-status').textContent=text; },onError:text=>{
      if(state.base!=='3d')return;
      setState({...state,base:'street'},true);notify(text,'3d');
    }});
    const transit = window.GregleTransit?.({ map,enableTransit:()=>setState({...state,base:'transit',streetview:false},true) });
    const parking = window.GregleVictoriaParking?.({map});
    const streetView = window.GregleStreetView({ map, getSelected, onOpen: onStreetViewOpen, onSelect: onStreetViewSelect, onClose: () => setState({ ...state, streetview: false }, true) });
    let applied, navigation3D = false, wasOffline = false;
    window.addEventListener('gregle-navigation-3d',event=>{ navigation3D = event.detail === true; setState(state); });
    let baseLayer, maritimeLayer, trafficLayer, trafficTimer, lastTrafficRequest = 0, trafficPaused = false, trafficGood = false;
    const osmCredit = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
    const layerOptions = { maxZoom: 19, updateWhenIdle: true, keepBuffer: 1 };
    const persist = () => { try { localStorage.setItem(preferenceKey, JSON.stringify({...state, teslaDefault: true})); } catch {} };
    function disclosure(buttonId, contentId, preference, onOpen = () => {}, slide = false) {
      const button = $(buttonId), content = $(contentId);
      let animation, expanded = false;
      const setOpen = (open, remember = false) => {
        const restoreFocus = !open && content.contains(document.activeElement);
        const from = slide && !content.hidden ? content.getBoundingClientRect?.().height || 0 : 0;
        animation?.cancel();
        content.hidden = !open;
        if (slide) {
          content.inert = !open;
          content.setAttribute('aria-hidden', String(!open));
          if (remember && content.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            content.hidden = false;
            animation = content.animate([{height: `${from}px`}, {height: `${open ? content.scrollHeight : 0}px`}], {duration: 220, easing: 'ease-in-out'});
            animation.onfinish = () => { content.hidden = !open; animation = null; };
          }
        }
        expanded = open;
        button.setAttribute('aria-expanded', String(open));
        if (open) onOpen();
        if (restoreFocus) button.focus();
        if (remember) { try { localStorage.setItem(preference, open ? 'open' : 'closed'); } catch {} }
      };
      let open = false;
      try { open = localStorage.getItem(preference) === 'open'; } catch {}
      setOpen(open);
      button.addEventListener('click', () => setOpen(!expanded, true));
      return { setOpen };
    }
    const baseMore = disclosure('map-base-more-toggle', 'map-base-more-options', 'gregle-maps-base-more', () => {}, true);
    const layersMore = disclosure('map-layers-more-toggle', 'map-layers-more-options', 'gregle-maps-layers-more', () => {}, true);
    disclosure('drivebc-options-toggle', 'drivebc-sublayers', 'gregle-maps-drivebc-options');
    disclosure('fuel-options-toggle', 'fuel-sublayers', 'gregle-maps-fuel-options');
    disclosure('ev-options-toggle', 'ev-sublayers', 'gregle-maps-ev-options');
    disclosure('google-options-toggle', 'google-traffic-options', 'gregle-maps-google-options');
    const tomtomMenu = disclosure('tomtom-options-toggle', 'tomtom-options', 'gregle-maps-tomtom-options', () => { $('traffic-key-form').hidden = false; });
    const status = (id, message, error = false) => {
      $(id).textContent = message;
      $(id).dataset.state = error ? 'error' : 'ready';
    };
    const openPanel = (keyForm = false, routingOnly = false) => {
      closeBasePanel();
      panel.hidden = false; toggle.setAttribute('aria-expanded', 'true');
      if (state.aviation || state.maritime || state.fuel || state.bcferries) layersMore.setOpen(true);
      onOpen();
      if (keyForm) {
        connectForRouting = routingOnly;
        tomtomMenu.setOpen(true, true);
        if (!document.body.classList.contains('vehicle-layout')) $('traffic-api-key').focus();
      } else panel.querySelector('.map-overlay-options input:not([disabled]), .map-overlay-options button')?.focus({ preventScroll: true });
    };
    const closePanel = (restoreFocus = false) => {
      panel.hidden = true; toggle.setAttribute('aria-expanded', 'false');
      if (restoreFocus) toggle.focus();
    };
    function closeBasePanel(restoreFocus = false) {
      basePanel.hidden = true;
      baseToggle.setAttribute('aria-expanded', 'false');
      embedToggle.setAttribute('aria-expanded', 'false');
      if (restoreFocus) (core.isEmbeddedBase(state.base)&&state.base!=='3d' ? embedToggle : baseToggle).focus();
    }
    function openBasePanel() {
      closePanel();
      basePanel.hidden = false;
      baseToggle.setAttribute('aria-expanded', 'true');
      embedToggle.setAttribute('aria-expanded', 'true');
      if (['cycle', 'plugshare', 'shademap', 'adsbexchange', '3d'].includes(state.base)) baseMore.setOpen(true);
      onOpen('map-base-panel');
      basePanel.querySelector('input[name="map-base"]:checked')?.focus({ preventScroll: true });
    }
    const render = () => {
      const embedded = core.isEmbeddedBase(state.base), overlays = panel.querySelector('.map-overlay-options');
      overlays.hidden = embedded && state.base !== '3d'; overlays.disabled = embedded;
      $('layers-footnote').textContent = state.base === '3d' ? 'OpenFreeMap 3D uses your Gregle controls. Extra layers are paused; your selections resume in 2D.' : embedded ? `Use ${state.base === '3d' ? 'OpenFreeMap 3D' : state.base === 'trainsfyi' ? 'Trains.fyi' : state.base === 'shademap' ? 'ShadeMap' : state.base === 'adsbexchange' ? 'ADS-B Exchange' : 'PlugShare'}’s map and controls. Your other layers resume when you switch back.` : 'Only enabled layers load. Your choices are included in copied map links.';
      basePanel.querySelectorAll('input[name="map-base"]').forEach(input => { input.checked = input.value === state.base; });
      $('map-maritime').checked = state.maritime;
      $('map-aviation').checked = state.aviation;
      $('map-vessels').setAttribute('aria-checked', String(state.vessels));
      $('vessels-options').hidden = !state.vessels;
      $('map-aircraft').setAttribute('aria-checked', String(state.aircraft));
      $('aircraft-options').hidden = !state.aircraft;
      $('map-victoria-parking').checked=state.parking;
      $('victoria-parking-options').hidden=!state.parking;
      $('map-fuel').checked = state.fuel;
      $('fuel-type').value = state.fuelType;
      $('map-ev').checked = state.ev;
      $('map-ev-tesla').checked = state.tesla;
      const osmEV=state.evSource==='openstreetmap';
      $('map-ev-osm').checked=osmEV;
      $('ev-source-description').textContent=osmEV?'Using OpenStreetMap':'Using Open Charge Map';
      $('ev-layer-description').textContent=osmEV?'OpenStreetMap · mapped charging stations':'Open Charge Map · openly licensed locations';
      $('ev-source-ocm-info').hidden=osmEV;
      $('ev-source-osm-info').hidden=!osmEV;
      $('ev-source-credits').hidden=osmEV;
      $('ev-options').hidden = !state.ev && !state.tesla;
      $('map-drivebc').checked = state.drivebc;
      $('map-drivebc-cameras').checked = state.webcams;
      $('map-drivebc-future').checked = state.future;
      $('map-drivebc-future').disabled = !state.drivebc;
      $('map-drivebc-speed').checked = state.speed;
      $('map-drivebc-messages').checked = state.messages;
      $('map-drivebc-ferries').checked = state.ferries;
      $('map-bc-ferries').checked = state.bcferries;
      $('bc-ferries-options').hidden = !state.bcferries;
      $('map-traffic').checked = state.traffic;
      $('map-google-traffic').checked = state.google;
      $('maritime-layer-status').hidden = !state.maritime;
      $('drivebc-layer-status').hidden = !state.drivebc;
      $('drivebc-cameras-status').hidden = !state.webcams;
      $('drivebc-speed-status').hidden = !state.speed;
      $('drivebc-messages-status').hidden = !state.messages;
      $('drivebc-ferries-status').hidden = !state.ferries;
      $('traffic-connect').textContent = apiKey ? 'Manage key' : 'Connect TomTom';
      $('traffic-layer-description').textContent = apiKey ? 'Current traffic flow · key saved' : 'API key required for traffic';
      $('traffic-forget').hidden = !apiKey;
      $('traffic-refresh').hidden = !state.traffic || !hasTrafficAccess();
      $('traffic-legend').hidden = !state.traffic || !trafficGood;
      if (!hasTrafficAccess()) status('traffic-layer-status', 'TomTom offers a free allowance; add your API key to connect.');
      else if (!state.traffic) status('traffic-layer-status', apiKey ? 'Connected in this browser. Turn on Traffic to display it.' : 'TomTom is off. Turn on Traffic to display it, or add your own API key to replace the default connection.');
    };
    function changeBase(satelliteNativeZoom = 23) {
      if (baseLayer) { map.removeLayer(baseLayer); baseLayer = null; }
      if (window.GregleOfflineMaps?.active()) { embed.setBase('street'); map.setMaxZoom(19); status('base-layer-status','Downloaded street map · choose Offline maps to manage regions.'); return; }
      map.setMaxZoom(state.base === 'satellite' ? 23 : 19);
      embed.setBase(state.base==='3d'?'street':state.base);
      if(state.base==='3d'){map.closePopup();status('base-layer-status','OpenFreeMap 3D · Gregle controls are available. Extra layers resume in 2D.');return;}
      if (core.isEmbeddedBase(state.base)) { map.closePopup(); status('base-layer-status', state.base==='trainsfyi'?'Trains.fyi · independent train map. Use Change map to return to Gregle.':`${state.base === '3d' ? 'OpenFreeMap 3D' : state.base === 'trainsfyi' ? 'Trains.fyi' : state.base === 'shademap' ? 'ShadeMap' : state.base === 'adsbexchange' ? 'ADS-B Exchange' : 'PlugShare'} opens at your Gregle view. Switch back to return to this area.`); return; }
      const satellite = state.base === 'satellite', topographic = state.base === 'topographic', dark = state.base === 'dark';
      const cycle = state.base === 'cycle', transit = state.base === 'transit';
      if(transit&&window.GregleTransitBasemap){baseLayer=window.GregleTransitBasemap({map,onStatus:message=>status('base-layer-status',message)});baseLayer.addTo(map);return;}
      const name = satellite ? 'Satellite imagery' : topographic ? 'Topographic tiles' : cycle ? 'Cycle map tiles' : transit ? 'Transit map tiles' : 'Street map tiles';
      const retinaOffset = satellite && window.devicePixelRatio > 1 ? 1 : 0;
      const layer = L.tileLayer(satellite ? config.satelliteURL : topographic ? config.topographicURL : cycle ? config.cycleURL : transit ? config.transitURL : config.tileURL, {
        ...layerOptions, maxZoom: satellite ? 23 : 19,
        // Match Leaflet's Retina tiling, but cap the requested source zoom at 23.
        tileSize: retinaOffset ? 128 : 256, zoomOffset: retinaOffset,
        maxNativeZoom: satellite ? satelliteNativeZoom - retinaOffset : topographic ? 17 : transit ? 18 : 19,
        crossOrigin: satellite ? 'anonymous' : false,
        className: dark ? 'gregle-dark-basemap' : '',
        attribution: satellite ? 'Powered by <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a> | Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community' : topographic ? `${osmCredit}, SRTM | &copy; <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA</a>)` : cycle ? `${osmCredit} | <a href="https://www.cyclosm.org/" target="_blank" rel="noopener">CyclOSM</a> · Tiles: <a href="https://www.openstreetmap.fr/" target="_blank" rel="noopener">OpenStreetMap France</a>` : transit ? `${osmCredit} (ODbL) | Map &copy; <a href="https://memomaps.de/" target="_blank" rel="noopener">MeMoMaps</a> (<a href="https://www.xn--pnvkarte-m4a.de/en" target="_blank" rel="noopener">CC BY-SA</a>)` : osmCredit
      });
      baseLayer = layer;
      let failed = 0, loaded = 0, failedZoom = Infinity;
      layer.on('loading', () => {
        failed = 0; loaded = 0; failedZoom = Infinity;
        if (layer === baseLayer) status('base-layer-status', `Loading ${satellite ? 'satellite' : topographic ? 'topographic' : cycle ? 'cycle' : transit ? 'transit' : dark ? 'dark' : 'street'} map…`);
      });
      layer.on('tileerror', event => {
        failed++;
        failedZoom = Math.min(failedZoom, Math.min(event.coords?.z ?? Math.round(map.getZoom()), layer.options.maxNativeZoom) + retinaOffset);
      });
      layer.on('tileload', () => { loaded++; });
      layer.on('load', () => {
        if (layer !== baseLayer) return;
        if (failed && satellite && failedZoom > 19) {
          // Reuse lower-zoom imagery at the same view when detailed tiles are absent.
          setTimeout(() => {
            if (layer !== baseLayer) return;
            changeBase(failedZoom - 1);
          }, 0);
        } else if (failed && (topographic || satellite || cycle || transit) && !loaded) {
          setTimeout(() => {
            if (layer !== baseLayer) return;
            setState({ ...state, base: 'street' }, true);
            notify(`${name} ${satellite ? 'is' : 'are'} unavailable. Showing the street map instead.`, 'layer');
          }, 0);
        } else if (failed) {
          status('base-layer-status', 'Some map tiles could not load. Try moving the map or switching layers.', true);
          notify('Some map tiles could not load. Try moving or zooming the map, or open OpenStreetMap.', 'map', true);
        } else {
          status('base-layer-status', satellite ? `Esri World Imagery · ${satelliteNativeZoom < 23 ? 'using available detail' : 'satellite map'}` : topographic ? 'OpenTopoMap · contours and terrain' : cycle ? 'CyclOSM · cycleways and cycle routes' : transit ? 'ÖPNVKarte · mapped bus, rail and other public transport routes' : dark ? 'OpenStreetMap · dark map' : 'OpenStreetMap · street map');
          if ($('map-notice').dataset.kind === 'map') $('map-notice').hidden = true;
        }
      });
      layer.setZIndex(1).addTo(map);
    }
    function changeMaritime() {
      if (maritimeLayer) { map.removeLayer(maritimeLayer); maritimeLayer = null; }
      if (!state.maritime || core.isEmbeddedBase(state.base)) return;
      const layer = L.tileLayer(config.maritimeURL, {
        ...layerOptions, maxNativeZoom: 18, zIndex: 3,
        attribution: '&copy; <a href="https://www.openseamap.org" target="_blank" rel="noopener">OpenSeaMap</a> contributors'
      });
      maritimeLayer = layer;
      let failed = 0;
      layer.on('loading', () => { failed = 0; if (layer === maritimeLayer) status('maritime-layer-status', 'Loading maritime marks…'); });
      layer.on('tileerror', () => { failed++; });
      layer.on('load', () => {
        if (layer !== maritimeLayer) return;
        status('maritime-layer-status', failed ? 'Some maritime marks could not load. Try toggling this layer again.' : 'Buoys, lights and harbour marks where mapped. Depth charts are not included.', failed > 0);
        if (failed) notify('Some OpenSeaMap tiles could not load. Maritime coverage may be incomplete.', 'maritime');
      });
      layer.addTo(map);
    }
    // Fetch authenticated traffic tiles with a header so keys stay out of tile URLs and shared links.
    const TrafficTiles = L.TileLayer.extend({
      createTile(coords, done) {
        const tile = document.createElement('img'); tile.alt = ''; tile.setAttribute('role', 'presentation');
        const controller = new AbortController(); tile.gregleAbort = controller;
        const timeout = setTimeout(() => controller.abort(), 12000);
        const key = this.options.trafficKey;
        let objectURL;
        const clean = () => { clearTimeout(timeout); if (objectURL) { URL.revokeObjectURL(objectURL); objectURL = null; } };
        tile.gregleClean = clean;
        tile.onload = () => { clean(); done(null, tile); };
        tile.onerror = () => { clean(); done(new Error('Traffic tile unavailable'), tile); };
        const url = L.Util.template(key ? this._url : '/api/maps/tomtom/tiles/{z}/{x}/{y}', coords);
        fetch(url, { headers: key ? { 'TomTom-Api-Key': key } : {}, credentials: key ? 'omit' : 'same-origin', signal: controller.signal }).then(response => {
          if (!response.ok) { const error = new Error('Traffic request failed'); error.status = response.status; throw error; }
          return response.blob();
        }).then(blob => {
          if (controller.signal.aborted) return;
          if (blob.type !== 'image/png') throw new Error('Traffic returned an invalid tile');
          objectURL = URL.createObjectURL(blob); tile.src = objectURL;
        }).catch(error => {
          clean();
          // Leaflet has already discarded tiles removed by a pan, refresh or layer toggle.
          if (tile.gregleRemoved) return;
          done(error, tile);
        });
        return tile;
      }
    });
    function removeTraffic() {
      if (trafficLayer) { const old = trafficLayer; trafficLayer = null; map.removeLayer(old); }
      trafficGood = false;
    }
    function scheduleTraffic() {
      clearInterval(trafficTimer); trafficTimer = null;
      if (!core.isEmbeddedBase(state.base) && state.traffic && hasTrafficAccess() && !document.hidden && !trafficPaused) {
        trafficTimer = setInterval(() => { if (Date.now() - lastTrafficRequest >= 60000) loadTraffic(); }, 60000);
      }
    }
    function loadTraffic() {
      removeTraffic();
      if (core.isEmbeddedBase(state.base) || !state.traffic || !hasTrafficAccess() || document.hidden) { render(); scheduleTraffic(); return; }
      const endpoint = new URL(config.trafficURL);
      if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'api.tomtom.com' || !endpoint.pathname.startsWith('/maps/orbis/traffic/flow/raster/tile/')) {
        trafficPaused = true; status('traffic-layer-status', 'Traffic is not configured for a TomTom endpoint.', true); scheduleTraffic(); return;
      }
      lastTrafficRequest = Date.now(); trafficPaused = false;
      status('traffic-layer-status', 'Loading TomTom traffic…');
      const layer = new TrafficTiles(config.trafficURL, {
        ...layerOptions, trafficKey: apiKey, zIndex: 4,
        attribution: '&copy; <a href="https://www.tomtom.com" target="_blank" rel="noopener">TomTom</a>'
      });
      trafficLayer = layer;
      let failed = 0, code = 0;
      layer.on('tileunload', event => { event.tile.gregleRemoved = true; event.tile.gregleAbort?.abort(); event.tile.gregleClean?.(); });
      layer.on('loading', () => {
        failed = 0; code = 0;
        if (layer === trafficLayer) { trafficGood = false; status('traffic-layer-status', 'Loading TomTom traffic…'); render(); }
      });
      layer.on('tileerror', event => { failed++; if (event.error?.status === 403 || event.error?.status === 429) code = event.error.status; });
      layer.on('load', () => {
        if (layer !== trafficLayer) return;
        if (failed) {
          trafficPaused = true; trafficGood = false;
          // Leaflet still reads this layer after dispatching load; detach on the next task.
          setTimeout(() => { if (layer === trafficLayer) { removeTraffic(); render(); } }, 0);
          status('traffic-layer-status', code === 403 ? 'TomTom declined this key. Check Traffic access and the allowed domain.' : code === 429 ? 'TomTom usage limit reached. Traffic is paused; try again later.' : 'Traffic could not load. Check your connection, key and allowed domain.', true);
          notify('TomTom traffic is unavailable. Open Layers to check the key or retry.', 'traffic');
        } else {
          trafficGood = true;
          const time = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
          status('traffic-layer-status', `Tiles loaded ${time} · refreshes every minute while visible. Blank roads may have no coverage.`);
          if ($('map-notice').dataset.kind === 'traffic') $('map-notice').hidden = true;
        }
        render(); scheduleTraffic();
      });
      layer.addTo(map); scheduleTraffic(); render();
    }
    function setState(next, changed = false) {
      const first = !applied, previous = applied || core.normalizeLayers(null);
      state = core.normalizeLayers(next);
      const offline = window.GregleOfflineMaps?.active();
      if (offline) state.base = pageDark ? 'dark' : 'street';
      if(document.body.classList.contains('vehicle-layout')&&['transit','trainsfyi'].includes(state.base))state.base=pageDark?'dark':'street';
      if(pageDark&&previous.base==='3d'&&state.base==='street'){lightBase='street';state.base='dark';}
      if(state.base==='3d')closePanel();
      // Keep saved overlay selections while suspending all Gregle providers behind the separate embed.
      const active = offline ? core.normalizeLayers({base:state.base}) : navigation3D || state.base==='3d' ? core.normalizeLayers({base:state.base}) : core.isEmbeddedBase(state.base) ? core.normalizeLayers({ base: state.base }) : state;
      applied = active;
      native3D?.setEnabled(!offline&&state.base==='3d'&&!navigation3D);
      if (first || wasOffline !== !!offline || previous.base !== state.base || (!baseLayer && !core.isEmbeddedBase(state.base))) changeBase();
      if (first || previous.maritime !== active.maritime || (active.maritime && !maritimeLayer)) changeMaritime();
      if(first || previous.parking !== active.parking) parking?.setEnabled(active.parking);
      if (first || previous.fuel !== active.fuel || previous.fuelType !== active.fuelType) fuel.setSelection(active.fuel, active.fuelType);
      if (first || previous.evSource !== state.evSource) { if(!active.ev&&!active.tesla)ev.setSelection(false,false); ev.setSource(state.evSource); }
      if (first || previous.ev !== active.ev || previous.tesla !== active.tesla) ev.setSelection(active.ev, active.tesla);
      if (first || previous.aviation !== active.aviation) aviation.setEnabled(active.aviation);
      if (first || previous.aircraft !== active.aircraft) aircraft.setEnabled(active.aircraft);
      if (first || previous.vessels !== active.vessels) vessels.setEnabled(active.vessels);
      if (first || previous.future !== active.future) drivebc.setIncludeFuture(active.future);
      if (first || previous.drivebc !== active.drivebc) drivebc.setEnabled(active.drivebc);
      if (first || previous.speed !== active.speed) signs.setEnabled('speed', active.speed);
      if (first || previous.messages !== active.messages) signs.setEnabled('messages', active.messages);
      if (first || previous.ferries !== active.ferries) ferries.setEnabled(active.ferries);
      if (first || previous.bcferries !== active.bcferries) bcFerries?.setEnabled(active.bcferries);
      if (first || previous.webcams !== active.webcams) cameras.setEnabled(active.webcams);
      if (first || previous.google !== active.google) googleTraffic.setEnabled(active.google);
      if (first || previous.traffic !== active.traffic || (active.traffic && hasTrafficAccess() && !trafficLayer && !trafficPaused)) {
        if (active.traffic) loadTraffic(); else { removeTraffic(); trafficPaused = false; scheduleTraffic(); }
      }
      if (first || previous.streetview !== active.streetview) streetView.setEnabled(active.streetview);
      $('transit-browser-toggle').hidden = active.base !== 'transit' || active.streetview;
      transit?.setEnabled(active.base === 'transit' && !active.streetview);
      wasOffline = !!offline;
      render();
      if (changed) { persist(); onChange(); }
    }
    const togglePanel = () => { if (panel.hidden || panel.inert || panel.closest?.('.map-drawer.is-compact')) openPanel(); else closePanel(); };
    toggle.addEventListener('click', togglePanel);
    const toggleBasePanel = () => { if (basePanel.hidden || basePanel.inert || basePanel.closest?.('.map-drawer.is-compact')) openBasePanel(); else closeBasePanel(); };
    baseToggle.addEventListener('click', toggleBasePanel);
    embedToggle.addEventListener('click', toggleBasePanel);
    $('close-map-base').addEventListener('click', () => closeBasePanel(true));
    document.addEventListener('click', event => {
      if (!event.target.closest?.('#map-drawer') && !basePanel.hidden && !basePanel.contains(event.target) && !baseToggle.contains(event.target) && !embedToggle.contains(event.target)) closeBasePanel();
    });
    $('close-map-layers').addEventListener('click', () => closePanel(true));
    document.addEventListener('click', event => { if (!event.target.closest?.('#map-drawer') && !panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target) && !embedToggle.contains(event.target)) closePanel(); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !basePanel.hidden) { event.preventDefault(); closeBasePanel(true); }
      if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); closePanel(true); }
    });
    basePanel.querySelectorAll('input[name="map-base"]').forEach(input => input.addEventListener('change', () => { if (input.checked) setState({ ...state, base: input.value }, true); }));
    $('map-victoria-parking').addEventListener('change',()=>setState({...state,parking:$('map-victoria-parking').checked},true));
    $('map-fuel').addEventListener('change', () => setState({...state, fuel: $('map-fuel').checked}, true));
    $('fuel-type').addEventListener('change', () => setState({...state, fuelType: $('fuel-type').value}, true));
    $('map-ev').addEventListener('change', () => setState({ ...state, ev: $('map-ev').checked, tesla: $('map-ev').checked }, true));
    $('map-ev-tesla').addEventListener('change', () => setState({ ...state, tesla: $('map-ev-tesla').checked }, true));
    $('map-ev-osm').addEventListener('change', () => setState({ ...state, evSource: $('map-ev-osm').checked?'openstreetmap':'openchargemap' }, true));
    $('map-maritime').addEventListener('change', () => setState({ ...state, maritime: $('map-maritime').checked }, true));
    $('map-vessels').addEventListener('click', () => setState({ ...state, vessels: !state.vessels }, true));
    $('map-aircraft').addEventListener('click', () => setState({ ...state, aircraft: !state.aircraft }, true));
    $('map-aviation').addEventListener('change', () => {
      setState({ ...state, aviation: $('map-aviation').checked }, true);
    });
    $('map-drivebc').addEventListener('change', () => {
      const enabled = $('map-drivebc').checked;
      setState({ ...state, drivebc: enabled, future: enabled, speed: enabled, messages: enabled, ferries: enabled }, true);
    });
    $('map-drivebc-cameras').addEventListener('change', () => setState({ ...state, webcams: $('map-drivebc-cameras').checked }, true));
    $('map-drivebc-future').addEventListener('change', () => setState({ ...state, future: $('map-drivebc-future').checked }, true));
    $('map-drivebc-speed').addEventListener('change', () => setState({ ...state, speed: $('map-drivebc-speed').checked }, true));
    $('map-drivebc-messages').addEventListener('change', () => setState({ ...state, messages: $('map-drivebc-messages').checked }, true));
    $('map-bc-ferries').addEventListener('change', event => {
      const bcferries = event.currentTarget.checked;
      setState({ ...state, bcferries }, true);
      if (applied.bcferries) bcFerries?.fit(true);
    });
    $('map-drivebc-ferries').addEventListener('change', () => setState({ ...state, ferries: $('map-drivebc-ferries').checked }, true));
    $('map-google-traffic').addEventListener('change', () => setState({ ...state, google: $('map-google-traffic').checked }, true));
    $('map-traffic').addEventListener('change', () => {
      setState({ ...state, traffic: $('map-traffic').checked }, true);
      if (state.traffic && !hasTrafficAccess()) openPanel(true);
    });
    $('traffic-connect').addEventListener('click', () => openPanel(true));
    $('traffic-key-form').addEventListener('submit', event => {
      event.preventDefault();
      const key = $('traffic-api-key').value.trim();
      if (key.length < 16 || key.length > 256 || /\s/.test(key)) { status('traffic-layer-status', 'Enter a valid TomTom API key without spaces.', true); return; }
      apiKey = key; try { localStorage.setItem(credentialKey, key); } catch {}
      $('traffic-api-key').value = ''; $('traffic-key-form').hidden = true; tomtomMenu.setOpen(false, true);
      if (!connectForRouting) state.traffic = true;
      trafficPaused = false; loadTraffic(); render(); persist(); onChange(); onTrafficKeyChange();
    });
    $('traffic-forget').addEventListener('click', () => {
      apiKey = ''; try { localStorage.removeItem(credentialKey); } catch {}
      $('traffic-api-key').value = ''; state.traffic = false;
      removeTraffic(); scheduleTraffic(); render(); persist(); onChange(); onTrafficKeyChange();
    });
    $('traffic-refresh').addEventListener('click', () => {
      if (Date.now() - lastTrafficRequest < 60000) { status('traffic-layer-status', 'Please wait a minute between traffic refreshes.'); return; }
      trafficPaused = false; loadTraffic();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (!trafficGood) removeTraffic();
        scheduleTraffic(); render();
      } else if (!core.isEmbeddedBase(state.base) && state.traffic && hasTrafficAccess() && !trafficPaused) {
        if (!trafficLayer || Date.now() - lastTrafficRequest >= 60000) loadTraffic();
        else scheduleTraffic();
      }
    });
    window.addEventListener('pagehide', () => { clearInterval(trafficTimer); removeTraffic(); });
    window.addEventListener('pageshow', event => { if (event.persisted && !core.isEmbeddedBase(state.base) && state.traffic && hasTrafficAccess() && !trafficPaused) loadTraffic(); });
    setState(state);
    window.addEventListener('resize',()=>{
      if(document.body.classList.contains('vehicle-layout')&&['transit','trainsfyi'].includes(state.base))setState({...state,base:pageDark?'dark':'street'},true);
    });
    new MutationObserver(() => {
      const dark = document.documentElement.classList.contains('dark-mode');
      if (dark === pageDark) return;
      pageDark = dark;
      if (dark && !keepsOwnStyle(state.base)) {
        lightBase = state.base === 'dark' ? 'street' : state.base;
        setState({ ...state, base: 'dark' }, true);
      } else if (state.base === 'dark') {
        setState({ ...state, base: lightBase }, true);
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return { getState: () => ({ ...state }), setState: (next,changed=false) => setState(next,changed), connectTraffic: () => openPanel(true, true), openStreetView: point => {
      setState({ ...state, base: core.isEmbeddedBase(state.base) ? 'street' : state.base, streetview: true }, true);
      closePanel(); closeBasePanel(); onStreetViewOpen(); streetView.showAt(point);
    } };
  };
})();
