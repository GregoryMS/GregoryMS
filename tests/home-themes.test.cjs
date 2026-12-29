const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/home-themes.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');

function home(day, saved, automatic, blocked = false, skipped) {
  let now = day instanceof Date ? day : new Date(2026, 11, day, 23, 59, 59), timer;
  const events = {}, dataset = {};
  const radios = [...html.matchAll(/name="homeTheme" value="([^"]+)"/g)]
    .map(([,value]) => {
      const small = {};
      return {name: 'homeTheme', value, nextElementSibling: {
        firstChild: {textContent: value}, querySelector: () => small
      }};
    });
  const listen = (event, handler) => { events[event] = handler; };
  const categories = [...html.matchAll(/data-category="([^"]+)"/g)]
    .map(([, category]) => ({dataset: {category}}));
  const filters = [...html.matchAll(/data-filter="([^"]+)"/g)]
    .map(([,filter]) => ({dataset: {filter}, addEventListener(name, handler) {this[name] = handler;},
      setAttribute(name, value) {this[name] = value;}}));
  const elements = {
    themeGallery: {scrollTop: 0},
    currentHomeTheme: {textContent: ''},
    gregleAppMenu: {open:true},
    homeThemeAuto: {checked:false},
    homeThemeAutoNote: {textContent:'Show Christmas lights on 24–26 December.'},
    homeSettingsButton: {addEventListener: listen},
    homeSettings: {addEventListener: listen, querySelectorAll: selector =>
      selector === '[data-filter]' ? filters : selector === '[data-category]' ? categories : radios, showModal() {this.open = true;}}
  };
  const storage = new Map([['gregle-theme', 'dark']]);
  if (skipped) storage.set('gregle-home-theme-skip', skipped);
  if (saved) storage.set('gregle-home-theme', saved);
  if (automatic !== undefined) storage.set('gregle-home-theme-auto', String(automatic));
  vm.runInNewContext(source, {
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } },
    document: {
      documentElement: {
        dataset,
        setAttribute(key, value) { assert.equal(key, 'data-scene'); dataset.scene = value; },
        removeAttribute(key) { assert.equal(key, 'data-scene'); delete dataset.scene; }
      },
      getElementById: id => elements[id],
      addEventListener: listen
    },
    window: {addEventListener: listen},
    localStorage: {
      getItem(key) { if (blocked) throw Error(); return storage.get(key); },
      setItem(key, value) { if (blocked) throw Error(); storage.set(key, value); },
      removeItem(key) { if (blocked) throw Error(); storage.delete(key); }
    },
    setTimeout(fn, delay) { timer = {fn,delay}; return 1; },
    clearTimeout() { timer = undefined; }
  });
  const initial = dataset.scene;
  events.DOMContentLoaded();
  return {
    initial, dataset, events, storage, radios, filters, categories,
    get note() { return elements.homeThemeAutoNote.textContent; },
    checked: () => radios.filter(r => r.checked).map(r => r.value),
    choose(value) { events.change({target: radios.find(r => r.value === value)}); },
    get automatic() { return elements.homeThemeAuto.checked; },
    toggle(checked) {
      elements.homeThemeAuto.checked = checked;
      events.change({target: elements.homeThemeAuto});
    },
    get timer() { return timer; },
    date(...parts) { now = new Date(...parts); }
  };
}

test('automatic applies Christmas lights on 24–26 December only, including before first paint', () => {
  const h = home(23);
  assert.equal(h.initial, undefined);
  assert.equal(h.timer.delay, 1000);
  for (const day of [24,25,26,27]) {
    h.date(2026, 11, day);
    h.timer.fn();
    const expected = day === 27 ? undefined : 'lights';
    assert.equal(h.dataset.scene, expected);
    assert.equal(home(day).initial, expected);
    assert.equal(h.automatic, true);
    assert.deepEqual(h.checked(), ['original']);
  }
  h.date(2027, 10, 25);
  h.events.visibilitychange();
  assert.equal(h.dataset.scene, undefined);
  h.date(2027, 11, 26, 22);
  h.events.pageshow();
  assert.equal(h.dataset.scene, 'lights');
  assert.equal(h.storage.has('gregle-home-theme'), false);
});

