(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const search = $('#search');
  const results = $('#bookmarks');
  const sort = $('#sort');
  const mobile = matchMedia('(max-width: 860px)');
  const normalise = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem('bookmarks.' + key)) ?? fallback; }
    catch { return fallback; }
  };
  function save(key, value) {
    try { localStorage.setItem('bookmarks.' + key, JSON.stringify(value)); } catch {}
  }
  const saved = read('stars', []);
  const favourites = new Set(Array.isArray(saved) ? saved : []);
  const all = {name: 'All bookmarks', children: [], items: []};
  const starred = {name: 'Favourites', items: []};
  const loose = {name: 'Unfiled', parent: all, children: [], items: []};
  const batchSize = 60;
  let current = all;
  let matches = [];
  let shown = 0;

  // Read the standard Netscape export as inert HTML. Never insert its markup in the page.
  function parse(source) {
    const doc = new DOMParser().parseFromString(source, 'text/html');
    const logos = new Map();
    const decoder = document.createElement('textarea');
    function label(el) {
      decoder.innerHTML = el.textContent.trim().replaceAll('<', '&lt;');
      return decoder.value;
    }
    function visit(dl, parent) {
      for (const item of dl.querySelectorAll(':scope > dt')) {
        const first = item.firstElementChild;
        if (first?.matches('h3')) {
          const name = label(first);
          const nested = item.querySelector(':scope > dl');
          if (!nested) continue;
          // Flatten the browser toolbar and its menu wrapper in navigation only.
          if ((parent === all && name === 'Bookmarks') || first.hasAttribute('personal_toolbar_folder') || name === '☰') {
            visit(nested, parent);
            continue;
          }
          const folder = {name: name === '---' ? 'More links' : name, parent, children: [], items: []};
          folder.colour = parent.colour ?? parent.children.length % 7;
          parent.children.push(folder);
          visit(nested, folder);
        } else if (first?.matches('a')) {
          const folder = parent === all ? loose : parent;
          const url = first.getAttribute('href');
          let address;
          try { address = new URL(url); } catch {}
          const web = ['http:', 'https:'].includes(address?.protocol);
          const title = label(first) || address?.hostname || 'Untitled';
          const host = web ? address.hostname.replace(/^www\./, '') : '';
          const icon = first.getAttribute('icon');
          if (host && /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(icon)) logos.set(host, icon);
          const path = [];
          for (let f = folder; f !== all; f = f.parent) path.unshift(f.name);
          const bookmark = {
            title, url, host, web, folder, path: path.join(' / '),
            text: normalise([title, host, web ? url : '', ...path].join(' '))
          };
          for (let f = folder; f; f = f.parent) f.items.push(bookmark);
        }
      }
    }
    visit(doc.querySelector('dl'), all);
    if (!all.items.length) throw Error('Empty bookmark export');
    if (loose.items.length) all.children.push(loose);
    for (const entry of all.items) entry.icon = logos.get(entry.host);
  }

  function drawer(open) {
    $('#shade').hidden = !open;
    $('#sidebar').inert = mobile.matches && !open;
    $('main').inert = $('header').inert = open;
    document.body.classList.toggle('browsing', open);
    $('#openNav').setAttribute('aria-expanded', String(open));
    if (open) $('#closeNav').focus();
    else if (mobile.matches) $('#openNav').focus();
  }
  $('#openNav').onclick = () => drawer(true);
  $('#closeNav').onclick = $('#shade').onclick = () => drawer(false);
  mobile.addEventListener('change', () => drawer(false));
  $('#sidebar').inert = mobile.matches;
  document.addEventListener('keydown', event => {
    if (!$('#shade').hidden) {
      if (event.key === 'Escape') drawer(false);
      return;
    }
    if ($('#gregleAppMenu').open || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === '/' && event.target !== search) {
      event.preventDefault();
      search.focus();
      search.select();
    } else if (event.key === 'Escape' && search.value) $('#clear').click();
  });
  function select(folder, query = '') {
    current.button.removeAttribute('aria-current');
    current = folder;
    current.button.setAttribute('aria-current', 'true');
    for (let f = folder.parent; f && f !== all; f = f.parent) f.expand(true);
    if (!$('#shade').hidden) drawer(false);
    else current.button.scrollIntoView({block: 'nearest'});
    search.value = query;
    render();
  }

  function addRow(folder, container, icon = 'folder', level = 0) {
    const row = document.createElement('div');
    row.className = 'row';
    if (folder.colour != null) row.dataset.colour = folder.colour;
    row.style.setProperty('--indent', Math.min(level, 4) * 11 + 'px');
    const btn = folder.button = document.createElement('button');
    btn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + icon + '"/></svg><span></span><small></small>';
    btn.querySelector('span').textContent = btn.title = folder.name;
    btn.querySelector('small').textContent = folder.items.length;
    btn.onclick = () => select(folder);
    row.append(btn);
    container.append(row);
    if (folder === all || !folder.children?.length) return;
    const toggle = document.createElement('button');
    toggle.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-next"/></svg>';
    toggle.setAttribute('aria-label', 'Subfolders of ' + folder.name);
    row.append(toggle);
    const children = document.createElement('div');
    container.append(children);
    folder.expand = open => {
      children.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    folder.expand(false);
    toggle.onclick = () => folder.expand(children.hidden);
    for (const child of folder.children) addRow(child, children, 'folder', level + 1);
  }

  function updateStars() {
    starred.items = all.items.filter(item => favourites.has(item.url));
    starred.button.querySelector('small').textContent = starred.items.length;
  }
  function card(item) {
    const el = $('#card').content.firstElementChild.cloneNode(true);
    const link = el.querySelector('.link');
    const logo = el.querySelector('.logo');
    link.title = item.title;
    if (item.web) link.href = item.url;
    else {
      link.removeAttribute('target');
      link.title += ' — import the HTML file to use this in your browser';
    }
    logo.textContent = (item.host || item.title)[0].toUpperCase();
    if (item.icon || item.host) {
      const image = new Image();
      image.alt = '';
      image.onerror = () => image.remove();
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.src = item.icon || 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(item.host);
      logo.append(image);
    }
    el.querySelector('strong').textContent = item.title;
    el.querySelector('.domain').textContent = item.host || 'Browser import only';
    const tag = el.querySelector('.tag');
    tag.querySelector('span').textContent = item.folder.name;
    tag.title = item.path;
    if (item.folder.colour != null) tag.dataset.colour = item.folder.colour;
    tag.onclick = () => select(item.folder);
    const star = el.querySelector('.star');
    star.setAttribute('aria-pressed', String(favourites.has(item.url)));
    star.setAttribute('aria-label', 'Favourite ' + item.title);
    star.title = 'Favourite on this device';
    star.onclick = () => {
      if (favourites.has(item.url)) favourites.delete(item.url);
      else favourites.add(item.url);
      save('stars', [...favourites]);
      updateStars();
      if (current === starred) return render();
      for (let i = 0; i < shown; i++) {
        if (matches[i].url === item.url) results.children[i].querySelector('.star')
          .setAttribute('aria-pressed', String(favourites.has(item.url)));
      }
    };
    return el;
  }
  function appendBatch() {
    const next = matches.slice(shown, shown + batchSize);
    results.append(...next.map(card));
    shown += next.length;
    $('#more').hidden = shown >= matches.length;
    $('#more').textContent = 'Show more (' + shown + ' of ' + matches.length + ')';
  }
  const collator = new Intl.Collator('en-GB', {numeric:true, sensitivity:'base'});
  const orders = {
    az: (a,b) => collator.compare(a.title, b.title),
    za: (a,b) => collator.compare(b.title, a.title),
    site: (a,b) => collator.compare(a.host, b.host)
  };
  function render() {
    const terms = normalise(search.value).trim().split(/\s+/).filter(Boolean);
    matches = current.items.filter(item => terms.every(term => item.text.includes(term)));
    if (orders[sort.value]) matches.sort(orders[sort.value]);
    $('#clear').hidden = !search.value;
    $('kbd').hidden = !!search.value;
    $('h1').textContent = terms.length ? 'Search results' : current.name;
    $('#count').textContent = matches.length;
    const context = $('#context');
    context.replaceChildren();
    context.hidden = current === all;
    if (current !== all) {
      const reset = document.createElement('button');
      reset.textContent = terms.length ? 'Search all bookmarks' : 'All bookmarks';
      reset.onclick = () => select(all, search.value);
      context.append(reset);
      const path = [];
      for (let f = current; f && f !== all; f = f.parent) path.unshift(f.name);
      context.append('  /  ' + path.join(' / '));
    }
    const empty = $('#empty');
    empty.hidden = !!matches.length;
    empty.textContent = terms.length ? 'No matches. Try another title, website or folder.' :
      current === starred ? 'Star a bookmark to keep it here on this device.' : 'This folder is empty.';
    results.replaceChildren();
    shown = 0;
    appendBatch();
    window.scrollTo(0, 0);
  }
  function layout(view) {
    results.classList.toggle('list', view === 'list');
    for (const id of ['list', 'grid']) $('#' + id).setAttribute('aria-pressed', String(id === view));
  }
  async function start() {
    const download = $('#download');
    const response = await fetch(download.href);
    if (!response.ok) throw Error('Download unavailable');
    // Serving the export as text keeps the CDN from rewriting links and titles.
    // Reuse these exact bytes for the browser's HTML import file.
    const file = new Blob([await response.arrayBuffer()], {type: 'text/html;charset=utf-8'});
    download.href = URL.createObjectURL(file);
    parse(await file.text());
    addRow(all, $('#library'), 'mark');
    addRow(starred, $('#library'), 'star');
    all.button.setAttribute('aria-current', 'true');
    updateStars();
    for (const folder of all.children) addRow(folder, $('#folders'));
    const savedSort = read('sort', 'original');
    if (Object.hasOwn(orders, savedSort)) sort.value = savedSort;
    layout(read('layout', 'grid') === 'list' ? 'list' : 'grid');
    for (const id of ['list', 'grid']) $('#' + id).onclick = () => {
      layout(id);
      save('layout', id);
    };
    sort.onchange = () => { save('sort', sort.value); render(); };
    search.oninput = render;
    $('#clear').onclick = () => { search.value = ''; render(); search.focus(); };
    $('#more').onclick = () => {
      const first = shown;
      appendBatch();
      results.children[first]?.querySelector('.link[href], .star')?.focus({preventScroll:true});
    };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && shown < matches.length) appendBatch();
      }, {rootMargin: '500px'}).observe($('#more'));
    }
    render();
  }
  start().catch(error => {
    console.error(error);
    $('#empty').textContent = 'Couldn’t load the bookmarks. Refresh the page or try Download HTML.';
  });
})();
