export function createNotesIconClient(options, prefix, iconFiles) {
  const storageKey = 'gregle-notes-app-icon';
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const valid = icon => Object.hasOwn(options, icon);
  const pageIcon = location.pathname.startsWith(prefix) ? location.pathname.slice(prefix.length) : '';
  let savedIcon;
  try {
    savedIcon = localStorage.getItem(storageKey);
  } catch {
    // The icon URL can also carry the preference when storage is unavailable.
  }
  let selected = standalone && valid(savedIcon) ? savedIcon
    : valid(pageIcon) ? pageIcon : valid(savedIcon) ? savedIcon : 'original';
  const listeners = new Set();
  const snapshot = () => selected;
  const subscribe = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  function applyIcon() {
    const files = iconFiles(selected);
    const links = [
      ['link[rel="icon"][type="image/svg+xml"]', files.svg],
      ['link[rel="icon"][type="image/png"]', files.png32],
      ['link[rel="shortcut icon"]', files.shortcut],
      ['link[rel="apple-touch-icon"]', files.png180],
      ['link[rel="manifest"]', prefix + selected + '/manifest.webmanifest']
    ];
    for (const [selector, path] of links) {
      const link = document.head.querySelector(selector);
      if (link && link.getAttribute('href') !== path) link.href = path;
    }
  }

  function remember(icon) {
    try {
      localStorage.setItem(storageKey, icon);
    } catch {
      // The current page can still use the icon.
    }
  }

  function choose(icon) {
    selected = icon;
    remember(icon);
    applyIcon();
    if (!standalone && window.top === window && location.pathname !== prefix + icon) {
      const url = new URL(location.href);
      url.pathname = prefix + icon;
      // Safari can fetch the install URL again and find the icon in its initial HTML.
      history.replaceState(history.state, '', url);
    }
    listeners.forEach(listener => listener());
  }

  if (valid(pageIcon)) remember(selected);
  if (selected !== 'original' || valid(pageIcon)) applyIcon();

  return function createComponents(jsx, react) {
    function NotesBrandIcon() {
      const icon = react.useSyncExternalStore(subscribe, snapshot);
      return jsx.jsx('img', {src: iconFiles(icon).svg, width: 44, height: 44, alt: ''});
    }

    function NotesIconSetting() {
      const icon = react.useSyncExternalStore(subscribe, snapshot);
      return jsx.jsxs('section', {className: 'settings-section', 'aria-labelledby': 'notes-app-icon-title', children: [
        jsx.jsx('h3', {id: 'notes-app-icon-title', children: 'App icon'}),
        jsx.jsx('div', {className: 'notes-app-icon-grid', role: 'group', 'aria-label': 'App icon', children:
          Object.entries(options).map(([key, label]) => jsx.jsxs('button', {
            type: 'button', 'aria-pressed': icon === key, onClick: () => choose(key), children: [
              jsx.jsx('img', {src: iconFiles(key).svg, width: 40, height: 40, alt: ''}),
              jsx.jsx('span', {children: label})
            ]
          }, key))
        }),
        jsx.jsx('p', {children: 'On iPhone or iPad, open Notes in Safari and use Share → Add to Home Screen to use this icon.'}),
        standalone && jsx.jsx('a', {
          className: 'secondary', href: prefix + icon, target: '_blank', rel: 'noopener',
          children: 'Open Notes in your browser'
        })
      ]});
    }
    return {NotesBrandIcon, NotesIconSetting};
  };
}
