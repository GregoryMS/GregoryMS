// The homepage scene is independent of the light/dark preference shared by Gregle apps.
(() => {
  'use strict';
  const key = 'gregle-home-theme';
  const autoKey = 'gregle-home-theme-auto';
  const root = document.documentElement;
  const scenes = ['original', 'village', 'lights', 'northern', 'space', 'pacific', 'alpine',
    'blossom', 'city', 'synth', 'london', 'victoria', 'vancouver', 'tofino'];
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
  function render(now) {
    const christmas = automatic && now.getMonth() === 11 && [24, 25, 26].includes(now.getDate());
    const scene = christmas ? 'lights' : selected;
    if (scene === 'original') root.removeAttribute('data-scene');
    else if (root.dataset?.scene !== scene) root.setAttribute('data-scene', scene);
    return christmas;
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
      const christmas = render(now);
      toggle.checked = automatic;
      note.textContent = christmas && selected !== 'lights'
        ? 'Christmas lights are on until 27 December. Switch off to show your chosen theme now.'
        : schedule;
      for (const radio of radios) radio.checked = radio.value === selected;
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
