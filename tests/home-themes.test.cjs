const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/home-themes.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');

function home(day, saved, automatic, blocked = false, skipped, palette, shuffle = false, rotation) {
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
  const styles = {}, paletteEvents = {};
  const fields = [...html.matchAll(/<input [^>]*data-(colour|hex)="([^"]+)"/g)].map(([,type,name]) => ({dataset: {[type]:name}}));
  const elements = {
    paletteEditor: {querySelectorAll: () => fields, scrollIntoView() {},
      addEventListener(name, handler) {paletteEvents[name] = handler;}},
    paletteNote: {},
    resetPalette: {addEventListener(name, handler) {paletteEvents.reset = handler;}},
    themeGallery: {scrollTop: 0},
    currentHomeTheme: {textContent: ''},
    gregleAppMenu: {open:true},
    homeThemeAuto: {checked:false},
    homeThemeShuffle: {checked:false},
    homeThemeShuffleNote: {textContent:'Pick a different non-holiday theme each day.'},
    homeThemeAutoNote: {textContent:'Show Christmas lights on 24–26 December.'},
    homeSettingsButton: {addEventListener: listen},
    homeSettings: {addEventListener: listen, querySelectorAll: selector =>
      selector === '[data-filter]' ? filters : selector === '[data-category]' ? categories : radios, showModal() {this.open = true;}}
  };
  const storage = new Map([['gregle-theme', 'dark']]);
  if (shuffle) storage.set('gregle-home-theme-shuffle', 'true');
  if (rotation) storage.set('gregle-home-theme-rotation', rotation);
  if (palette) storage.set('gregle-home-colours', palette);
  if (skipped) storage.set('gregle-home-theme-skip', skipped);
  if (saved) storage.set('gregle-home-theme', saved);
  if (automatic !== undefined) storage.set('gregle-home-theme-auto', String(automatic));
  vm.runInNewContext(source, {
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } },
    Event,
    document: {
      dispatchEvent() {},
      documentElement: {
        style: {setProperty(key, value) {styles[key] = value;}},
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
    initial, dataset, events, storage, radios, filters, categories, styles, elements, paletteEvents, fields,
    get note() { return elements.homeThemeAutoNote.textContent; },
    checked: () => radios.filter(r => r.checked).map(r => r.value),
    choose(value) { events.change({target: radios.find(r => r.value === value)}); },
    get shuffling() { return elements.homeThemeShuffle.checked; },
    shuffle(checked) {
      elements.homeThemeShuffle.checked = checked;
      events.change({target: elements.homeThemeShuffle});
    },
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
  for (const value of ['original', 'lights', 'village', 'northern', 'space', 'pacific', 'lighthouse', 'alpine', 'blossom', 'city', 'synth', 'london', 'melbourne', 'victoria', 'vancouver', 'tofino']) {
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

test('the gallery filters all 41 choices without changing the saved theme or schedule', () => {
  const h = home(28, 'melbourne', true);
  assert.equal(h.radios.length, 41);
  assert.equal(new Set(h.radios.map(r => r.value)).size, 41);
  assert.deepEqual(h.filters.map(b => b.dataset.filter), ['all', 'classic', 'cities', 'colours', 'nature', 'holidays']);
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


test('new city and colour themes persist and return after an automatic holiday', () => {
  const h = home(28);
  const cities = ['oslo', 'berlin', 'stockholm', 'edinburgh', 'paris', 'montreal', 'geneva'];
  const colours = ['ocean', 'sage', 'lilac', 'rose', 'sand', 'slate', 'teal', 'custom'];
  for (const name of [...cities.map(s => 'city-' + s), ...colours.map(s => 'colour-' + s)]) {
    h.choose(name);
    assert.equal(h.dataset.scene, name);
    assert.equal(h.elements.paletteEditor.hidden, name !== 'colour-custom');
    assert.equal(home(28, name, true).initial, name);
    assert.ok(html.includes('data-scene="' + name + '"'));
    h.date(2026, 11, 31);
    h.timer.fn();
    assert.equal(h.dataset.scene, 'holiday-new-year');
    h.date(2027, 0, 2);
    h.timer.fn();
    assert.equal(h.dataset.scene, name);
  }
});

test('custom palette pairs swatches with hex values, preserves contrast, syncs and resets', () => {
  const h = home(28, 'colour-custom', false);
  const field = (type, name) => h.fields.find(f => f.dataset[type] === name);
  function edit(type, name, value) {
    const target = field(type, name);
    target.value = value;
    h.paletteEvents.input({target});
    h.paletteEvents.focusout({target});
  }
  assert.equal(h.fields.length, 12);
  edit('hex', 'day-bg', '32AbCd');
  assert.equal(field('colour','day-bg').value, '#32abcd');
  edit('colour', 'night-accent', '#112233');
  assert.equal(field('hex','night-accent').value, '#112233');
  assert.equal(h.styles['--custom-night-button'], '#ffffff');
  edit('hex', 'day-logo', '#32abcd');
  assert.equal(h.styles['--custom-day-logo'], '#000000');
  assert.match(h.elements.paletteNote.textContent, /contrasting/);
  edit('hex', 'day-bg', 'oops');
  assert.equal(field('hex','day-bg').value, '#32abcd');
  const stored = h.storage.get('gregle-home-colours');
  const reload = home(28, 'colour-custom', true, false, null, stored);
  assert.deepEqual(h.styles, reload.styles);
  edit('hex', 'day-bg', '000000');
  assert.equal(h.styles['--custom-day-logo'], '#32abcd');
  h.paletteEvents.reset();
  reload.storage.set('gregle-home-colours', h.storage.get('gregle-home-colours'));
  reload.events.storage({key: 'gregle-home-colours'});
  assert.deepEqual(reload.styles, home(28).styles);
  assert.equal(reload.dataset.scene, 'colour-custom');
});

test('invalid stored colours cannot be injected and private sessions can edit the palette', () => {
  for (const raw of ['{', '{"day-bg":"url(example)","night-accent":123}']) {
    assert.deepEqual(home(28, 'colour-custom', false, false, null, raw).styles, home(28).styles);
  }
  const h = home(28, null, true, true);
  h.choose('colour-custom');
  const target = h.fields.find(f => f.dataset.colour === 'night-bg');
  target.value = '#172849';
  h.paletteEvents.input({target});
  assert.equal(h.styles['--custom-night-bg'], '#172849');
  assert.match(h.elements.paletteNote.textContent, /unavailable/);
});

const rotationKey = 'gregle-home-theme-rotation';
const shuffleKey = 'gregle-home-theme-shuffle';
const visible = h => h.dataset.scene || 'original';

test('Shuffle uses every non-holiday card once per round, even in December with Automatic off', () => {
  const h = home(22, 'lighthouse', false);
  assert.equal(h.shuffling, false);
  assert.equal(h.initial, 'lighthouse');
  h.shuffle(true);
  assert.equal(h.timer.delay, 1000);
  const eligible = [...html.split('data-category="holidays"')[0].matchAll(/name="homeTheme" value="([^"]+)"/g)]
    .map(([, value]) => value).sort();
  assert.equal(eligible.length, 30);
  let previous = 'lighthouse', day = 22;
  for (let cycle = 0; cycle < 3; cycle++) {
    const picks = [];
    for (let i = 0; i < eligible.length; i++) {
      const pick = visible(h);
      assert.notEqual(pick, previous);
      assert.deepEqual(h.checked(), [pick]);
      assert.equal(h.elements.currentHomeTheme.textContent, pick);
      assert.equal(h.elements.paletteEditor.hidden, pick !== 'colour-custom');
      picks.push(pick);
      previous = pick;
      h.date(2026, 11, ++day);
      h.timer.fn();
    }
    assert.deepEqual(picks.sort(), eligible);
  }
  h.shuffle(false);
  assert.equal(visible(h), 'lighthouse');
  assert.equal(h.timer, undefined);
});

test('Shuffle remembers today across reloads, tab changes and temporary manual mode', () => {
  const h = home(29, 'london', true);
  h.shuffle(true);
  const pick = visible(h);
  const rotation = h.storage.get(rotationKey);
  assert.equal(h.storage.get(shuffleKey), 'true');
  assert.equal(h.storage.get('gregle-home-theme'), 'london');
  const other = home(29, 'london', true, false, null, null, true, rotation);
  assert.equal(other.initial || 'original', pick);
  other.shuffle(false);
  other.shuffle(true);
  assert.equal(visible(other), pick);
  h.date(2026, 11, 30);
  h.events.visibilitychange();
  assert.notEqual(visible(h), pick);
  other.date(2026, 11, 30);
  other.storage.set(rotationKey, h.storage.get(rotationKey));
  other.events.storage({key:rotationKey});
  assert.equal(visible(other), visible(h));
  other.events.click({target:other.radios.find(r => r.value === visible(other))});
  assert.equal(other.shuffling, false);
  assert.equal(other.storage.get('gregle-home-theme'), visible(h));
  assert.equal(other.automatic, true);
  other.shuffle(true);
  other.choose('holiday-canada');
  assert.equal(other.shuffling, false);
  assert.equal(visible(other), 'holiday-canada');
  h.storage.set(shuffleKey, 'false');
  h.events.storage({key:shuffleKey});
  assert.equal(visible(h), 'london');
});

test('Automatic pauses Shuffle across Christmas and New Year and resumes with the next pick', () => {
  const h = home(23);
  h.shuffle(true);
  const {order} = JSON.parse(h.storage.get(rotationKey));
  for (const day of [24,25,26,27,28,29,30,31,32,33]) {
    h.date(2026, 11, day);
    h.timer.fn();
    const index = day < 27 ? 0 : day < 31 ? day - 26 : day === 33 ? 5 : 4;
    assert.equal(JSON.parse(h.storage.get(rotationKey)).index, index);
    assert.equal(visible(h), day < 27 ? 'lights' : [31,32].includes(day) ? 'holiday-new-year' : order[index]);
    assert.equal(h.shuffling, true);
  }
  const holiday = home(31, 'lighthouse', true, false, null, null, true);
  assert.equal(holiday.initial, 'holiday-new-year');
  assert.equal(holiday.storage.has(rotationKey), false);
  holiday.toggle(false);
  const pick = visible(holiday);
  assert.notEqual(pick, 'holiday-new-year');
  holiday.toggle(true);
  assert.equal(visible(holiday), 'holiday-new-year');
  holiday.toggle(false);
  assert.equal(visible(holiday), pick);
  holiday.shuffle(false);
  assert.equal(visible(holiday), 'lighthouse');
});

test('Shuffle recovers from a stale list or unavailable storage', () => {
  const stale = JSON.stringify({day:'2026-12-28', index:0, order:['lights']});
  const h = home(28, 'original', false, false, null, null, true, stale);
  assert.equal(JSON.parse(h.storage.get(rotationKey)).order.length, 30);
  const privatePage = home(28, null, false, true);
  privatePage.shuffle(true);
  const pick = visible(privatePage);
  privatePage.events.pageshow();
  assert.equal(visible(privatePage), pick);
  privatePage.date(2026, 11, 29);
  privatePage.timer.fn();
  assert.notEqual(visible(privatePage), pick);
});
