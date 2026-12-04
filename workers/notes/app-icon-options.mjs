export const appIconOptions = {
  original: 'Original',
  'coral-red': 'Coral Red',
  'ocean-blue': 'Ocean Blue',
  'forest-green': 'Forest Green',
  lavender: 'Lavender',
  'midnight-navy': 'Midnight Navy',
  graphite: 'Graphite',
  'warm-cream': 'Warm Cream',
  multicolour: 'Multicolour',
  gregle: 'Gregle',
  chalk: 'Chalk',
  silver: 'Silver'
};

export const appIconSizes = [32, 180, 192, 512];
export const appIconPrefix = '/app-icon/';

export function appIconFiles(icon) {
  if (icon === 'original') {
    return {
      svg: '/notes-icon.svg', png32: '/notes-favicon-32.png', shortcut: '/favicon.ico',
      png180: '/notes-apple-touch-icon.png', png192: '/notes-icon-192.png', png512: '/notes-icon-512.png'
    };
  }
  const path = appIconPrefix + icon + '/';
  return {
    svg: path + 'icon.svg', png32: path + '32.png', shortcut: path + '32.png',
    png180: path + '180.png', png192: path + '192.png', png512: path + '512.png'
  };
}
