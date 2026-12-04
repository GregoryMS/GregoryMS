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
  },
  guitar: {
    label: "Guitar",
    paths: '<path d="m14 10 6-7 2 2-7 7M13 8c-3-2-5 0-5 3-4-1-7 3-5 7s7 5 10 2c2-2 1-4 1-5 3 0 4-3 1-5"/><circle cx="9" cy="15" r="2"/><path d="m5 17 2 2"/>'
  },
  trebleClef: {
    label: "Treble clef",
    paths: '<path d="M13 22c4 0 4-4 3-8L11 3c-3 4-1 8 3 12 3 3-1 7-5 4-5-3-2-8 2-9 6-2 9 4 5 7"/>'
  },
  starfleet: {
    label: "Starfleet emblem",
    paths: '<path d="M13 2c2 7 5 13 9 20l-10-5-10 5C7 14 10 8 13 2Z"/><path d="m12 8 1 4 4 1-4 1-1 3-1-3-4-1 4-1Z"/>'
  },
  tardis: {
    label: "TARDIS",
    paths: '<path d="M10 4V2h4v2M5 7V4h14v3M3 7h18v3H3zM5 10v12h14V10M12 10v12M7 12h3v4H7zM14 12h3v4h-3zM7 18h3v2H7zM14 18h3v2h-3z"/>'
  },
  starship: {
    label: "Starship (side profile)",
    paths: '<ellipse cx="7" cy="10" rx="6" ry="2"/><path d="m5 12 5 6h10l2-2H12l-3-4m5 4 4-8M12 5h10v3H12a1.5 1.5 0 0 1 0-3Z"/>'
  },
  saturn: {
    label: "Saturn",
    paths: '<circle cx="12" cy="12" r="7"/><path d="M5 10C-2 15 1 20 13 15S26 5 19 7"/>'
  },
  planets: {
    label: "Planets",
    paths: '<circle cx="8" cy="9" r="5"/><circle cx="18" cy="17" r="3"/><path d="M3 8c3 2 6 2 10 0M17 3v4m-2-2h4"/>'
  },
  physicsEquation: {
    label: "Physics equation",
    paths: '<path d="M6 8H2v8h4M2 12h3m3-1h4m-4 3h4m2 2v-5l2 2 2-2v5m4-5c-4-2-4 7 0 5m-2-9c0-2 3-2 3 0l-3 2h3" stroke-width="1.3"/>'
  },
  radio: {
    label: "Radio",
    paths: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="m5 8 13-5M6 12h12M14 16h4m-4 2h4"/><circle cx="8" cy="17" r="2"/>'
  },
  bowTie: {
    label: "Bow tie",
    paths: '<path d="m10 10-8-5v14l8-5m4-4 8-5v14l-8-5"/><rect x="10" y="9" width="4" height="6" rx="1"/>'
  },
  telescope: {
    label: "Telescope",
    paths: '<path d="m3 9 14-6 3 6-14 6zM17 3l3-1 3 6-3 1M10 14l-4 8m4-8 6 8m-6-8v8"/>'
  },
  microscope: {
    label: "Microscope",
    paths: '<path d="m9 3 5 2-4 9-5-2zM12 4l1-2m-6 11-1 3m8-7c7 2 7 10 0 12M3 21h18M4 17h9"/>'
  },
  sigma: {
    label: "Sigma",
    paths: '<path d="M19 4H5l8 8-8 8h14"/>'
  },
  integral: {
    label: "Integral",
    paths: '<path d="M16 3c-4-3-6 1-6 5l-1 9c0 4-2 6-5 4"/>'
  },
  infinity: {
    label: "Infinity",
    paths: '<path d="M12 12c-3-5-5-6-8-4-5 4 1 11 5 7l6-6c4-4 10 3 5 7-3 2-5 1-8-4Z"/>'
  },
  piano: {
    label: "Piano",
    paths: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16M7 4v9h4V4m2 0v9h4V4"/>'
  },
  vinyl: {
    label: "Vinyl",
    paths: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M5 12a7 7 0 0 1 7-7m7 7a7 7 0 0 1-7 7"/>'
  },
  waveform: {
    label: "Waveform",
    paths: '<path d="M2 12h2l2-6 3 12 3-15 3 18 3-12 2 3h2"/>'
  },
  antenna: {
    label: "Antenna",
    paths: '<path d="M12 10v11m-5 0h10M8 6a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 3a10 10 0 0 0 0 14M19 3a10 10 0 0 1 0 14"/><circle cx="12" cy="10" r="1"/>'
  },
  satellite: {
    label: "Satellite",
    paths: '<path d="m9 9 6 6m-8-3 5-5 5 5-5 5zM2 5l3-3 5 5-3 3zM14 17l3-3 5 5-3 3zM17 3a5 5 0 0 1 4 4"/>'
  },
  rocket: {
    label: "Rocket",
    paths: '<path d="M8 15C7 8 13 3 21 3c0 8-5 14-12 13l-4-4 4-4M16 15l-4 5-3-4M7 17l-4 4"/><circle cx="16" cy="8" r="2"/>'
  },
  magnet: {
    label: "Magnet",
    paths: '<path d="M4 4h5v10a3 3 0 0 0 6 0V4h5v10a8 8 0 0 1-16 0ZM4 9h5m6 0h5"/>'
  },
  radical: {
    label: "Square root",
    paths: '<path d="m2 13 4-2 4 9 5-16h7"/>'
  },
  ship: {
    label: "Ship",
    paths: '<path d="M3 14l9-4 9 4-4 6H7zM7 12V6h10v6M12 6V3M2 22c2-2 4-2 6 0 2-2 4-2 6 0 2-2 4-2 8 0"/>'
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
  return source.replace(entry, `${entry}tag-icons-v2-`);
}
