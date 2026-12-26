const mapleLeafOutline = 'M12 2 13.7 5.4 15.75 4.45 14.65 9.85 17.4 7.7 18 9.15 21 8.55 20 11.7 21.4 12.35 16.55 16.4 17.15 18.25 12.6 17.45 12.45 17.65 12.65 22H11.35l.2-4.35-.15-.2L6.85 18.25 7.45 16.4 2.6 12.35 4 11.7 3 8.55 6 9.15 6.6 7.7 9.35 9.85 8.25 4.45 10.3 5.4Z';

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
    label: 'Guitar',
    keywords: 'music instrument acoustic',
    paths: '<path d="m12 10 6-6 2 2-6 6m4-8 2-2 2 2-2 2M12 10c-2-2-5-1-5 2-4 0-6 4-3 7s7 2 8-2c3 0 4-3 2-5"/><circle cx="10" cy="14" r="1.5"/><path d="m6.5 16.5 1 1"/>'
  },
  trebleClef: {
    label: 'Treble clef',
    keywords: 'music clef notation score G clef',
    paths: '<path d="M10 15c-2-2 0-5 3-4.5 3 .5 4 4 2 6-2 3-7.5 2-9-1.5-1.5-3.5 1-6 4.5-8.5 2-1.5 3-3 2-4.5-1.5.5-2 2.5-1.5 5l2.5 12c.5 2.5-1.5 3.5-3 2.5"/>'
  },
  starfleet: {
    label: 'Starfleet emblem',
    keywords: 'Star Trek sci-fi badge delta command insignia',
    paths: '<path d="M13.3 2.1C11.2 7.1 7.4 12.3 3.1 21.1c3-1.2 6.1-3.2 8.8-4.3 2.8.9 5.6 2.8 8.9 5.1-3.2-5.7-5.5-12.1-7.5-19.8Z" stroke-width="1.4"/>' +
      '<path d="m12.6 6.9.8 4.5 3.4.7-3.5.8-1.3 3.3-.6-3.4-3.2-.8 3.3-.7Z" fill="currentColor" stroke="none"/>'
  },
  tardis: {
    label: 'TARDIS',
    keywords: 'Doctor Who sci-fi police box time machine',
    paths: '<g stroke="none">' +
      '<path d="M10.5 2h3v2.5H16L18 6h1v4h-1v11h1.5v1.5h-15V21H6V10H5V6h1l2-1.5h2.5Z" fill="#23558d"/>' +
      '<path d="M6.4 6.8h11.2v2.3H6.4z" fill="#122d4e"/>' +
      '<path d="M11.2 2.7h1.6v1.4h-1.6zM7.3 7.6h3v.7h-3zm3.7 0h2v.7h-2zm2.7 0h3v.7h-3z" fill="#e7f3ff"/>' +
      '<path d="M7.35 10.1h3.8v3.1h-3.8zm5.5 0h3.8v3.1h-3.8zM7.75 14.4h2.8v2.8h-2.8z" fill="#e7f3ff"/>' +
      '<path d="M8.5 10.1v3.1m1.4-3.1v3.1m4.3-3.1v3.1m1.4-3.1v3.1M7.35 11.65h3.8m1.7 0h3.8" stroke="#23558d" stroke-width=".5"/>' +
      '<path d="M12 9.8V21m-4.6-2.8h3.5v1.9H7.4zm5.7 0h3.5v1.9h-3.5zm0-3.8h3.5v2.8h-3.5z" stroke="#9abfe4" stroke-width=".55"/>' +
      '</g>'
  },
  starship: {
    label: 'Star Trek starship',
    keywords: 'USS Enterprise NCC-1701 sci-fi spaceship side profile Constitution class original series',
    // The original Enterprise has a low saucer, slanted neck and long aft nacelles.
    paths: '<path d="M7.5 10.2 12.7 16m2.8.2 3.6-8.1" stroke-width="1.6"/>' +
      '<path d="M15.5 5.2h6.2" stroke-width="1.25"/>' +
      '<path d="M4.6 8.7c.5-.6 1.2-1.1 2.1-1.1h1.8c.9 0 1.5.3 2 1l2.6.6v.9c-1 .55-2.8.9-5.4.9-3.8 0-6.2-.5-6.7-1.25.35-.45 1.6-.8 3.6-1.05Z" fill="currentColor" stroke="none"/>' +
      '<path d="M14.6 6.5h8.2v2h-8.2a1 1 0 0 1 0-2ZM11.1 15.4c2.1-.8 6-.9 9.9-.5l-2.8 2.5c-1.3 1.15-4.3 1.2-6.3.6-1.55-.5-2-1.8-.8-2.6Z" fill="currentColor" stroke="none"/>'
  },
  saturn: {
    label: 'Saturn',
    keywords: 'ringed planet astronomy space',
    paths: '<path d="M5.5 12A6.5 6.5 0 0 1 17 8m1.5 4A6.5 6.5 0 0 1 8 17m-2.5-5C.5 16.2 2 19 8 17s12.5-6 13.5-8.5C22 7 20 7 17 8"/>'
  },
  planets: {
    label: 'Planets',
    keywords: 'astronomy Solar System space',
    paths: '<circle cx="8" cy="9" r="5"/><circle cx="18" cy="17" r="3"/><path d="M3 8c3 2 6 2 10 0m5-6v4m-2-2h4"/>'
  },
  physicsEquation: {
    label: 'Physics equation',
    keywords: 'E=mc² E=mc2 Einstein relativity formula science maths',
    paths: '<path d="M5.5 9H2v6h3.5M2 12h3m2.5 0h3m-3 2h3m2 1v-4h3v4m-1.5-4v4m5-4h-2v4h2m.5-8c0-1.3 2.5-1.3 2.5 0 0 1-2.5 1.3-2.5 2.5H23" stroke-width="1.25"/>'
  },
  radio: {
    label: 'Radio',
    keywords: 'broadcast FM AM wireless audio',
    paths: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="m6 8 12-5M6 12h12m-3 4h3m-3 2.5h3"/><circle cx="8" cy="17" r="2"/>'
  },
  bowTie: {
    label: 'Bow tie',
    keywords: 'bowtie clothing fashion formal Doctor Who',
    paths: '<path d="M10 10 3 6v12l7-4m4-4 7-4v12l-7-4"/><rect x="10" y="9" width="4" height="6" rx="1"/>'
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
  },
  unionFlag: {
    label: 'Union Flag',
    keywords: 'Union Jack UK United Kingdom Britain British flag',
    // The 50×30 construction gives the white diagonals the wider upper edge at the hoist.
    paths: '<g transform="translate(1 5.4) scale(.44)" stroke="none">' +
      '<path d="M0 0h50v30H0Z" fill="#012169"/>' +
      '<path d="M0 0h5.83L50 26.5V30h-5.83L0 3.5ZM0 26.5 44.17 0H50v3.5L5.83 30H0Z" fill="#fff"/>' +
      '<path d="M0 0 25 15v2.33L0 2.33ZM0 30 25 15v2.33L3.88 30ZM50 0 25 15v-2.33L46.12 0ZM50 30 25 15v-2.33L50 27.67Z" fill="#c8102e"/>' +
      '<path d="M20 0h10v10h20v10H30v10H20V20H0V10h20Z" fill="#fff"/>' +
      '<path d="M22 0h6v12h22v6H28v12h-6V18H0v-6h22Z" fill="#c8102e"/>' +
      '</g>'
  },
  canadaFlag: {
    label: 'Canadian flag',
    keywords: 'Canada maple leaf flag national flag',
    paths: '<path d="M1 6.5h22v11H1Z" fill="#d80621" stroke="none"/>' +
      '<path d="M6.5 6.5h11v11h-11Z" fill="#fff" stroke="none"/>' +
      `<path d="${mapleLeafOutline}" transform="translate(7.08 7.08) scale(.41)" fill="#d80621" stroke="none"/>`
  },
  mapleLeaf: {
    label: 'Maple leaf',
    keywords: 'Canada Canadian autumn fall foliage eleven point',
    paths: `<path d="${mapleLeafOutline}" fill="currentColor" stroke="none"/>`
  }
};