test('existing choices stay opted out until the switch is enabled', () => {
  const h = home(25, 'london');
  assert.equal(h.initial, 'london');
  assert.equal(h.automatic, false);
  for (const value of ['original', 'lights', 'village', 'northern', 'space', 'pacific', 'alpine', 'blossom', 'city', 'synth', 'london', 'melbourne', 'victoria', 'vancouver', 'tofino']) {
    h.choose(value);
    assert.deepEqual(h.checked(), [value]);
    assert.equal(h.timer, undefined);
    assert.equal(h.storage.get('gregle-home-theme'), value);
    assert.equal(home(24, value).initial, value === 'original' ? undefined : value);
  }
  h.toggle(true);
  assert.equal(h.dataset.scene, 'lights');
  assert.equal(h.storage.get('gregle-home-theme'), 'tofino');
  assert.equal(h.storage.get('gregle-home-theme-auto'), 'true');
  assert.deepEqual(h.checked(), ['tofino']);
  h.toggle(false);
  assert.equal(h.dataset.scene, 'tofino');
  assert.equal(h.storage.get('gregle-home-theme-auto'), 'false');
  assert.equal(h.timer, undefined);
  assert.equal(h.storage.get('gregle-theme'), 'dark');
});

test('automatic keeps the preferred theme through midnight, reload and holiday edits', () => {
  const h = home(23, 'vancouver');
  h.toggle(true);
  assert.equal(h.dataset.scene, 'vancouver');
  assert.equal(h.timer.delay, 1000);
  h.date(2026, 11, 24);
  h.timer.fn();
  assert.equal(h.dataset.scene, 'lights');
  assert.equal(home(25, 'vancouver', true).initial, 'lights');
  h.choose('london');
  assert.deepEqual(h.checked(), ['london']);
  assert.equal(h.automatic, true);
  assert.equal(h.dataset.scene, 'lights');
  h.date(2026, 11, 27);
  h.timer.fn();
  assert.equal(h.dataset.scene, 'london');
  assert.equal(home(27, 'london', true).initial, 'london');
});

test('first choice preserves automatic and the switch syncs independently across tabs', () => {
  const h = home(24);
  h.choose('victoria');
  assert.equal(h.storage.get('gregle-home-theme-auto'), 'true');
  assert.equal(h.dataset.scene, 'lights');
  h.storage.set('gregle-home-theme', 'northern');
  h.events.storage({key:'gregle-home-theme'});
  assert.deepEqual(h.checked(), ['northern']);
  assert.equal(h.dataset.scene, 'lights');
  h.storage.set('gregle-home-theme-auto', 'false');
  h.events.storage({key:'gregle-home-theme-auto'});
  assert.equal(h.dataset.scene, 'northern');
  assert.equal(h.automatic, false);
  h.storage.clear();
  h.events.storage({key:null});
  assert.deepEqual(h.checked(), ['original']);
  assert.equal(h.automatic, true);
  assert.equal(h.dataset.scene, 'lights');
});

test('invalid or unavailable storage still permits automatic and manual themes', () => {
  assert.equal(home(26, 'invalid').initial, 'lights');
  assert.equal(home(26, 'automatic').initial, 'lights');
  assert.equal(home(26, null, false).initial, undefined);
  const h = home(26, null, undefined, true);
  h.choose('village');
  h.toggle(false);
  assert.equal(h.dataset.scene, 'village');
  h.toggle(true);
  assert.equal(h.dataset.scene, 'lights');
  assert.deepEqual(h.checked(), ['village']);
});

test('holiday overrides span local midnight, including New Year, and restore the selection', () => {
  const h = home(30, 'tofino', true);
  const expected = new Map([
    ['1-1', 'new-year'], ['2-14', 'valentine'], ['3-17', 'patrick'],
    ['5-17', 'norway'], ['5-24', 'victoria-day'], ['6-12', 'king'],
    ['7-1', 'canada'], ['10-31', 'halloween'], ['11-11', 'remembrance'],
    ['11-14', 'sunday'], ['12-31', 'new-year']
  ]);
  for (let d = new Date(2026, 11, 31); d.getFullYear() < 2028; d.setDate(d.getDate() + 1)) {
    const m = d.getMonth() + 1, day = d.getDate();
    h.date(d.getFullYear(), m - 1, day);
    h.timer.fn();
    const name = expected.get(m + '-' + day);
    const fallback = m === 12 && day >= 24 && day <= 26 ? 'lights' : 'tofino';
    assert.equal(h.dataset.scene, name ? 'holiday-' + name : fallback, d.toDateString());
    assert.deepEqual(h.checked(), ['tofino']);
    if (name) {
      assert.equal(home(d, 'tofino', true).initial, h.dataset.scene);
      assert.equal(home(d, 'tofino', false).initial, 'tofino');
      assert.equal(home(20, h.dataset.scene, false).initial, h.dataset.scene);
      assert.ok(html.includes('data-scene="' + h.dataset.scene + '"'));
    }
  }
  assert.equal(h.storage.get('gregle-home-theme'), 'tofino');
});

