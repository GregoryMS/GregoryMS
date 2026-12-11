/* Keep the existing panels and their event handlers; move them only on small screens. */
'use strict';
window.GregleMapDrawer = ({ map }) => {
  const $ = id => document.getElementById(id), stage = document.querySelector('.map-stage');
  const drawer = $('map-drawer'), body = $('map-drawer-body'), tabs = $('map-drawer-tabs');
  const handle = $('map-drawer-resize'), title = $('map-drawer-title'), collapse = $('map-drawer-collapse');
  const media = window.matchMedia('(max-width: 700px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const definitions = [
    ['map-place', 'Place', 'clear-pin'], ['map-search-content', 'Search'],
    ['map-directions', 'Directions', 'close-directions'], ['map-base-panel', 'Base map', 'close-map-base'], ['map-layers-panel', 'Layers', 'close-map-layers'], ['map-offline-panel', 'Offline maps', 'close-map-offline'],
    ['map-weather-card', 'Weather', 'close-map-weather'], ['map-fuel-card', 'Fuel'], ['vessels-legend', 'Vessel key', 'close-vessels-legend'],
    ['victoria-parking-legend', 'Parking key', 'close-victoria-parking-legend'],
    ['transit-browser', 'Bus routes', 'close-transit-browser'], ['transit-route-card', 'Route', 'transit-route-clear'],
    ['map-feature-details', 'Details'], ['map-link-copy', 'Copy link', 'close-map-link'],
  ];
  let active, rendered, height = 0, expandedHeight = 0, gesture, popupState, currentPopup;
  let position = 0, touch, returningToTop = false, snapAnimation;
  const popupOptions = new Map();
  const panels = definitions.map(([id, label, close]) => {
    const node = $(id), home = document.createComment(`${id} home`), tab = document.createElement('button');
    node.before(home); tab.type = 'button'; tab.textContent = label;
    tab.setAttribute('aria-controls', id); tab.setAttribute('aria-pressed', 'false');
    tabs.append(tab);
    const entry = { id, label, close, node, home, tab, available: false, dismissed: false, scrollTop: 0 };
    tab.addEventListener('click', () => show(id, true));
    return entry;
  });
  const topActions = [
    ['route-pin-actions', 'place-name'],
    ['directions-actions', 'directions-modes'],
  ].map(([id, top]) => {
    const node = $(id), home = document.createComment(`${id} home`);
    node.before(home);
    return { node, home, top: $(top) };
  });
  const bounds = () => {
    const viewport = window.visualViewport;
    const rect = stage.getBoundingClientRect();
    const viewportTop = viewport?.offsetTop || 0;
    const lift = viewport ? Math.max(0, rect.bottom - viewport.height - viewportTop) : 0;
    // Leave the search/tools reachable; allow more room when the keyboard is open.
    const clearance = lift > 100 ? 84 : 148;
    const safeBottom = parseFloat(window.getComputedStyle(stage).getPropertyValue('--map-home-inset')) || 0;
    return { min: 64, max: Math.max(64, stage.clientHeight - Math.max(lift, safeBottom) - clearance), lift, safeBottom, rect, viewport, viewportTop };
  };
  const clampPosition = value => Math.max(0, Math.min(1, value));
  function restingFrame({ rect, lift, safeBottom, min, max }, value) {
    const restingHeight = Math.round(Math.max(min, Math.min(max, value)));
    const bottom = rect.top + stage.clientTop + stage.clientHeight;
    return { left: rect.left + stage.clientLeft, bottom, top: bottom - restingHeight - Math.max(lift, safeBottom), restingHeight };
  }
  function resize(value, layout = bounds()) {
    const { min, max, lift, safeBottom, viewport, viewportTop } = layout;
    const rest = restingFrame(layout, value);
    if (!position) height = rest.restingHeight;
    const { clientHeight: viewportHeight, clientWidth: viewportWidth } = document.documentElement;
    const fullscreen = position === 1;
    const raised = position > 0 && !fullscreen;
    const fullLift = viewport ? Math.max(0, viewportHeight - viewport.height - viewportTop) : 0;
    const fullHeight = Math.round(viewport?.height || viewportHeight);
    const sheetLift = lift + (fullLift - lift) * position;
    let visibleHeight = fullscreen ? fullHeight : rest.restingHeight;
    let sheetHeight = fullscreen ? viewportHeight - viewportTop : rest.restingHeight + Math.max(lift, safeBottom);
    let mapClearance = sheetHeight;
    if (raised) {
      const top = rest.top + (viewportTop - rest.top) * position;
      const bottom = rest.bottom + (viewportHeight - rest.bottom) * position;
      const left = rest.left * (1 - position);
      const width = stage.clientWidth + (viewportWidth - stage.clientWidth) * position;
      sheetHeight = bottom - top;
      mapClearance = rest.bottom - top;
      visibleHeight = Math.round(rest.restingHeight + rest.top - top);
      drawer.style.setProperty('--map-drawer-top', `${top}px`);
      drawer.style.setProperty('--map-drawer-left', `${left}px`);
      drawer.style.setProperty('--map-drawer-width', `${width}px`);
      drawer.style.setProperty('--map-drawer-position', position);
    }
    drawer.classList.toggle('is-fullscreen', fullscreen);
    drawer.classList.toggle('is-raised', raised);
    // Keep content above the visual viewport's bottom, but continue the sheet
    // behind floating browser/input bars so the map cannot show through a gap.
    drawer.style.setProperty('--map-drawer-lift', `${sheetLift}px`);
    drawer.style.height = `${sheetHeight}px`;
    const compact = visibleHeight < 112;
    drawer.classList.toggle('is-compact', compact);
    body.inert = compact;
    handle.setAttribute('aria-valuemin', min); handle.setAttribute('aria-valuemax', position ? fullHeight : max);
    handle.setAttribute('aria-valuenow', visibleHeight);
    handle.setAttribute('aria-valuetext', fullscreen ? 'Full screen' : `${visibleHeight} pixels tall${compact ? ', compact' : ''}`);
    collapse.setAttribute('aria-label', position ? 'Restore map details height' : compact ? 'Expand map details' : 'Minimize map details');
    collapse.setAttribute('aria-expanded', String(!compact));
    stage.style.setProperty('--map-drawer-height', drawer.hidden ? '0px' : `${mapClearance}px`);
  }
  function drawerFrame() {
    const { left, top, width, height: frameHeight } = drawer.getBoundingClientRect();
    const { padding, borderRadius } = window.getComputedStyle(drawer);
    return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${frameHeight}px`, padding, borderRadius };
  }
  function stopSnap() {
    if (!snapAnimation) return;
    snapAnimation.cancel();
    snapAnimation = null;
    drawer.classList.remove('is-snapping');
  }
  function setPosition(next, animate = false, layout) {
    if (position === next) return;
    const from = animate && !drawer.hidden && !reducedMotion.matches ? drawerFrame() : null;
    stopSnap();
    position = next;
    returningToTop = false;
    resize(height, layout);
    if (from) {
      const to = drawerFrame();
      drawer.classList.add('is-snapping');
      // Keep both endpoints in viewport coordinates so the handle and safe-area
      // padding move together as the sheet switches between anchored and fixed.
      const animation = drawer.animate([from, to], {
        duration: 360, easing: 'cubic-bezier(.25,.65,.25,1)', fill: 'both',
      });
      snapAnimation = animation;
      animation.onfinish = () => { if (snapAnimation === animation) stopSnap(); };
    }
  }
  function travel(layout, restingHeight = height) {
    return Math.max(1, restingFrame(layout, restingHeight).top - layout.viewportTop);
  }
  function followRunningSnap() {
    if (!snapAnimation) return;
    const layout = bounds();
    const top = drawer.getBoundingClientRect().top;
    const current = clampPosition((restingFrame(layout, height).top - top) / travel(layout));
    stopSnap();
    setPosition(current, false, layout);
  }
  function render() {
    if (!media.matches) return;
    const open = panels.filter(p => p.available);
    if (!open.includes(active)) active = open[0];
    const changed = rendered !== active;
    if (changed && rendered && !rendered.node.hidden) rendered.scrollTop = body.scrollTop;
    drawer.hidden = !active;
    if (!active) { stopSnap(); setPosition(0); }
    tabs.hidden = open.length < 2;
    for (const p of panels) {
      p.tab.hidden = !p.available;
      p.tab.setAttribute('aria-pressed', String(p === active));
      p.node.classList.toggle('drawer-active-panel', p === active);
      p.node.inert = p !== active;
    }
    title.textContent = active?.label || 'Map details';
    resize(height || Math.min(380, stage.clientHeight * .5));
    if (changed) {
      returningToTop = false;
      touch = null;
      body.scrollTop = active?.scrollTop || 0;
      rendered = active;
    }
  }
  function refresh() {
    if (!media.matches) return;
    let opened;
    for (const p of panels) {
      const visible = !p.node.hidden && !(stage.classList.contains('embedded-active') && ['map-place', 'map-search-content', 'map-directions', 'map-fuel-card', 'map-feature-details'].includes(p.id));
      if (!visible) p.dismissed = false;
      const available = visible && !p.dismissed;
      if (available && !p.available && (p.id !== 'map-fuel-card' || !active)) opened = p;
      p.available = available;
    }
    if (opened) { active = opened; if (height < 112) height = expandedHeight || 300; }
    render();
  }
  map.on('transitroutefit',()=>{
    if(!media.matches)return;
    refresh();
    setPosition(0);
    resize(Math.min(280,Math.max(200,stage.clientHeight*.36)));
  });
  function show(id, reveal = false) {
    if (!media.matches) return;
    const p = panels.find(p => p.id === id);
    if (!p || p.node.hidden) return;
    const changed = active !== p;
    p.dismissed = false;
    refresh(); active = p;
    if (reveal && height < 112) height = expandedHeight || 300;
    if (reveal && changed && !position && id === 'map-directions') height = Math.max(height, Math.min(420, bounds().max));
    render();
  }
  function minimize() {
    if (position) setPosition(0, true);
    else if (height < 112) resize(expandedHeight || 300);
    else { expandedHeight = height; resize(64); }
  }
  let revealFrame;
  function revealPoint(point) {
    cancelAnimationFrame(revealFrame);
    revealFrame = requestAnimationFrame(() => {
      if (!media.matches || drawer.hidden || position === 1 || stage.classList.contains('streetview-active') || stage.classList.contains('navigating')) return;
      const bottom = stage.getBoundingClientRect().bottom - drawer.getBoundingClientRect().top + 24;
      const options={paddingTopLeft:[24,148],paddingBottomRight:[24,bottom],animate:false};
      if(map.native3D?.active)map.native3D.revealPoint(point,options);else map.panInside([point.lat,point.lng],options);
    });
  }
  function closeActive() {
    if (!active) return;
    const previous = active;
    if (previous.id === 'map-feature-details') map.closePopup();
    else if (previous.close) $(previous.close).click();
    else if (previous.id === 'map-search-content') previous.node.hidden = true;
    else previous.dismissed = true;
    refresh();
    (active ? handle : $('gregle-map')).focus({ preventScroll: true });
  }
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    followRunningSnap();
    gesture = { id: event.pointerId, y: event.clientY, height, position, moved: false };
    handle.setPointerCapture(event.pointerId); drawer.classList.add('is-resizing');
  });
  handle.addEventListener('pointermove', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const distance = gesture.y - event.clientY;
    if (!gesture.moved && Math.abs(distance) <= 4) return;
    gesture.moved = true;
    if (!gesture.position && distance <= 0) {
      setPosition(0);
      resize(gesture.height + distance);
      return;
    }
    const layout = bounds();
    height = gesture.height;
    setPosition(clampPosition(gesture.position + distance / travel(layout, height)), false, layout);
  });
  const finish = event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const moved = gesture.moved;
    gesture = null; drawer.classList.remove('is-resizing');
    if (height >= 112) expandedHeight = height;
    if (!moved && event.type === 'pointerup') minimize();
  };
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
  handle.addEventListener('lostpointercapture', finish);
  handle.addEventListener('keydown', event => {
    const layout = bounds();
    const steps = { ArrowUp: 32, ArrowDown: -32, PageUp: 100, PageDown: -100 };
    if (position && event.key in steps) {
      event.preventDefault();
      setPosition(clampPosition(position + steps[event.key] / travel(layout)), false, layout);
      return;
    }
    const values = { ArrowUp: height + 32, ArrowDown: height - 32, PageUp: height + 100, PageDown: height - 100, Home: layout.min, End: layout.max };
    if (event.key in values) {
      event.preventDefault();
      setPosition(0);
      resize(values[event.key]);
    }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); minimize(); }
  });
  collapse.addEventListener('click', minimize);
  $('map-drawer-close').addEventListener('click', closeActive);
  const scrollsIndependently = target => {
    for (let node = target; node && node !== body; node = node.parentElement) {
      if (node.matches('select, textarea, input[type="range"], [contenteditable]')) return true;
      if (node.scrollHeight > node.clientHeight && /^(auto|scroll)$/.test(window.getComputedStyle(node).overflowY)) return true;
    }
    return false;
  };
  body.addEventListener('touchstart', event => {
    touch = null;
    returningToTop = false;
    if (event.touches.length !== 1 || scrollsIndependently(event.target)) return;
    const { identifier, clientX, clientY } = event.touches[0];
    touch = { identifier, x: clientX, y: clientY };
  }, { passive: true });
  body.addEventListener('touchmove', event => {
    const point = event.touches[0];
    if (!touch || event.touches.length !== 1 || point.identifier !== touch.identifier) return;
    let delta = touch.y - point.clientY;
    if (!touch.vertical) {
      if (Math.abs(point.clientX - touch.x) > Math.max(5, Math.abs(delta))) touch = null;
      if (!touch || Math.abs(delta) < 5) return;
      touch.vertical = true;
      followRunningSnap();
    }
    touch.y = point.clientY;
    if (!delta) return;
    const movingSheet = (delta > 0 && position < 1) || (delta < 0 && position > 0 && body.scrollTop <= 1);
    if (!movingSheet && !touch.claimed) {
      returningToTop = position === 1 && delta < 0;
      return;
    }
    if (event.cancelable) {
      event.preventDefault();
      touch.claimed = true;
    }
    touch.dragging = true;
    returningToTop = false;
    // When a drag has taken over from the browser, spend downward movement on
    // the content first. Spend any upward movement past full height scrolling it.
    if (touch.claimed && position === 1 && delta < 0 && body.scrollTop > 0) {
      const scroll = Math.min(body.scrollTop, -delta);
      body.scrollTop -= scroll;
      delta += scroll;
    }
    const layout = bounds();
    const distance = travel(layout);
    const next = clampPosition(position + delta / distance);
    const remaining = delta - (next - position) * distance;
    setPosition(next, false, layout);
    if (touch.claimed && next === 1 && remaining > 0) body.scrollTop += remaining;
  }, { passive: false });
  body.addEventListener('touchend', () => {
    if (touch?.vertical && !touch.dragging && returningToTop && body.scrollTop <= 1) setPosition(0, true);
    touch = null;
  });
  body.addEventListener('touchcancel', () => { touch = null; });
  body.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || scrollsIndependently(event.target)) return;
    const delta = event.deltaY;
    if ((position < 1 && delta > 0) || (position > 0 && delta < 0 && body.scrollTop <= 1)) {
      if (event.cancelable) event.preventDefault();
      setPosition(delta > 0 ? 1 : 0, true);
    } else {
      returningToTop = position === 1 && delta < 0;
    }
  }, { passive: false });
  body.addEventListener('scroll', () => {
    const scrollTop = body.scrollTop;
    if (rendered && !rendered.node.hidden) rendered.scrollTop = scrollTop;
    if (!touch && position === 1 && returningToTop && scrollTop <= 1) setPosition(0, true);
  });
  drawer.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeActive(); }
  });
  // A focused field must remain reachable above the phone keyboard.
  body.addEventListener('focusin', event => {
    if (event.target.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea')) {
      returningToTop = false;
      if (!position) resize(Math.max(height, Math.min(420, bounds().max)));
      event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });
  function configurePopup(popup) {
    if (!popup || popupOptions.has(popup)) return;
    popupOptions.set(popup, popup.options.autoPan);
    if (media.matches) popup.options.autoPan = false;
  }
  function restorePopup() {
    if (!popupState) return;
    const { node, home } = popupState;
    home.replaceWith(node); popupState = null;
    $('map-feature-details').hidden = true;
  }
  function showPopup(popup) {
    restorePopup();
    if (!media.matches) return;
    const node = popup.getElement()?.querySelector('.leaflet-popup-content');
    if (!node) return;
    const home = document.createComment('popup content home');
    node.before(home); popupState = { node, home, popup };
    $('map-feature-details').append(node); $('map-feature-details').hidden = false;
    show('map-feature-details', true);
  }
  map.on('layeradd', event => configurePopup(event.layer.getPopup?.()));
  map.on('layerremove', event => {
    const p = event.layer.getPopup?.();
    if (popupOptions.has(p)) { p.options.autoPan = popupOptions.get(p); popupOptions.delete(p); }
  });
  map.on('popupopen', event => {
    if (['aircraft-map-popup', 'vessels-map-popup'].includes(event.popup.options.className)) return;
    currentPopup = event.popup;
    showPopup(event.popup);
  });
  map.on('popupclose', event => {
    if (currentPopup === event.popup) currentPopup = null;
    if (popupState?.popup === event.popup) { restorePopup(); refresh(); }
  });
  const observer = new MutationObserver(refresh);
  for (const p of panels) observer.observe(p.node, { attributes: true, attributeFilter: ['hidden'] });
  observer.observe($('place-name'), { childList: true, characterData: true, subtree: true });
  observer.observe(stage, { attributes: true, attributeFilter: ['class'] });
  function layout() {
    const focus = document.activeElement;
    if (!media.matches) restorePopup();
    for (const p of panels) {
      if (media.matches) body.append(p.node);
      else { p.home.after(p.node); p.node.classList.remove('drawer-active-panel'); p.node.inert = false; p.available = false; }
    }
    for (const { node, home, top } of topActions) (media.matches ? top : home).after(node);
    stage.classList.toggle('has-mobile-drawer', media.matches);
    for (const [popup, autoPan] of popupOptions) popup.options.autoPan = media.matches ? false : autoPan;
    if (!media.matches) { drawer.hidden = true; stopSnap(); setPosition(0); stage.style.removeProperty('--map-drawer-height'); }
    else { refresh(); if (currentPopup && !popupState) showPopup(currentPopup); }
    if (focus && focus !== document.body && focus.isConnected && !focus.closest('[inert]') && !(document.body.classList.contains('vehicle-layout') && focus.matches('input, textarea'))) focus.focus({ preventScroll: true });
  }
  media.addEventListener('change', layout);
  const resizeViewport = () => {
    if (!media.matches) return;
    stopSnap();
    resize(height);
  };
  new ResizeObserver(resizeViewport).observe(stage);
  window.visualViewport?.addEventListener('resize', () => {
    if (!media.matches) return;
    returningToTop = false;
    resizeViewport();
    // The keyboard finishes opening after focusin; scroll again at its final size.
    const focus = document.activeElement;
    if (body.contains(focus)) focus.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  window.visualViewport?.addEventListener('scroll', resizeViewport);
  layout();
  return { show, revealPoint };
};
