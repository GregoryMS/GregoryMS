(() => {
  'use strict';
  const form = document.getElementById('toolsSearchForm');
  const input = document.getElementById('toolSearch');
  const clear = document.getElementById('clearToolSearch');
  const count = document.getElementById('toolCount');
  const empty = document.getElementById('toolsEmpty');
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-GB').replace(/\s+/g, ' ').trim();
  const buttons = Array.from(form.querySelectorAll('[data-group]'));
  const groups = Array.from(document.querySelectorAll('#toolGrid section'), section => ({
    section,
    cards: Array.from(section.querySelectorAll('.tool-card'), card => ({
      card,
      text: normalize([section.querySelector('h2').textContent, card.textContent, card.dataset.search, card.hostname].join(' '))
    }))
  }));
  let active = 'all';
  function filter() {
    const terms = normalize(input.value).split(' ').filter(Boolean);
    let visible = 0;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.group === active));
    for (const {section, cards} of groups) {
      const included = active === 'all' || active === section.id;
      let matches = 0;
      for (const {card, text} of cards) {
        card.hidden = !included || !terms.every(term => text.includes(term));
        if (!card.hidden) matches++;
      }
      section.hidden = matches === 0;
      visible += matches;
    }
    clear.hidden = !input.value;
    empty.hidden = visible > 0;
    count.textContent = visible + (visible === 1 ? ' result' : ' results');
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      active = button.dataset.group;
      filter();
    });
  }
  function reset() { input.value = ''; filter(); input.focus(); }
  form.addEventListener('submit', event => { event.preventDefault(); filter(); });
  input.addEventListener('input', filter);
  input.addEventListener('keydown', event => { if (event.key === 'Escape' && input.value) { event.preventDefault(); reset(); } });
  clear.addEventListener('click', reset);
  document.getElementById('resetToolSearch').addEventListener('click', () => { active = 'all'; reset(); });
  filter();
  form.hidden = false;
})();

