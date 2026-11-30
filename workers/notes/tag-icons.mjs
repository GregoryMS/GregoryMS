const extraTagIcons = {
  archive: {
    label: 'Archive',
    paths: '<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8m-9 5h4"/>'
  },
  atom: {
    label: 'Atom',
    paths: '<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>'
  },
  bell: {
    label: 'Bell',
    paths: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>'
  },
  bicycle: {
    label: 'Bicycle',
    paths: '<circle cx="5" cy="17" r="3.5"/><circle cx="19" cy="17" r="3.5"/><path d="m5 17 5-9 4 9H5m9 0 3-7m2 7-2-7-1-4h3M8 8h4"/>'
  },
  bookmark: {
    label: 'Bookmark',
    paths: '<path d="M6 4h12v17l-6-4-6 4Z"/>'
  },
  car: {
    label: 'Car',
    paths: '<path d="m5 10 2-5h10l2 5M3 17v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4H3Zm2 0v3m14-3v3M7 14h1m8 0h1"/>'
  },
  chart: {
    label: 'Chart',
    paths: '<path d="M3 3v18h18M8 17v-4m5 4V9m5 8V5"/>'
  },
  clock: {
    label: 'Clock',
    paths: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  },
  cloud: {
    label: 'Cloud',
    paths: '<path d="M7 18a5 5 0 1 1 .9-9.9 6 6 0 0 1 11.5 3A3.5 3.5 0 0 1 18 18Z"/>'
  },
  compass: {
    label: 'Compass',
    paths: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/>'
  },
  film: {
    label: 'Film',
    paths: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>'
  },
  flask: {
    label: 'Flask',
    paths: '<path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8V3m-7 12h10"/>'
  },
  gift: {
    label: 'Gift',
    paths: '<path d="M5 12v9h14v-9M3 8h18v4H3Zm9 0v13m0-13H9a2.5 2.5 0 1 1 2.5-2.5L12 8Zm0 0h3a2.5 2.5 0 1 0-2.5-2.5L12 8Z"/>'
  },
  headphones: {
    label: 'Headphones',
    paths: '<path d="M4 17v-5a8 8 0 0 1 16 0v5"/><rect x="4" y="13" width="4" height="7" rx="2"/><rect x="16" y="13" width="4" height="7" rx="2"/>'
  },
  link: {
    label: 'Link',
    paths: '<path d="m10 13 4-4m-6 7-1 1a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0m4 6a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1" transform="translate(0 1)"/>'
  },
  lock: {
    label: 'Lock',
    paths: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>'
  },
  mail: {
    label: 'Mail',
    paths: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>'
  },
  mapPin: {
    label: 'Map pin',
    paths: '<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>'
  },
  moon: {
    label: 'Moon',
    paths: '<path d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"/>'
  },
  mountain: {
    label: 'Mountain',
    paths: '<path d="m2 20 8-15 4.5 8 2.5-4 5 11H2Zm5-9 3 2 3-2"/>'
  },
  palette: {
    label: 'Palette',
    paths: '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.5-3.3c-.7-.8-.1-1.7 1-1.7H17a4 4 0 0 0 4-4c0-5-4-9-9-9Z"/><path d="M7 12h.01M9 8h.01m4-1h.01m4 3h.01" stroke-width="2.6"/>'
  },
  paw: {
    label: 'Paw',
    paths: '<ellipse cx="4.5" cy="10" rx="1.5" ry="2"/><ellipse cx="9" cy="6.5" rx="1.6" ry="2.2"/><ellipse cx="15" cy="6.5" rx="1.6" ry="2.2"/><ellipse cx="19.5" cy="10" rx="1.5" ry="2"/><path d="M7 16c2-1 2-4 5-4s3 3 5 4c3 2 1 5-2 4-2-.7-4-.7-6 0-3 1-5-2-2-4Z"/>'
  },
  train: {
    label: 'Train',
    paths: '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 10h14M12 3v7m-3 8-3 3m9-3 3 3M9 14h.01m6 0h.01"/>'
  },
  wrench: {
    label: 'Wrench',
    paths: '<path d="M20.5 4.5 17 8l-2-1-1-2 3.5-3.5a6 6 0 0 0-7.2 7.2l-6.8 6.8a2.5 2.5 0 0 0 3.5 3.5l6.8-6.8a6 6 0 0 0 7.2-7.2Z"/>'
  }
};

export function patchNotesTagIcons(source) {
  // Extend the same registry used by the picker, tag renderer and saved selections.
  const registryEnd = /(folder:\{label:"Folder",paths:'<path d="M2 5h7l2 3h11v13H2Z"\/>'\})(\},[$\w]+="notes-tag-icons")/;
  const entries = JSON.stringify(extraTagIcons).slice(1, -1);
  return source.replace(registryEnd, (_, folder, storage) => `${folder},${entries}${storage}`);
}

export function patchTagIconPrecache(source, bundlePath) {
  const entry = `{url:${JSON.stringify(bundlePath.slice(1))},revision:"`;
  // Workbox needs a new revision when the Worker changes a bundle at the same URL.
  return source.replace(entry, `${entry}tag-icons-v1-`);
}