// Monochrome sidebar icons. Cut-outs use even-odd fill so they follow any theme.
function glyph(tags, label, d, lines = '') {
  const paths = (d ? '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="' + d + '"/>' : '') +
    (lines ? '<path stroke-width="1.5" d="' + lines + '"/>' : '');
  return {label, keywords: tags, paths};
}

export const solidTagIcons = {
  solidPage: glyph('bookmarks links', 'Web page',
    'M4 2H20Q21 2 21 3V21Q21 22 20 22H4Q3 22 3 21V3Q3 2 4 2ZM8 4V5.3H16V4ZM5.5 7V14.6H18.5V7ZM6 16V17.2H18V16ZM6 19V20H13V19Z',
    'M7.6 9.2H16.4V12.4H7.6Z'),
  solidBook: glyph('books reading', 'Hardback',
    'M4 2H17Q18 2 18 3V19H5Q3 19 3 17V3Q3 2 4 2ZM7 6V8.5H14V6Z','M20.5 5V21.5H6'),
  solidCode: glyph('code', 'Code block',
    'M3 3H21Q22.5 3 22.5 4.5V19.5Q22.5 21 21 21H3Q1.5 21 1.5 19.5V4.5Q1.5 3 3 3ZM8 7L3 12L8 17L9.1 15.8L5.3 12L9.1 8.2ZM16 7L21 12L16 17L14.9 15.8L18.7 12L14.9 8.2ZM13 5.5L9.4 18.5H11L14.6 5.5Z'),
  solidCalendar: glyph('daily', 'Day planner',
    'M3 4H5V6A2 2 0 0 0 9 6V4H15V6A2 2 0 0 0 19 6V4H21V21H3ZM4.5 9V19.5H19.5V9ZM6 10.5H9V13.5H6ZM10.5 10.5H13.5V13.5H10.5ZM15 10.5H18V13.5H15ZM6 15H9V18H6ZM10.5 15H13.5V18H10.5ZM15 15H18V18H15Z','M7 2V6M17 2V6'),
  solidDatabase: glyph('database', 'Database server',
    'M4 5A8 3 0 1 0 20 5A8 3 0 1 0 4 5M4 7.5Q12 12 20 7.5V10Q12 15 4 10ZM4 11.6Q12 16.5 20 11.6V14Q12 19 4 14ZM9 18H15V22H9Z','M2 20H9M15 20H22M12 16V19'),
  solidDalek: glyph('gregle', 'Dalek',
    'M5 7A5 4.8 0 0 1 15 7ZM5 9H15V12H5ZM5 13H15L17 21H3ZM6 14V15.6H7.6V14ZM9.2 14V15.6H10.8V14ZM12.4 14V15.6H14V14ZM5.4 17.3V19H7.1V17.3ZM9.2 17.3V19H10.8V17.3ZM12.9 17.3V19H14.6V17.3ZM17 4L21 2.5V6.5L17 5ZM17 10L21 8V12Z','M14 4.5H18M14 10H18M3 22H17M6 7V9M10 7V9M14 7V9'),
  solidPulse: glyph('health', 'Heart pulse',
    'M1.5 12C-1 3 8 0 12 6C16 0 25 3 22.5 12H16L13 16L10 8L7.7 12ZM2.3 13.5H8.6L9.8 11.5L12.6 19L16.7 13.5H21.7Q19 18 12 22Q5 18 2.3 13.5Z'),
  solidIdea: glyph('ideas', 'Light bulb',
    'M9 17C9 13 5 13 5 8A7 7 0 1 1 19 8C19 13 15 13 15 17ZM9 18H15V19.5H9ZM10 21H14V22.5H10Z'),
  solidPhone: glyph('iphone', 'iPhone',
    'M7 1.5H17Q19 1.5 19 4V20Q19 22.5 17 22.5H7Q5 22.5 5 20V4Q5 1.5 7 1.5ZM6.4 3V21H17.6V3ZM7.5 4H9L10 5.5H14L15 4H16.5V20H7.5ZM10 18V19H14V18Z'),
  solidPenguin: glyph('linux', 'Linux penguin',
    'M2.5 22C5 17 2 2 12 2S19 17 21.5 22ZM5 20.5H19L19 12Q18 6 15.5 6Q13 6 12 9Q11 6 8.5 6Q6 6 5 12ZM7 10A1.4 1.4 0 1 0 9.8 10A1.4 1.4 0 1 0 7 10M14.2 10A1.4 1.4 0 1 0 17 10A1.4 1.4 0 1 0 14.2 10M9.6 12.4L12 11L14.4 12.4L12 15.6Z'),
  solidPi: glyph('math maths', 'Pi',
    'M2 9Q3 4 7 4H21V6.6H17Q15.5 19 18.5 18Q20 17.5 21 15.5Q21 21 17.5 21Q12.8 21 14.5 6.6H10Q9 15 7.7 19Q7 22 4.8 20.5Q3.5 19.5 5 17Q7 14 8 6.6Q4 6 2 9Z'),
  solidWallet: glyph('money', 'Pocket wallet',
    'M2 6Q2 3 5 3H20V4.5H5Q3 4.5 3.5 6H21V11H17A3 3 0 0 0 17 17H21V21H4Q2 21 2 19ZM17 12H22V16H17A2 2 0 0 1 17 12ZM17 13A1 1 0 1 0 17 15A1 1 0 1 0 17 13Z'),
  solidGlasses: glyph('nerd', 'Glasses', '',
    'M1 12L6 5Q7 4 10 5M23 12L18 5Q17 4 14 5M1 13Q1 11 3 11H8Q10 11 10 13V16Q10 19 7 19H4Q1 19 1 16ZM14 13Q14 11 16 11H21Q23 11 23 13V16Q23 19 20 19H17Q14 19 14 16ZM10 14Q12 12 14 14M4 14H7M17 14H20'),
  solidPen: glyph('notes', 'Ballpoint pen',
    'M2 22L4 15.5L8.5 20ZM5 14.4L15.5 4L20 8.5L9.6 19ZM16.6 3L18 1.6Q19 1 21.6 3.6Q23 5 22 6L21 7.4Z','M9 7L13 3'),
  solidMirror: glyph('personal', 'Mirror',
    'M5 10A7 7 0 1 0 19 10A7 7 0 1 0 5 10M7 10L12 5L13 6L8 11ZM9 13L15 7L16 8L10 14ZM9 21H15L16 23H8Z','M3 10A9 9 0 1 0 21 10A9 9 0 1 0 3 10M12 19V21'),
  solidQuill: glyph('poems writing', 'Quill',
    'M2 23Q3 17 5 10Q9 0 22 3Q17 5 15 10L12 9L13 12L10 14L8 13L8 15L5 17L3 23ZM4 17Q8 6 19 4Q8 4 4 17Z'),
  solidTray: glyph('reading-archive', 'Reading archive',
    'M2 13L6 3H18L22 13V21H2ZM3.6 13H8L9.5 16H14.5L16 13H20.4L17 4.5H7Z','M7.5 7H16.5M6 10H18'),
  solidFlask: glyph('science', 'Lab flask',
    'M8 2H16V4H15V9L21 19Q22 22 19 22H5Q2 22 3 19L9 9V4H8ZM8 14L4.7 20H19.3L16 14Q14 16 12 14Q10 12 8 14Z'),
  solidCart: glyph('shopping', 'Shopping cart',
    'M5.5 5H22L19 15H8ZM8 20A1.8 1.8 0 1 0 11.6 20A1.8 1.8 0 1 0 8 20M15 20A1.8 1.8 0 1 0 18.6 20A1.8 1.8 0 1 0 15 20','M1 3H4L7 17H19'),
  solidDelta: glyph('starlog', 'Starfleet delta',
    'M5 22Q6 10 11 1Q17 8 19 22Q17 15 14 14Q10 15 5 22ZM11 5L10.4 9L8.4 9.6L10.5 10.3L11.2 13L11.9 10.3L14 9.6L11.9 9Z'),
  solidSticker: glyph('stickers', 'Sticker',
    'M3 3H21V13H17Q13 13 13 17V21H3ZM14.5 21V17Q14.5 14.5 17 14.5H21ZM5 10Q7 6 10 9Q11 10 12 9Q15 5 18 9L17 10Q15 7 13 10Q11 12 9 10Q7 8 6 11Z'),
  solidLayers: glyph('storage', 'Layers',
    'M1 6L12 1L23 6L12 11ZM1 12L5 10L12 13L19 10L23 12L12 17ZM1 18L5 16L12 19L19 16L23 18L12 23Z'),
  solidChip: glyph('tech', 'Microchip',
    'M6 6H18V18H6Z','M4 4H20V20H4ZM7 2V4M10 2V4M14 2V4M17 2V4M7 20V22M10 20V22M14 20V22M17 20V22M2 7H4M2 10H4M2 14H4M2 17H4M20 7H22M20 10H22M20 14H22M20 17H22'),
  solidJet: glyph('travel', 'Aeroplane',
    'M1 7L3 5L14 6L18 2Q23 0 22 5L17 10L19 21L17 23L13 13L7 18L8 22L6 23L4 19L1 17L2 15L6 16L10 10Z'),
  solidTV: glyph('tv', 'Television',
    'M3.5 5.5H20.5V16.5H3.5Z','M1.5 3.5H22.5V18.5H1.5ZM6 21.5H18'),
  solidCity: glyph('victoria', 'City',
    'M2 22V10H8V5H11V2H13V5H17V13H22V22ZM10 7V10H12V7ZM13.5 7V10H15.5V7ZM10 12V15H12V12ZM13.5 12V15H15.5V12ZM13.5 17V20H15.5V17Z'),
  solidCase: glyph('work', 'Briefcase',
    'M2 6H22Q23 6 23 7V12H1V7Q1 6 2 6ZM1 14H10V16H14V14H23V21H1Z','M7 6V4Q7 2.5 9 2.5H15Q17 2.5 17 4V6')
};