test('moving dates use the local year, including early and late Mondays and overlapping commemorations', () => {
  const h = home(28);
  for (const [year, month, day, name] of [
    [2026, 5, 18, 'victoria-day'], [2026, 11, 8, 'sunday'], [2027, 5, 24, 'victoria-day'],
    [2024, 6, 15, 'king'], [2028, 6, 10, 'king'], [2029, 11, 11, 'remembrance']
  ]) {
    h.date(year, month - 1, day);
    h.events.pageshow();
    assert.equal(h.dataset.scene, 'holiday-' + name);
  }
  assert.match(h.note, /Remembrance Day and Remembrance Sunday/);
  h.toggle(false);
  assert.equal(h.dataset.scene, undefined);
  for (const radio of h.radios.filter(r => r.value.startsWith('holiday-'))) {
    h.choose(radio.value);
    assert.equal(h.dataset.scene, radio.value);
    assert.deepEqual(h.checked(), [radio.value]);
  }
});

test('preview dates move forward only after the local observance', () => {
  const h = home(28);
  const label = name => h.radios.find(r => r.value === 'holiday-' + name)
    .nextElementSibling.querySelector('small').textContent;
  assert.equal(label('victoria-day'), '24 May');
  assert.equal(label('sunday'), 'UK · 14 November');
  assert.equal(label('king'), 'UK parade · 12 June');
  h.date(2027, 5, 12, 23, 59);
  h.events.pageshow();
  assert.equal(label('king'), 'UK parade · 12 June');
  h.date(2027, 5, 13);
  h.timer.fn();
  assert.equal(label('king'), 'UK parade · 10 June');
});

test('Melbourne follows the city preference through a holiday and the year boundary', () => {
  const h = home(30, 'melbourne', true);
  assert.equal(h.initial, 'melbourne');
  for (const day of [31, 32, 33]) {
    h.date(2026, 11, day);
    h.timer.fn();
    assert.equal(h.dataset.scene, day === 33 ? 'melbourne' : 'holiday-new-year');
    assert.deepEqual(h.checked(), ['melbourne']);
  }
});

test('the gallery filters all 25 choices without changing the saved theme or schedule', () => {
  const h = home(28, 'melbourne', true);
  assert.equal(h.radios.length, 25);
  assert.equal(new Set(h.radios.map(r => r.value)).size, 25);
  assert.deepEqual(h.filters.map(b => b.dataset.filter), ['all', 'classic', 'cities', 'nature', 'holidays']);
  for (const button of h.filters) {
    button.click();
    assert.deepEqual(h.filters.filter(b => b['aria-pressed'] === 'true'), [button]);
    for (const group of h.categories) {
      assert.equal(group.hidden, !['all', group.dataset.category].includes(button.dataset.filter));
    }
    assert.equal(h.dataset.scene, 'melbourne');
    assert.equal(h.automatic, true);
  }
});

test('all holiday cards are selectable year-round, even during a different automatic holiday', () => {
  const h = home(31);
  const choices = h.radios.map(r => r.value).filter(v => v === 'lights' || v.startsWith('holiday-'));
  assert.equal(choices.length, 11);
  for (const value of choices) {
    h.choose(value);
    assert.equal(h.dataset.scene, value);
    assert.equal(h.automatic, true);
    assert.equal(home(18, value, true).initial, value);
  }
  const saved = h.storage.get('gregle-home-theme-skip');
  const jan = home(new Date(2027, 0, 1), 'lights', true, false, saved);
  assert.equal(jan.initial, 'lights');
  jan.date(2027, 1, 14);
  jan.timer.fn();
  assert.equal(jan.dataset.scene, 'holiday-valentine');
  jan.date(2027, 1, 15);
  jan.timer.fn();
  assert.equal(jan.dataset.scene, 'lights');
  jan.date(2027, 11, 31);
  jan.timer.fn();
  assert.equal(jan.dataset.scene, 'holiday-new-year');
  jan.events.click({target: jan.radios.find(r => r.value === 'lights')});
  assert.equal(jan.dataset.scene, 'lights');
  jan.toggle(false);
  jan.toggle(true);
  assert.equal(jan.dataset.scene, 'holiday-new-year');
});
