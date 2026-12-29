// The homepage scene is independent of the light/dark preference shared by Gregle apps.
(() => {
  'use strict';
  const key = 'gregle-home-theme';
  const shuffleKey = 'gregle-home-theme-shuffle';
  const rotationKey = 'gregle-home-theme-rotation';
  const autoKey = 'gregle-home-theme-auto';
  const skipKey = 'gregle-home-theme-skip';
  const root = document.documentElement;
  // Both palettes are available before first paint. Save the requested colours,
  // deriving readable text independently so editing one swatch never destroys another.
  const paletteKey = 'gregle-home-colours';
  const defaults = {
    'day-bg': '#e2eafa', 'day-logo': '#27366a', 'day-accent': '#4159a1',
    'night-bg': '#10152d', 'night-logo': '#c4d5ff', 'night-accent': '#93afff'
  };
  const valid = hex => typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex);
  let palette = {...defaults};
  function luminance(hex) {
    const rgb = hex.slice(1).match(/../g).map(pair => {
      const v = parseInt(pair, 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  }
  function readable(hex) {
    return luminance(hex) > 0.179 ? '#000000' : '#ffffff';
  }
  function paintPalette() {
    const adjusted = [];
    for (const mode of ['day', 'night']) {
      const bg = palette[mode + '-bg'], accent = palette[mode + '-accent'];
      const logo = palette[mode + '-logo'];
      const ratio = (luminance(bg) + 0.05) / (luminance(logo) + 0.05);
      const low = Math.max(ratio, 1 / ratio) < 3;
      if (low) adjusted.push(mode === 'day' ? 'light' : 'dark');
      const set = (part, value) => root.style.setProperty('--custom-' + mode + '-' + part, value);
      set('bg', bg);
      set('logo', low ? readable(bg) : logo);
      set('accent', accent);
      set('button', readable(accent));
    }
    return adjusted;
  }
  function readPalette() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(paletteKey)); } catch { /* Defaults work without storage. */ }
    for (const name of Object.keys(defaults)) palette[name] = valid(saved?.[name]) ? saved[name] : defaults[name];
    paintPalette();
  }
  readPalette();

  const scenes = ['original', 'village', 'lights', 'northern', 'space', 'pacific', 'lighthouse', 'alpine',
    'blossom', 'city', 'synth', 'london', 'melbourne', 'victoria', 'vancouver', 'tofino',
    'city-oslo', 'city-berlin', 'city-stockholm', 'city-edinburgh', 'city-paris', 'city-montreal', 'city-geneva',
    'colour-ocean', 'colour-sage', 'colour-lilac', 'colour-rose', 'colour-sand', 'colour-slate', 'colour-teal', 'colour-custom',
    'holiday-new-year', 'holiday-valentine', 'holiday-patrick', 'holiday-norway',
    'holiday-victoria-day', 'holiday-king', 'holiday-canada', 'holiday-halloween',
    'holiday-remembrance', 'holiday-sunday'];
  const isHolidayChoice = scene => scene === 'lights' || scene.startsWith('holiday-');
  const everyday = scenes.filter(scene => !isHolidayChoice(scene));
  let selected = 'original', automatic = true, shuffle = false, skipped = null;
  let rotation;

  // Advance only on days that actually use Shuffle. A scheduled holiday
  // pauses the rotation, and a reload or another tab gets the same pick.
  function dailyScene(now) {
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
    if (rotation?.day === day) return rotation.order[rotation.index];
    try {
      const saved = JSON.parse(localStorage.getItem(rotationKey));
      if ((!rotation || saved?.day === day) && Array.isArray(saved?.order) && saved.order.length === everyday.length &&
          everyday.every(scene => saved.order.includes(scene)) &&
          Number.isInteger(saved.index) && saved.index >= 0 && saved.index < everyday.length) {
        rotation = saved;
      }
    } catch { /* Keep the in-memory rotation when storage is unavailable. */ }
    if (rotation?.day === day) return rotation.order[rotation.index];
    if (!rotation || rotation.index === everyday.length - 1) {
      const previous = rotation ? rotation.order[rotation.index] : selected;
      const order = everyday.slice();
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      // Avoid an immediate repeat when enabling Shuffle or starting a new round.
      if (order[0] === previous) [order[0], order[1]] = [order[1], order[0]];
      rotation = {day, order, index: 0};
    } else {
      rotation.day = day;
      rotation.index++;
    }
    try { localStorage.setItem(rotationKey, JSON.stringify(rotation)); } catch { /* Session only. */ }
    return rotation.order[rotation.index];
  }
  function readPreferences() {
    try {
      const saved = localStorage.getItem(key);
      shuffle = localStorage.getItem(shuffleKey) === 'true';
      skipped = localStorage.getItem(skipKey);
      const flag = localStorage.getItem(autoKey);
      const hasTheme = scenes.includes(saved);
      selected = hasTheme ? saved : 'original';
      // Before the switch existed, an explicit theme opted out of holiday changes.
      automatic = flag === 'true' || (flag !== 'false' && !hasTheme);
    } catch { /* Keep the current settings when storage is unavailable. */ }
  }
  // Local calendar dates, including the Monday immediately before 25 May.
  function datesFor(year) {
    const second = (month, weekday) => 8 + (weekday + 7 - new Date(year, month - 1, 1).getDay()) % 7;
    // The Army announces the parade each year. Allow exceptions to the June estimate.
    // https://www.army.mod.uk/events/trooping-the-colour/
    const parades = {2023: 17, 2024: 15, 2025: 14, 2026: 13, 2027: 12};
    return {
      victoria: 24 - (new Date(year, 4, 24).getDay() + 6) % 7,
      parade: parades[year] ?? second(6, 6),
      sunday: second(11, 0)
    };
  }
  function holiday(now, dates) {
    const month = now.getMonth() + 1, day = now.getDate();
    if (month === 5 && day === dates.victoria) return 'holiday-victoria-day';
    if (month === 6 && day === dates.parade) return 'holiday-king';
    // On a shared 11 November use the poppy field for both commemorations.
    if (month === 11 && day === 11) return 'holiday-remembrance';
    if (month === 11 && day === dates.sunday) return 'holiday-sunday';
    return {
      101: 'holiday-new-year', 214: 'holiday-valentine', 317: 'holiday-patrick',
      517: 'holiday-norway', 701: 'holiday-canada', 1031: 'holiday-halloween',
      1224: 'lights', 1225: 'lights', 1226: 'lights', 1231: 'holiday-new-year'
    }[month * 100 + day];
  }
  // A manual holiday choice overrides only the current observance. Both
  // halves of New Year share the January year, even across a reload.
  function occurrence(now, scene) {
    const year = now.getFullYear() + Number(now.getMonth() === 11 && now.getDate() === 31);
    return year + '/' + scene;
  }
  function render(now, dates = datesFor(now.getFullYear())) {
    const scheduled = automatic && holiday(now, dates);
    const active = skipped === occurrence(now, scheduled) ? null : scheduled;
    const scene = active || (shuffle ? dailyScene(now) : selected);
    if (scene === 'original') root.removeAttribute('data-scene');
    else if (root.dataset?.scene !== scene) root.setAttribute('data-scene', scene);
    return {active, scene};
  }

  // Apply the temporary scene before first paint without overwriting the chosen theme.
  readPreferences();
  render(new Date());
  document.addEventListener('DOMContentLoaded', () => {
    const menu = document.getElementById('gregleAppMenu');
    const button = document.getElementById('homeSettingsButton');
    const dialog = document.getElementById('homeSettings');
    const toggle = document.getElementById('homeThemeAuto');
    const shuffleToggle = document.getElementById('homeThemeShuffle');
    const shuffleNote = document.getElementById('homeThemeShuffleNote');
    const shuffleDescription = shuffleNote.textContent;
    const note = document.getElementById('homeThemeAutoNote');
    const schedule = note.textContent;
    const current = document.getElementById('currentHomeTheme');
    const gallery = document.getElementById('themeGallery');
    const filters = dialog.querySelectorAll('[data-filter]');
    const categories = dialog.querySelectorAll('[data-category]');
    function filterBy(category) {
      for (const item of filters) item.setAttribute('aria-pressed', String(item.dataset.filter === category));
      for (const group of categories) group.hidden = category !== 'all' && group.dataset.category !== category;
      gallery.scrollTop = 0;
    }
    for (const item of filters) item.addEventListener('click', () => filterBy(item.dataset.filter));
    const radios = dialog.querySelectorAll('input[name="homeTheme"]');
    const editor = document.getElementById('paletteEditor');
    const paletteNote = document.getElementById('paletteNote');
    const fields = editor.querySelectorAll('input');
    function updateEditor(editing, save = false) {
      let message = 'Changes are saved on this device.';
      if (save) {
        try { localStorage.setItem(paletteKey, JSON.stringify(palette)); }
        catch { message = 'Storage is unavailable. Changes apply to this page only.'; }
      }
      const adjusted = paintPalette();
      for (const field of fields) {
        const name = field.dataset.colour || field.dataset.hex;
        if (field !== editing) field.value = palette[name];
      }
      paletteNote.textContent = message + (adjusted.length
        ? ' The ' + adjusted.join(' and ') + ' mode wordmark uses a contrasting colour for readability.' : '');
      document.dispatchEvent(new Event('homepalettechange'));
    }
    editor.addEventListener('input', event => {
      const field = event.target;
      const name = field.dataset.colour || field.dataset.hex;
      const hex = '#' + field.value.trim().replace(/^#/, '');
      if (Object.hasOwn(defaults, name) && valid(hex)) {
        palette[name] = hex.toLowerCase();
        updateEditor(field, true);
      }
    });
    editor.addEventListener('focusout', event => {
      const field = event.target;
      if (field.dataset.hex) field.value = palette[field.dataset.hex];
    });
    document.getElementById('resetPalette').addEventListener('click', () => {
      palette = {...defaults};
      updateEditor(null, true);
    });
    updateEditor();
    let timer;
    function apply() {
      const now = new Date();
      const dates = datesFor(now.getFullYear());
      const {active, scene} = render(now, dates);
      const choice = shuffle ? scene : selected;
      shuffleToggle.checked = shuffle;
      shuffleNote.textContent = shuffle
        ? active ? 'Paused for the holiday. Resumes afterwards.' : 'Changes at midnight. Pick a theme to stop.'
        : shuffleDescription;
      toggle.checked = automatic;
      editor.hidden = choice !== 'colour-custom';
      // Show the next occurrence in Settings, even when it falls next year.
      const next = datesFor(now.getFullYear() + 1);
      function upcoming(key, month) {
        const passed = now.getMonth() * 100 + now.getDate() > (month - 1) * 100 + dates[key];
        return (passed ? next : dates)[key];
      }
      const labels = {
        'holiday-victoria-day': upcoming('victoria', 5) + ' May',
        'holiday-king': 'UK parade · ' + upcoming('parade', 6) + ' June',
        'holiday-sunday': 'UK · ' + upcoming('sunday', 11) + ' November'
      };
      note.textContent = schedule;
      for (const radio of radios) {
        radio.checked = radio.value === choice;
        const caption = radio.nextElementSibling;
        if (radio.value === scene) current.textContent = caption.firstChild.textContent;
        if (labels[radio.value]) caption.querySelector('small').textContent = labels[radio.value];
        if (active === radio.value && (shuffle || active !== selected)) {
          const title = active === 'holiday-remembrance' && dates.sunday === 11
            ? 'Remembrance Day and Remembrance Sunday' : caption.firstChild.textContent;
          note.textContent = 'Today’s theme is ' + title + '.' +
            (shuffle ? '' : ' Turn off Automatic to use your selection now.');
        }
      }
      clearTimeout(timer);
      if (automatic || shuffle) {
        // Advance by a calendar day so local midnight survives clock changes.
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        timer = setTimeout(apply, midnight - now);
      }
    }

    apply();
    window.addEventListener('pageshow', apply);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
    window.addEventListener('storage', event => {
      if (event.key === paletteKey || event.key === null) {
        readPalette();
        updateEditor();
      }
      if (event.key === rotationKey || event.key === null) rotation = undefined;
      if (![key, autoKey, skipKey, shuffleKey, rotationKey, null].includes(event.key)) return;
      readPreferences();
      apply();
    });
    button.addEventListener('click', () => {
      menu.open = false;
      filterBy('all');
      dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      (menu.hidden ? button : menu.querySelector('summary')).focus();
    });
    dialog.addEventListener('click', event => {
      // An already checked radio fires no change event. Clicking today's
      // pick keeps it as the manual choice, just like choosing any other card.
      const input = event.target;
      if (input.name === 'homeTheme') {
        const shown = root.dataset.scene || 'original';
        if ((shuffle && input.value === shown) ||
            (!shuffle && input.value === selected && shown !== selected && isHolidayChoice(selected))) choose(input);
      }
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('change', event => choose(event.target));
    function choose(input) {
      const manual = input.name === 'homeTheme' && scenes.includes(input.value);
      if (input === toggle) automatic = toggle.checked;
      else if (input === shuffleToggle) shuffle = shuffleToggle.checked;
      else if (manual) {
        shuffle = false;
        selected = input.value;
      } else return;
      const now = new Date();
      const scheduled = automatic && holiday(now, datesFor(now.getFullYear()));
      skipped = manual && scheduled && isHolidayChoice(selected) && selected !== scheduled
        ? occurrence(now, scheduled) : null;
      try {
        // Persist the switch before the first radio choice so the old default survives reload.
        if (skipped) localStorage.setItem(skipKey, skipped);
        else localStorage.removeItem(skipKey);
        localStorage.setItem(autoKey, String(automatic));
        localStorage.setItem(shuffleKey, String(shuffle));
        if (manual) localStorage.setItem(key, selected);
      } catch { /* Keep the choice for this page when storage is disabled. */ }
      apply();
      if (input.value === 'colour-custom') editor.scrollIntoView({block: 'nearest'});
    }
  });
})();
