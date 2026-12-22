const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/home-themes.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');

function home(day, saved, automatic, blocked = false) {
  let now = new Date(2026, 11, day, 23, 59, 59), timer;
  const events = {}, dataset = {};
  const radios = [...html.matchAll(/name="homeTheme" value="([^"]+)"/g)]
    .map(([,value]) => ({name:'homeTheme', value}));
  const listen = (event, handler) => { events[event] = handler; };
  const elements = {
    gregleAppMenu: {open:true},
    homeThemeAuto: {checked:false},
    homeThemeAutoNote: {textContent:'Show Christmas lights on 24–26 December.'},
    homeSettingsButton: {addEventListener: listen},
    homeSettings: {addEventListener: listen, querySelectorAll: () => radios, showModal() {this.open = true;}}
  };
  const storage = new Map([['gregle-theme', 'dark']]);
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
    initial, dataset, events, storage,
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
  for (const value of ['original', 'lights', 'village', 'northern', 'space', 'pacific', 'alpine', 'blossom', 'city', 'synth', 'london', 'victoria', 'vancouver', 'tofino']) {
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
