// The homepage scene is independent of the light/dark preference shared by Gregle apps.
(() => {
  'use strict';
  const key = 'gregle-home-theme';
  const root = document.documentElement;
  function choice(value) {
    return ['original', 'village', 'lights', 'northern', 'space', 'pacific', 'alpine', 'blossom', 'city', 'synth', 'london', 'victoria', 'vancouver', 'tofino'].includes(value) ? value : 'automatic';
  }
  let selected = 'automatic';
  try { selected = choice(localStorage.getItem(key)); } catch {}
  function render(now) {
    const christmas = now.getMonth() === 11 && [24, 25, 26].includes(now.getDate());
    const scene = selected === 'automatic' ? (christmas ? 'lights' : 'original') : selected;
    if (scene === 'original') root.removeAttribute('data-scene');
    else if (root.dataset?.scene !== scene) root.setAttribute('data-scene', scene);
  }

  // Restore the scene before the first paint, without saving an automatic choice.
  render(new Date());
  document.addEventListener('DOMContentLoaded', () => {
    const menu = document.getElementById('gregleAppMenu');
    const button = document.getElementById('homeSettingsButton');
    const dialog = document.getElementById('homeSettings');
    const radios = dialog.querySelectorAll('input[name="homeTheme"]');
    let timer;
    function apply() {
      const now = new Date();
      render(now);
      for (const radio of radios) radio.checked = radio.value === selected;
      clearTimeout(timer);
      if (selected === 'automatic') {
        // Advance by a calendar day so local midnight survives clock changes.
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        timer = setTimeout(apply, midnight - now);
      }
    }

    apply();
    window.addEventListener('pageshow', apply);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
    window.addEventListener('storage', event => {
      if (event.key !== key && event.key !== null) return;
      selected = choice(event.newValue);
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
      if (event.target.name !== 'homeTheme') return;
      selected = choice(event.target.value);
      try {
        if (selected === 'automatic') localStorage.removeItem(key);
        else localStorage.setItem(key, selected);
      } catch { /* Keep the choice for this page when storage is disabled. */ }
      apply();
    });
  });
})();
