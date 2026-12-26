// Reference colours in order: paper, text, headings, links.
const light = [
  ['Red Graphite','ffffff','424242','424242','e44b52'],
  ['High Contrast','f9f9f9','212121','212121','2679bf'],
  ['Solarized Light','fcf7e5','353f43','405357','98690e'],
  ['Duotone Light','faf8f5','49370f','625b49','183786'],
  ['Duotone Snow','fdfdfd','48536a','466ca1','a04344'],
  ['Duotone Heat','fafaf9','5e5b5d','8c4ba3','b74ea6'],
  ['Ayu','fafafa','6d6b83','6d6b83','e56600'],
  ['Gandalf','efefef','485361','40526d','843e54'],
  ['Olive Dunk','fafbee','404036','2d624f','2c856c'],
  ['D.Boring','fafafd','000000','000000','56728a'],
  ['Nord Light','ffffff','484e5c','bf616a','bf6748'],
  ['Notes','ffffff','454545','454545','f6b830'],
  ['Rosé Pine Dawn','faf4ed','575279','286983','d7827e'],
  ['Tokyo Night Light','eaeaec','343b58','006c86','a75323'],
  ['Gruvbox','fbf5d7','3c3836','79740e','427b58'],
  ['Catppuccin Latte','eff1f5','4c4f69','179299','8839ef'],
  ['Everforest Light','fffbef','545a58','505a5e','11728c']
];
const dark = [
  ['Dark Graphite','1f1f1f','e1e1e1','d0dfe6','4ca3df'],
  ['Charcoal','2f3234','aaaaaa','aaaaaa','9bb6bf'],
  ['Solarized Dark','0b363e','95a5a8','93a1a1','329589'],
  ['Panic Mode','101b29','f5f7f2','ffbc45','61d3e8'],
  ['Gotham','12151d','72aab5','38b995','da825f'],
  ['Dracula','343746','f8f8f2','50fa7b','8be9fd'],
  ['Toothpaste','232e34','dce5e9','86d2db','ed797d'],
  ['Cobalt','152735','dceef2','dcca4b','45c4a4'],
  ['Dieci','000000','d4d4d4','ffd633','dd991e'],
  ['Ayu Mirage','1f2430','d9d7ce','a6b2c0','ffd173'],
  ['Nord','2e3440','eceff4','d8dee9','b9cba4'],
  ['Dark Notes','1f1f1f','dedede','dedede','ffbd33'],
  ['Lighthaus','18181e','fffde8','fff3a3','80cbb4'],
  ['Rosé Pine','232136','e0def4','c4a7e7','eb6f92'],
  ['Tokyo Night','24283b','a9b1d6','7aa2f7','bb9af7'],
  ['Academia','5d4444','d7c0b6','d9bfc0','d8752c'],
  ['Atom','282c34','dcdfe4','dcdfe4','75b3e9'],
  ['Catppuccin Macchiato','24273a','cad3f5','8bd5ca','c6a0f6'],
  ['Shibuya Jazz','000000','d4d4d4','4fabad','dd99a1'],
  ['Shibuya Lo-fi','000000','d4d4d4','a69be4','f0bd54'],
  ['Everforest Dark','202426','d3c6aa','dbbc7f','e67e80']
];

function mix(a,b,t) {
  return '#' + [1,3,5].map(i => Math.round(parseInt(a.slice(i,i+2),16)*(1-t) +
    parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
}
function luminance(hex) {
  const linear = [1,3,5].map(i => {
    const x = parseInt(hex.slice(i,i+2),16)/255;
    return x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
  });
  return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
}
function readable(fg,bg,mode) {
  const base = luminance(bg)+.05;
  for (let step=0; step<=20; step++) {
    const colour = mix(fg, mode==='light'?'#000000':'#ffffff', step/20);
    const ratio = (luminance(colour)+.05)/base;
    if (Math.max(ratio,1/ratio)>=4.5) return colour;
  }
}
function makeTheme(mode, [name,paper,text,title,link]) {
  const id = name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const bg='#'+paper, ink='#'+text, heading='#'+title, colour='#'+link;
  const panel=mix(bg,ink,.035), sidebar=mix(bg,ink,.075);
  const soft=mix(bg,colour,mode==='dark'?.16:.11);
  const accent=readable(colour,soft,mode);
  return {id,name,mode, colours:{bg,ink,heading,accent,soft,panel,sidebar,sideInk:ink,
    muted:readable(mix(bg,ink,.7),panel,mode), selected:accent, link:colour}};
}

export const additionalThemes = [
  ...light.map(row => makeTheme('light',row)), ...dark.map(row => makeTheme('dark',row))
];

// Reuse the app's palette factory before the initial paint. Populate both slots
// for safe restoration, but offer each fixed palette only in its native tab.
export function extendThemes(source) {
  const start='window.GregleNoteThemes = Object.freeze([';
  if (!source.includes(start)) throw new Error('Notes theme registry changed');
  return source.replace('heading:p.heading || body,', "link:p.link || p.accent,heading:p.heading || body,")
    .replace(start, () => 'const fixedThemes=' + JSON.stringify(additionalThemes) +
      '.map(({id,name,mode,colours})=>{const p=palette(mode==="dark",colours);return Object.freeze({id,name,mode,light:p,dark:p})});\n  ' + start)
    .replace(/\]\);(\s*\}\)\(\);\s*)$/, ',...fixedThemes]);$1');
}

export function themePicker(source) {
  return source.replace('children:X3.map(i=>', 'children:X3.filter(i=>!i.mode||i.mode===t).map(i=>');
}

export const themeStyles = `
.prose a:not([href*="attachments/"]) { color:var(--link,var(--accent)); text-decoration:underline; }
.theme-preview-page em { background:var(--preview-link,var(--preview-accent)); }
.theme-choice-name,.theme-mode-tabs small { overflow-wrap:anywhere; line-height:1.3; }
.theme-mode-tabs button>span { min-width:0; }
@media(max-width:480px) { .theme-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
`;
