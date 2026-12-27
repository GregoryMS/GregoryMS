// Top highlight, lower background and paper tint for the glossy notebooks.
export const notebookColours = {
  'ruby-red': ['Ruby Red','ef5956','c2151d','f5dfe0'],
  'bright-blue': ['Bright Blue','5895ff','1562df','e2ebff'],
  raspberry: ['Raspberry','e57098','bf396b','f7e4ed'],
  rose: ['Rosé','ffbfbc','eda1a0','fff4f1'],
  tangerine: ['Tangerine','ff9d67','f1641c','ffeadf'],
  cedar: ['Cedar','ffc15f','ee9a0a','fff1d7'],
  luigi: ['Luigi','6fdf73','1bbe35','def7e4'],
  jade: ['Jade','a2d3b9','74af91','e8f3ed'],
  ocean: ['Ocean','68d8c6','00b5a0','d9f5f1'],
  arctic: ['Arctic','73dce6','26bdcd','dff6f9'],
  lake: ['Lake','acd3e1','90b6c5','edf6fa'],
  blues: ['Blues','487694','124360','e0e8ee'],
  'soft-lavender': ['Soft Lavender','e6ceff','d1b3f6','f8f3ff'],
  tulip: ['Tulip','d080ff','a649df','f3e4fc'],
  mist: ['Mist','adadad','7d7d7d','efefef'],
  onyx: ['Onyx','454545','000000','dedede']
};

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
  silver: 'Silver',
  ...Object.fromEntries(Object.entries(notebookColours).map(([id,[label]])=>[id,label]))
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
