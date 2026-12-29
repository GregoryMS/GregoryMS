// The homepage scene is independent of the light/dark preference shared by Gregle apps.
(() => {
  'use strict';
  const key = 'gregle-home-theme';
  const autoKey = 'gregle-home-theme-auto';
  const root = document.documentElement;
  const scenes = ['original', 'village', 'lights', 'northern', 'space', 'pacific', 'alpine',
    'blossom', 'city', 'synth', 'london', 'melbourne', 'victoria', 'vancouver', 'tofino',
    'holiday-new-year', 'holiday-valentine', 'holiday-patrick', 'holiday-norway',
    'holiday-victoria-day', 'holiday-king', 'holiday-canada', 'holiday-halloween',
    'holiday-remembrance', 'holiday-sunday'];
  let selected = 'original', automatic = true;
  function readPreferences() {
    try {
      const saved = localStorage.getItem(key);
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
  function render(now, dates = datesFor(now.getFullYear())) {
    const active = automatic && holiday(now, dates);
    const scene = active || selected;
    if (scene === 'original') root.removeAttribute('data-scene');
    else if (root.dataset?.scene !== scene) root.setAttribute('data-scene', scene);
    return active;
  }

  // Apply the temporary scene before first paint without overwriting the chosen theme.
  readPreferences();
  render(new Date());
  document.addEventListener('DOMContentLoaded', () => {
    const menu = document.getElementById('gregleAppMenu');
    const button = document.getElementById('homeSettingsButton');
    const dialog = document.getElementById('homeSettings');
    const toggle = document.getElementById('homeThemeAuto');
    const note = document.getElementById('homeThemeAutoNote');
    const schedule = note.textContent;
    const radios = dialog.querySelectorAll('input[name="homeTheme"]');
    let timer;
    function apply() {
      const now = new Date();
      const dates = datesFor(now.getFullYear());
      const active = render(now, dates);
      toggle.checked = automatic;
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
        radio.checked = radio.value === selected;
        const caption = radio.nextElementSibling;
        if (labels[radio.value]) caption.querySelector('small').textContent = labels[radio.value];
        if (active === radio.value && active !== selected) {
          const title = active === 'holiday-remembrance' && dates.sunday === 11
            ? 'Remembrance Day and Remembrance Sunday' : caption.firstChild.textContent;
          note.textContent = 'Today’s theme is ' + title + '. Turn off Automatic to use your selection now.';
        }
      }
      clearTimeout(timer);
      if (automatic) {
        // Advance by a calendar day so local midnight survives clock changes.
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        timer = setTimeout(apply, midnight - now);
      }
    }

    apply();
    window.addEventListener('pageshow', apply);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
    window.addEventListener('storage', event => {
      if (event.key !== key && event.key !== autoKey && event.key !== null) return;
      readPreferences();
      apply();
    });
    button.addEventListener('click', () => {
      menu.open = false;
      dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      (menu.hidden ? button : menu.querySelector('summary')).focus();
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('change', event => {
      const input = event.target;
      if (input === toggle) automatic = toggle.checked;
      else if (input.name === 'homeTheme' && scenes.includes(input.value)) selected = input.value;
      else return;
      try {
        // Persist the switch before the first radio choice so the old default survives reload.
        localStorage.setItem(autoKey, String(automatic));
        if (input !== toggle) localStorage.setItem(key, selected);
      } catch { /* Keep the choice for this page when storage is disabled. */ }
      apply();
    });
  });
})();
