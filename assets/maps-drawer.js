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
  let fullscreen = false, touch, returningToTop = false, previousScrollTop = 0, snapAnimation;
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
  const bounds = () => {
    const viewport = window.visualViewport;
    const bottom = stage.getBoundingClientRect().bottom;
    const lift = viewport ? Math.max(0, bottom - viewport.height - viewport.offsetTop) : 0;
    // Leave the search/tools reachable; allow more room when the keyboard is open.
    const clearance = lift > 100 ? 84 : 148;
    const safeBottom = parseFloat(window.getComputedStyle(stage).getPropertyValue('--map-home-inset')) || 0;
    return { min: 64, max: Math.max(64, stage.clientHeight - Math.max(lift, safeBottom) - clearance), lift, safeBottom };
  };
  function resize(value) {
    const { min, max, lift, safeBottom } = bounds();
    if (!fullscreen) height = Math.round(Math.max(min, Math.min(max, value)));
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop || 0;
    const viewportHeight = document.documentElement.clientHeight;
    const sheetLift = fullscreen && viewport ? Math.max(0, viewportHeight - viewport.height - viewportTop) : lift;
    const visibleHeight = fullscreen ? Math.round(viewport?.height || viewportHeight) : height;
    const sheetHeight = fullscreen ? viewportHeight - viewportTop : height + Math.max(lift, safeBottom);
    // Keep content above the visual viewport's bottom, but continue the sheet
    // behind floating browser/input bars so the map cannot show through a gap.
    drawer.style.setProperty('--map-drawer-lift', `${sheetLift}px`);
    drawer.style.height = `${sheetHeight}px`;
    const compact = !fullscreen && height < 112;
    drawer.classList.toggle('is-compact', compact);
    body.inert = compact;
    handle.setAttribute('aria-valuemin', min); handle.setAttribute('aria-valuemax', fullscreen ? visibleHeight : max);
    handle.setAttribute('aria-valuenow', visibleHeight);
    handle.setAttribute('aria-valuetext', fullscreen ? 'Full screen' : `${height} pixels tall${compact ? ', compact' : ''}`);
    collapse.setAttribute('aria-label', fullscreen ? 'Restore map details height' : compact ? 'Expand map details' : 'Minimize map details');
    collapse.setAttribute('aria-expanded', String(!compact));
    stage.style.setProperty('--map-drawer-height', drawer.hidden ? '0px' : `${sheetHeight}px`);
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
  function setFullscreen(enabled, animate = true) {
    if (fullscreen === enabled) return;
    const from = animate && !drawer.hidden && !reducedMotion.matches ? drawerFrame() : null;
    stopSnap();
    fullscreen = enabled;
    returningToTop = false;
    if (touch) touch.snapped = true;
    drawer.classList.toggle('is-fullscreen', enabled);
    resize(height);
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
    previousScrollTop = body.scrollTop;
  }
  function render() {
    if (!media.matches) return;
    const open = panels.filter(p => p.available);
    if (!open.includes(active)) active = open[0];
    const changed = rendered !== active;
    if (changed && rendered && !rendered.node.hidden) rendered.scrollTop = body.scrollTop;
    drawer.hidden = !active;
    if (!active) { stopSnap(); setFullscreen(false, false); }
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
      previousScrollTop = body.scrollTop;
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
    setFullscreen(false, false);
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
    if (reveal && changed && !fullscreen && id === 'map-directions') height = Math.max(height, Math.min(420, bounds().max));
    render();
  }
  function minimize() {
    if (fullscreen) setFullscreen(false);
    else if (height < 112) resize(expandedHeight || 300);
    else { expandedHeight = height; resize(64); }
  }
  let revealFrame;
  function revealPoint(point) {
    cancelAnimationFrame(revealFrame);
    revealFrame = requestAnimationFrame(() => {
      if (!media.matches || drawer.hidden || fullscreen || stage.classList.contains('streetview-active') || stage.classList.contains('navigating')) return;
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
    gesture = { id: event.pointerId, y: event.clientY, height: fullscreen ? bounds().max : height, moved: false };
    stopSnap();
    handle.setPointerCapture(event.pointerId); drawer.classList.add('is-resizing');
  });
  handle.addEventListener('pointermove', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (Math.abs(event.clientY - gesture.y) > 4) gesture.moved = true;
    if (gesture.moved) {
      const distance = gesture.y - event.clientY;
      if (fullscreen && distance >= 0) return;
      setFullscreen(false, false);
      resize(gesture.height + distance);
    }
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
    const { min, max } = bounds();
    const values = { ArrowUp: height + 32, ArrowDown: height - 32, PageUp: height + 100, PageDown: height - 100, Home: min, End: max };
    if (event.key in values) {
      event.preventDefault();
      setFullscreen(false, false);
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
  function scrollDrawer(delta, event) {
    if ((!fullscreen && delta > 0) || (fullscreen && delta < 0 && body.scrollTop <= 1)) {
      if (event.cancelable) event.preventDefault();
      setFullscreen(!fullscreen);
    } else {
      returningToTop = fullscreen && delta < 0;
    }
  }
  body.addEventListener('touchstart', event => {
    touch = null;
    returningToTop = false;
    if (event.touches.length !== 1 || scrollsIndependently(event.target)) return;
    const { identifier, clientX, clientY } = event.touches[0];
    touch = { identifier, x: clientX, y: clientY };
  }, { passive: true });
  body.addEventListener('touchmove', event => {
    const point = event.touches[0];
    if (!touch || touch.snapped || event.touches.length !== 1 || point.identifier !== touch.identifier) return;
    const delta = touch.y - point.clientY;
    if (!touch.vertical) {
      if (Math.abs(point.clientX - touch.x) > Math.max(10, Math.abs(delta))) touch = null;
      if (!touch || Math.abs(delta) < 10) return;
      touch.vertical = true;
    }
    touch.y = point.clientY;
    if (delta) scrollDrawer(delta, event);
  }, { passive: false });
  const endTouch = () => { touch = null; };
  body.addEventListener('touchend', endTouch);
  body.addEventListener('touchcancel', endTouch);
  body.addEventListener('wheel', event => {
    if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX) && !scrollsIndependently(event.target)) {
      scrollDrawer(event.deltaY, event);
    }
  }, { passive: false });
  body.addEventListener('scroll', () => {
    const scrollTop = body.scrollTop;
    if (rendered && !rendered.node.hidden) rendered.scrollTop = scrollTop;
    if (fullscreen && returningToTop && previousScrollTop > 1 && scrollTop <= 1) setFullscreen(false);
    previousScrollTop = scrollTop;
  });
  drawer.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeActive(); }
  });
  // A focused field must remain reachable above the phone keyboard.
  body.addEventListener('focusin', event => {
    if (event.target.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea')) {
      returningToTop = false;
      resize(Math.max(height, Math.min(420, bounds().max)));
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
    stage.classList.toggle('has-mobile-drawer', media.matches);
    for (const [popup, autoPan] of popupOptions) popup.options.autoPan = media.matches ? false : autoPan;
    if (!media.matches) { drawer.hidden = true; stopSnap(); setFullscreen(false, false); stage.style.removeProperty('--map-drawer-height'); }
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