const automaticIcons = Object.fromEntries(Object.entries(solidTagIcons).flatMap(([key, icon]) =>
  icon.keywords.split(' ').map(tag => [tag, key])));

function findTagIcons(registry, search) {
  const terms = search.toLowerCase().trim().split(/\s+/);
  return Object.keys(registry).filter(key => {
    const { label, keywords = '' } = registry[key];
    const text = (label + ' ' + keywords).toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

export function patchNotesTagIcons(source) {
  // Extend the same registry used by the picker, tag renderer and saved selections.
  const registryEnd = /(folder:\{label:"Folder",paths:'<path d="M2 5h7l2 3h11v13H2Z"\/>'\})(\},[$\w]+="notes-tag-icons")/;
  const entries = JSON.stringify({...extraTagIcons, ...solidTagIcons}).slice(1, -1);
  const automaticStart = 'function _S(n){const e=n.split("/")[0].toLowerCase();';
  const withIcons = source.replace(automaticStart, () => automaticStart +
    'if(Object.hasOwn(gregleTagDefaults,e))return gregleTagDefaults[e];')
    .replace('function _S(n){', () => 'const gregleTagDefaults=' + JSON.stringify(automaticIcons) + ';function _S(n){')
    .replace(registryEnd, (_, folder, storage) => `${folder},${entries}${storage}`);

  const picker = 'function hq({name:n,onClose:e})';
  const pickerState = '[r,i]=Ce.useState(""),l=MS(n);';
  const focusTargets = 'querySelectorAll("button")';
  const automatic = 'M.jsxs("button",{className:"tag-icon-auto"';
  const options = 'children:Object.keys(Co).map(o=>';
  const hint = 'M.jsx("p",{className:"tag-icon-hint"';
  const start = withIcons.indexOf(picker);
  const end = withIcons.indexOf('const dq=', start);
  if (start < 0 || end < 0) return withIcons;

  const dialog = withIcons.slice(start, end);
  if (![pickerState, focusTargets, automatic, options, hint].every(marker => dialog.includes(marker))) return withIcons;

  const searchInput = 'M.jsx("input",{type:"search",className:"tag-icon-search","aria-label":"Search tag icons",' +
    'placeholder:"Search icons",autoComplete:"off",autoCapitalize:"none",spellCheck:false,value:tagIconQuery,' +
    'onChange:event=>setTagIconQuery(event.currentTarget.value)}),';
  const noResults = 'visibleTagIcons.length===0&&M.jsx("p",{role:"status",className:"tag-icon-empty",children:"No icons found."}),';
  const searchableDialog = dialog
    .replace(pickerState, pickerState + 'const[tagIconQuery,setTagIconQuery]=Ce.useState(""),visibleTagIcons=findTagIcons(Co,tagIconQuery);')
    .replace(focusTargets, 'querySelectorAll("button,input")')
    .replace(automatic, searchInput + automatic)
    .replace(options, 'children:visibleTagIcons.map(o=>')
    .replace(hint, noResults + hint);
  return withIcons.slice(0, start) + findTagIcons.toString() + '\n' + searchableDialog + withIcons.slice(end);
}

export function patchTagIconPrecache(source, bundlePath, stylesPath) {
  // Both assets are patched in the Worker and keep their original URLs.
  for (const path of [bundlePath, stylesPath]) {
    const entry = `{url:${JSON.stringify(path.slice(1))},revision:"`;
    source = source.replace(entry, `${entry}tag-icons-v5-`);
  }
  return source;
}

export const tagIconStyles = `
.tag-icon-search {
  box-sizing: border-box;
  width: 100%;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--subtle);
  color: var(--ink);
  font: inherit;
  font-size: 16px;
}
.tag-icon-search:focus-visible,
.tag-icon-grid button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.tag-icon-grid { grid-template-columns: repeat(auto-fill, minmax(58px, 1fr)); }
.tag-icon-grid button small { font-size: 10px; overflow-wrap: anywhere; }
.tag-icon-empty { margin: 12px 0; color: var(--muted); font-size: 13px; }
`;
