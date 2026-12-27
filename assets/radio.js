(() => {
  'use strict';
  const { featured, Directory, Player, MediaControls, localMatches, normalizeStation, mergeStations } = GregleRadio;
  const get = id => document.getElementById(id);
  const countryNames = new Map([["AF","Afghanistan"],["AX","Åland Islands"],["AL","Albania"],["DZ","Algeria"],["AS","American Samoa"],["AD","Andorra"],["AO","Angola"],["AI","Anguilla"],["AQ","Antarctica"],["AG","Antigua & Barbuda"],["AR","Argentina"],["AM","Armenia"],["AW","Aruba"],["AU","Australia"],["AT","Austria"],["AZ","Azerbaijan"],["BS","Bahamas"],["BH","Bahrain"],["BD","Bangladesh"],["BB","Barbados"],["BY","Belarus"],["BE","Belgium"],["BZ","Belize"],["BJ","Benin"],["BM","Bermuda"],["BT","Bhutan"],["BO","Bolivia"],["BA","Bosnia & Herzegovina"],["BW","Botswana"],["BR","Brazil"],["IO","British Indian Ocean Territory"],["VG","British Virgin Islands"],["BN","Brunei"],["BG","Bulgaria"],["BF","Burkina Faso"],["BI","Burundi"],["KH","Cambodia"],["CM","Cameroon"],["CA","Canada"],["CV","Cape Verde"],["BQ","Caribbean Netherlands"],["KY","Cayman Islands"],["CF","Central African Republic"],["TD","Chad"],["CL","Chile"],["CN","China"],["CX","Christmas Island"],["CC","Cocos (Keeling) Islands"],["CO","Colombia"],["KM","Comoros"],["CG","Congo - Brazzaville"],["CD","Congo - Kinshasa"],["CK","Cook Islands"],["CR","Costa Rica"],["CI","Côte d’Ivoire"],["HR","Croatia"],["CU","Cuba"],["CW","Curaçao"],["CY","Cyprus"],["CZ","Czechia"],["DK","Denmark"],["DJ","Djibouti"],["DM","Dominica"],["DO","Dominican Republic"],["EC","Ecuador"],["EG","Egypt"],["SV","El Salvador"],["GQ","Equatorial Guinea"],["ER","Eritrea"],["EE","Estonia"],["SZ","Eswatini"],["ET","Ethiopia"],["FK","Falkland Islands"],["FO","Faroe Islands"],["FJ","Fiji"],["FI","Finland"],["FR","France"],["GF","French Guiana"],["PF","French Polynesia"],["TF","French Southern Territories"],["GA","Gabon"],["GM","Gambia"],["GE","Georgia"],["DE","Germany"],["GH","Ghana"],["GI","Gibraltar"],["GR","Greece"],["GL","Greenland"],["GD","Grenada"],["GP","Guadeloupe"],["GU","Guam"],["GT","Guatemala"],["GG","Guernsey"],["GN","Guinea"],["GW","Guinea-Bissau"],["GY","Guyana"],["HT","Haiti"],["HN","Honduras"],["HK","Hong Kong SAR China"],["HU","Hungary"],["IS","Iceland"],["IN","India"],["ID","Indonesia"],["IR","Iran"],["IQ","Iraq"],["IE","Ireland"],["IM","Isle of Man"],["IL","Israel"],["IT","Italy"],["JM","Jamaica"],["JP","Japan"],["JE","Jersey"],["JO","Jordan"],["KZ","Kazakhstan"],["KE","Kenya"],["KI","Kiribati"],["XK","Kosovo"],["KW","Kuwait"],["KG","Kyrgyzstan"],["LA","Laos"],["LV","Latvia"],["LB","Lebanon"],["LS","Lesotho"],["LR","Liberia"],["LY","Libya"],["LI","Liechtenstein"],["LT","Lithuania"],["LU","Luxembourg"],["MO","Macao SAR China"],["MG","Madagascar"],["MW","Malawi"],["MY","Malaysia"],["MV","Maldives"],["ML","Mali"],["MT","Malta"],["MH","Marshall Islands"],["MQ","Martinique"],["MR","Mauritania"],["MU","Mauritius"],["YT","Mayotte"],["MX","Mexico"],["FM","Micronesia"],["MD","Moldova"],["MC","Monaco"],["MN","Mongolia"],["ME","Montenegro"],["MS","Montserrat"],["MA","Morocco"],["MZ","Mozambique"],["MM","Myanmar (Burma)"],["NA","Namibia"],["NR","Nauru"],["NP","Nepal"],["NL","Netherlands"],["NC","New Caledonia"],["NZ","New Zealand"],["NI","Nicaragua"],["NE","Niger"],["NG","Nigeria"],["NU","Niue"],["KP","North Korea"],["MK","North Macedonia"],["NO","Norway"],["OM","Oman"],["PK","Pakistan"],["PW","Palau"],["PS","Palestinian Territories"],["PA","Panama"],["PG","Papua New Guinea"],["PY","Paraguay"],["PE","Peru"],["PH","Philippines"],["PL","Poland"],["PT","Portugal"],["PR","Puerto Rico"],["QA","Qatar"],["RE","Réunion"],["RO","Romania"],["RU","Russia"],["RW","Rwanda"],["SM","San Marino"],["ST","São Tomé & Príncipe"],["SA","Saudi Arabia"],["SN","Senegal"],["RS","Serbia"],["SC","Seychelles"],["SL","Sierra Leone"],["SG","Singapore"],["SX","Sint Maarten"],["SK","Slovakia"],["SI","Slovenia"],["SB","Solomon Islands"],["SO","Somalia"],["ZA","South Africa"],["KR","South Korea"],["SS","South Sudan"],["ES","Spain"],["LK","Sri Lanka"],["SH","St. Helena"],["KN","St. Kitts & Nevis"],["LC","St. Lucia"],["MF","St. Martin"],["PM","St. Pierre & Miquelon"],["VC","St. Vincent & Grenadines"],["SD","Sudan"],["SR","Suriname"],["SJ","Svalbard & Jan Mayen"],["SE","Sweden"],["CH","Switzerland"],["SY","Syria"],["TW","Taiwan"],["TJ","Tajikistan"],["TZ","Tanzania"],["TH","Thailand"],["TL","Timor-Leste"],["TG","Togo"],["TO","Tonga"],["TT","Trinidad & Tobago"],["TN","Tunisia"],["TR","Türkiye"],["TM","Turkmenistan"],["TC","Turks & Caicos Islands"],["TV","Tuvalu"],["UM","U.S. Outlying Islands"],["VI","U.S. Virgin Islands"],["UG","Uganda"],["UA","Ukraine"],["AE","United Arab Emirates"],["GB","United Kingdom"],["US","United States"],["UY","Uruguay"],["UZ","Uzbekistan"],["VU","Vanuatu"],["VA","Vatican City"],["VE","Venezuela"],["VN","Vietnam"],["WF","Wallis & Futuna"],["XX","XX"],["YE","Yemen"],["ZM","Zambia"],["ZW","Zimbabwe"]]);
  const countryName = code => countryNames.get(code) || code || 'Worldwide';
  for (const [code, name] of countryNames) {
    const option = document.createElement('option'); option.value = code; option.textContent = name;
    get('countryFilter').appendChild(option);
  }
  const { StationLibrary } = GregleRadio;
  const directory = new Directory();
  let storage;
  try { storage = window.localStorage; } catch { /* Use the in-memory lists. */ }
  const library = new StationLibrary(storage, () => { get('storageStatus').hidden = false; });
  const query = get('stationQuery'), country = get('countryFilter'), grid = get('stationResults');
  const catalogue = new Map(featured.map(s => [s.id, s]));
  const picks = ['bbc-radio-1', 'nrk-p3', 'cbc-victoria', 'fip'].map(id => catalogue.get(id));
  const initial = [...picks, ...featured.filter(s => !picks.includes(s))];
  const logos = {
    'bbc-radio-2': 'bbc_radio_two.png', 'bbc-6-music': 'bbc_6music.png',
    'nrk-p2': 'nrk-p2.svg', 'nrk-mp3': 'nrk-mp3.svg', 'nrk-p3-musikk': 'nrk-p3musikk.svg', 'nrk-jazz': 'nrk-jazz.svg'
  };
  const labels = { 'cbc-victoria': 'CBC', 'cbc-music': 'CBC', fip: 'fip', 'radio-paradise': 'RP' };
  const views = document.querySelectorAll('[data-view]');
  const shortcuts = document.querySelectorAll('[data-country]');
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let view = 'discover', slide = 0, results = initial;
  let current = null, state = 'stopped', recorded = false;
  const pageTitle = document.title;
  function cover(node, station) {
    node.replaceChildren();
    node.className = 'cover';
    const image = station.artwork?.src || (logos[station.id] && 'assets/radio-logos/' + logos[station.id]);
    if (image) {
      const img = new Image();
      img.alt = ''; img.src = image;
      if (image.endsWith('.svg')) img.className = 'wordmark';
      node.append(img);
    } else {
      if (labels[station.id]) node.classList.add(station.id);
      node.textContent = labels[station.id] || Array.from(station.name).slice(0, 2).join('').toUpperCase();
    }
  }
  function describe(button, text) {
    button.title = text;
    button.setAttribute('aria-label', text);
  }
  function symbol(button, name) { button.querySelector('use').setAttribute('href', '#' + name); }
  function updateStar(button, station) {
    const saved = library.has(station);
    button.setAttribute('aria-pressed', String(saved));
    describe(button, saved ? 'Remove ' + station.name + ' from favourites' : 'Add ' + station.name + ' to favourites');
  }
  function action(station) {
    if (station.id !== current?.id) return 'play';
    return state === 'playing' ? 'pause' : state === 'loading' ? 'stop' : 'play';
  }
  function updatePlay(button, station) {
    const mode = action(station);
    const label = mode === 'pause' ? 'Pause' : mode === 'stop' ? 'Cancel' :
      station.id === current?.id && state === 'error' ? 'Retry' : 'Play';
    symbol(button, mode);
    describe(button, label + ' ' + station.name);
    return label;
  }
  function link(node, station) {
    node.hidden = !station.homepage;
    if (station.homepage) node.href = station.homepage;
    else node.removeAttribute('href');
    describe(node, station.name + ' website');
  }
  function updateButtons() {
    const pick = picks[slide];
    updateStar(get('featureStar'), pick);
    const label = updatePlay(get('featurePlay'), pick);
    get('featurePlay').querySelector('span').textContent = label === 'Play' ? 'Play live' : label;
    if (current) {
      updateStar(get('playerStar'), current);
      updatePlay(get('togglePlayback'), current);
    }
    syncMini();
    for (const node of grid.querySelectorAll('.station')) {
      const station = results[Number(node.dataset.index)];
      node.classList.toggle('active', current?.id === station.id && state !== 'error');
      updateStar(node.querySelector('.star'), station);
      const verb = updatePlay(node.querySelector('.tune'), station);
      describe(node.querySelector('.listen'), verb + ' ' + station.name + ', ' + countryName(station.country));
    }
  }
  function showSlide(change) {
    slide = (slide + change + picks.length) % picks.length;
    const station = picks[slide];
    get('spotlight').dataset.slide = slide;
    get('featureName').textContent = station.name;
    get('featureDetail').textContent = countryName(station.country) + ' · ' + station.tags;
    link(get('featureWebsite'), station);
    get('dots').replaceChildren(...picks.map((_, i) => {
      const dot = document.createElement('i'); dot.classList.toggle('on', i === slide); return dot;
    }));
    updateButtons();
  }
  get('previous').onclick = () => showSlide(-1);
  get('following').onclick = () => showSlide(1);
  get('featurePlay').onclick = () => listen(picks[slide]);
  get('featureStar').onclick = () => toggleStar(picks[slide]);
  get('playerStar').onclick = () => toggleStar(current);

  function toggleStar(station) {
    library.toggle(station);
    if (view === 'favourites') renderLibrary();
    else updateButtons();
  }
  const mediaControls = new MediaControls({
    onPlay: () => player.resume(), onPause: () => player.pause(), onStop: () => player.stop()
  });
  function refreshNowPlaying() {
    document.title = current && state !== 'error' ? current.name : pageTitle;
    mediaControls.update({ station: current, state });
  }
  document.addEventListener('visibilitychange', refreshNowPlaying);
  window.addEventListener('pageshow', refreshNowPlaying);
  window.addEventListener('pagehide', () => player.stop());
  const player = new Player({
    Hls: window.Hls,
    createAudio() {
      const audio = document.createElement('audio');
      get('audioHost').replaceChildren(audio);
      return audio;
    },
    onChange(update) {
      state = update.state;
      current = state === 'stopped' ? null : update.station;
      refreshNowPlaying();
      get('player').hidden = !current || !!(mini && !mini.host);
      if (current) {
        cover(get('nowLogo'), current);
        link(get('stationWebsite'), current);
        get('nowName').textContent = current.name;
        get('playState').textContent = { loading: 'Connecting…', playing: 'Live', paused: 'Paused', error: 'Unavailable' }[state];
        get('player').dataset.state = state;
        get('playerStatus').textContent = update.message || '';
        get('playerStatus').hidden = !update.message;
        // Waiting, reconnecting and resuming can all trigger another playing event.
        if (state === 'playing' && !recorded) {
          recorded = true;
          library.record(current);
          directory.recordClick(current);
          if (view === 'history') renderLibrary();
        }
      }
      updateButtons();
    }
  });
  function listen(station) {
    if (action(station) === 'pause') return player.pause();
    if (action(station) === 'stop') return player.stop();
    if (station.id === current?.id && state === 'paused') return player.resume();
    recorded = false;
    document.title = station.name;
    player.play(station);
  }
  get('togglePlayback').onclick = () => listen(current);
  get('stopPlayback').onclick = () => player.stop();
  const volume = get('volume');
  let lastLevel = 80;
  function changeVolume() {
    const level = Number(volume.value);
    if (level) lastLevel = level;
    player.volume = level / 100;
    if (player.audio) player.audio.volume = player.volume;
    symbol(get('muteButton'), level ? 'sound' : 'mute');
    describe(get('muteButton'), level ? 'Mute' : 'Unmute');
    syncMini();
  }
  // iOS uses device volume and may ignore or reject programmatic changes.
  try {
    const probe = document.createElement('audio');
    probe.volume = .5;
    if (probe.volume !== .5) get('muteButton').parentElement.hidden = true;
  } catch { get('muteButton').parentElement.hidden = true; }
  volume.oninput = changeVolume;
  get('muteButton').onclick = () => { volume.value = Number(volume.value) ? 0 : lastLevel; changeVolume(); };
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--player-height', get('player').offsetHeight + 'px');
  }).observe(get('player'));

  // The original page owns the only audio element. The mini player mirrors its
  // controls, so opening, docking and changing windows never reload the stream.
  const popout = get('popout');
  let mini = null;
  function syncMini() {
    if (!mini) return;
    if (!current) { dock(); return; }
    if (mini.host?.closed) { windowClosed(mini.host); return; }
    const { root, find, host } = mini;
    if (host) host.document.title = current.name + ' · Gregle Radio';
    if (root.dataset.station !== current.id) {
      root.dataset.station = current.id;
      cover(find('.cover'), current);
      find('h2').textContent = current.name;
      find('.mini-country').textContent = [countryName(current.country), current.tags].filter(Boolean).join(' · ');
      link(find('a'), current);
    }
    root.dataset.state = state;
    find('.mini-state').textContent = get('playState').textContent;
    const message = find('.mini-message');
    message.textContent = get('playerStatus').textContent;
    message.hidden = !message.textContent;
    updateStar(find('.star'), current);
    updatePlay(find('.mini-play'), current);
    find('input').value = volume.value;
    symbol(find('.mini-mute'), Number(volume.value) ? 'sound' : 'mute');
    describe(find('.mini-mute'), Number(volume.value) ? 'Mute' : 'Unmute');
  }

  // An embedded browser can accept a window request, then discard the window
  // immediately. Treat that as a blocked popup, but respect normal user closes.
  function windowClosed(host) {
    if (mini?.host !== host) return;
    const blocked = performance.now() - mini.opened < 450;
    dock(false);
    if (blocked && current) mountMini(null);
  }

  function dock(closeHost = true) {
    if (!mini) return;
    const { host, root, events, theme } = mini;
    mini = null;
    events.abort();
    theme?.disconnect();
    if (host) {
      if (closeHost && !host.closed) host.close();
    } else root.remove();
    popout.setAttribute('aria-pressed', 'false');
    describe(popout, 'Pop out player');
    symbol(popout, 'pop');
    get('player').hidden = !current;
  }

  function enableDrag(root, signal) {
    const handle = root.querySelector('.mini-handle');
    handle.title = 'Drag to move';
    let dx, dy;
    function position(x, y) {
      root.style.left = Math.max(8, Math.min(x, innerWidth - root.offsetWidth - 8)) + 'px';
      root.style.top = Math.max(8, Math.min(y, innerHeight - root.offsetHeight - 8)) + 'px';
      root.style.bottom = root.style.right = 'auto';
    }
    handle.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      dx = event.clientX - root.offsetLeft;
      dy = event.clientY - root.offsetTop;
      handle.setPointerCapture(event.pointerId);
    };
    handle.onpointermove = event => {
      if (handle.hasPointerCapture(event.pointerId)) position(event.clientX - dx, event.clientY - dy);
    };
    window.addEventListener('resize', () => position(root.offsetLeft, root.offsetTop), { signal });
  }

  function mountMini(host) {
    const root = get('miniPlayer').content.firstElementChild.cloneNode(true);
    const find = selector => root.querySelector(selector);
    const events = new AbortController();
    const { signal } = events;
    const doc = host ? host.document : document;
    mini = { host, root, find, events, opened: performance.now() };
    if (host) {
      doc.documentElement.lang = document.documentElement.lang;
      const sheet = document.querySelector('link[href*="assets/radio.css"]');
      const link = doc.createElement('link');
      link.rel = 'stylesheet'; link.href = sheet.href;
      doc.head.append(link);
      doc.body.className = 'mini-window';
      doc.body.append(document.querySelector('.symbols').cloneNode(true));
      const matchTheme = () => doc.documentElement.classList.toggle('dark-mode', document.documentElement.classList.contains('dark-mode'));
      matchTheme();
      mini.theme = new MutationObserver(matchTheme);
      mini.theme.observe(document.documentElement, { attributes:true, attributeFilter:['class'] });
      host.addEventListener('pagehide', () => windowClosed(host), { once:true, signal });
    } else {
      root.classList.add('floating');
      enableDrag(root, signal);
      get('player').hidden = true;
    }
    doc.body.append(root);
    find('.mini-dock').onclick = () => { dock(); popout.focus({ preventScroll:true }); };
    find('.mini-play').onclick = () => listen(current);
    find('.mini-stop').onclick = () => player.stop();
    find('.star').onclick = () => toggleStar(current);
    find('.volume').hidden = get('muteButton').parentElement.hidden;
    find('.mini-mute').onclick = () => get('muteButton').click();
    find('input').oninput = event => { volume.value = event.target.value; changeVolume(); };
    doc.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented) find('.mini-dock').click();
    }, { signal });
    popout.setAttribute('aria-pressed', 'true');
    describe(popout, 'Return player to page');
    symbol(popout, 'dock');
    syncMini();
    find('.mini-play').focus({ preventScroll:true });
  }

  popout.onclick = async () => {
    if (mini) { dock(); return; }
    popout.disabled = true;
    let host = null;
    try {
      if (window.documentPictureInPicture?.requestWindow) {
        try { host = await window.documentPictureInPicture.requestWindow({ width:360, height:212 }); }
        catch { /* The browser may restrict Picture-in-Picture. */ }
      }
      if (!host && !matchMedia('(pointer: coarse)').matches) {
        try { host = window.open('', '_blank', 'popup,width=360,height=212,resizable=yes'); }
        catch { /* Fall through to the in-page view. */ }
      }
      if (!current) { host?.close(); return; }
      try { mountMini(host?.closed ? null : host); }
      catch (error) {
        dock();
        if (!host) throw error;
        host.close();
        mountMini(null);
      }
    } finally {
      popout.disabled = false;
    }
  };

  function render() {
    const focused = document.activeElement;
    const oldIndex = Number(focused.closest('.station')?.dataset.index);
    const oldAction = ['listen', 'star', 'tune'].find(name => focused.classList.contains(name));
    const oldId = focused.closest('.station')?.dataset.id;
    grid.replaceChildren(...results.map((station, index) => {
      const card = get('stationCard').content.firstElementChild.cloneNode(true);
      card.dataset.index = index;
      card.dataset.id = station.id;
      cover(card.querySelector('.cover'), station);
      card.querySelector('strong').textContent = station.name;
      const genre = station.tags.split(' · ')[0];
      card.querySelector('.detail').textContent = [countryName(station.country), genre].filter(Boolean).join(' · ');
      if (view === 'history') {
        const time = card.querySelector('time');
        time.hidden = false;
        time.dateTime = new Date(station.playedAt).toISOString();
        time.textContent = dateFormat.format(station.playedAt);
      }
      return card;
    }));
    updateButtons();
    if (oldAction && oldId) {
      const next = Array.from(grid.children).find(card => card.dataset.id === oldId) || grid.children[Math.min(oldIndex, results.length - 1)];
      (next?.querySelector('.' + oldAction) || document.querySelector('[aria-current="page"][data-view]')).focus({preventScroll:true});
    }
  }
  grid.onclick = event => {
    const node = event.target.closest('.station');
    if (!node || !event.target.closest('button')) return;
    const station = results[Number(node.dataset.index)];
    if (event.target.closest('.star')) toggleStar(station);
    else listen(station);
  };
  const status = get('searchStatus');
  function renderLibrary() {
    const history = view === 'history';
    results = library[view];
    get('heading').textContent = history ? 'Listening history' : 'Favourite stations';
    get('clearHistory').hidden = !history || !results.length;
    status.textContent = '';
    get('empty').hidden = !!results.length;
    symbol(get('empty'), history ? 'clock' : 'star');
    get('emptyMessage').textContent = history ? 'Stations appear here once they start playing.' : 'Tap the star beside a station to save it here.';
    render();
  }
  get('clearHistory').onclick = () => {
    if (confirm('Clear your listening history on this device? Your favourites will stay saved.')) {
      library.clear(); renderLibrary();
    }
  };
  window.addEventListener('storage', event => {
    if (event.key && !event.key.startsWith('gregle-radio-')) return;
    library.reload(event.key);
    if (view === 'discover') updateButtons();
    else renderLibrary();
  });

  let offset = 0, controller, debounce, retryAppend = false;
  function cancelSearch() {
    controller?.abort(); clearTimeout(debounce);
    grid.setAttribute('aria-busy', 'false');
    get('loadMore').disabled = false;
    get('retrySearch').hidden = true;
  }
  async function search(append = false) {
    cancelSearch();
    controller = new AbortController();
    const { signal } = controller;
    grid.setAttribute('aria-busy', 'true');
    status.textContent = 'Searching stations…';
    get('loadMore').disabled = true;
    try {
      const rows = await directory.search(query.value.trim(), country.value, offset, signal);
      if (signal.aborted) return;
      results = mergeStations([...results, ...rows.map(normalizeStation)]);
      offset += rows.length;
      render();
      get('loadMore').hidden = rows.length < 30;
      status.textContent = results.length ? '' : 'No playable stations found. Try another name or country.';
    } catch {
      if (signal.aborted) return;
      retryAppend = append;
      get('retrySearch').hidden = false;
      get('loadMore').hidden = true;
      status.textContent = 'The worldwide directory is unavailable. Saved and featured stations still work.';
    } finally {
      if (!signal.aborted) { grid.setAttribute('aria-busy', 'false'); get('loadMore').disabled = false; }
    }
  }
  function showView(next, delay = 0) {
    cancelSearch();
    view = next;
    for (const button of views) {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const discover = view === 'discover';
    const filtered = !!(query.value.trim() || country.value);
    get('clearSearch').hidden = !query.value;
    get('empty').hidden = true;
    get('filters').hidden = !discover;
    get('spotlight').hidden = !discover || filtered;
    get('loadMore').hidden = get('clearHistory').hidden = true;
    if (!discover) return renderLibrary();
    get('region').textContent = country.value ? countryName(country.value) : 'All countries';
    for (const button of shortcuts) button.setAttribute('aria-pressed', String(button.dataset.country === country.value));
    get('heading').textContent = filtered ? 'Search results' : 'Explore stations';
    offset = 0;
    results = filtered ? localMatches(query.value, country.value) : initial;
    status.textContent = filtered ? 'Searching stations…' : '';
    render();
    if (filtered) debounce = setTimeout(() => search(), delay);
  }
  for (const button of views) button.onclick = () => {
    query.value = country.value = '';
    showView(button.dataset.view);
  };
  get('browseStations').onclick = () => {
    showView('discover');
    get('stationQuery').focus();
  };
  for (const button of shortcuts) button.onclick = () => {
    country.value = country.value === button.dataset.country ? '' : button.dataset.country;
    showView('discover');
  };
  country.onchange = () => showView('discover');
  get('stationSearch').onsubmit = event => { event.preventDefault(); showView('discover'); query.blur(); };
  query.oninput = () => showView('discover', 350);
  get('clearSearch').onclick = () => { query.value = ''; showView('discover'); query.focus(); };
  get('loadMore').onclick = () => search(true);
  get('retrySearch').onclick = () => search(retryAppend);
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.target.matches('input, select')) return;
    event.preventDefault(); query.focus();
  });
  showSlide(0);
  showView('discover');
  directory.discover();
})();
