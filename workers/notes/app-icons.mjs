import {glossyIconAssets, glossyIconAssetRevision} from './generated/glossy-icons.mjs';
import {appIconOptions, appIconFiles, appIconSizes, appIconPrefix} from './app-icon-options.mjs';
import {createNotesIconClient} from './app-icon-client.mjs';
import {appIconAssets, appIconAssetRevision} from './generated/app-icons.mjs';

const keys = Object.keys(appIconOptions);
const clientPath = appIconPrefix + 'client.js';
const revision = 'notes-app-icons-v3-' + appIconAssetRevision + '-' + glossyIconAssetRevision;

function reply(request, body, type) {
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: {'Content-Type': type, 'Cache-Control': 'no-cache'}
  });
}

export function appIconPage(path) {
  const key = path.slice(appIconPrefix.length);
  return path.startsWith(appIconPrefix) && Object.hasOwn(appIconOptions, key) ? key : null;
}

export async function serveAppIcon(request, assets, path) {
  if (!path.startsWith(appIconPrefix) || !['GET', 'HEAD'].includes(request.method)) return null;
  if (path === clientPath) {
    const source = `const appIconPrefix = ${JSON.stringify(appIconPrefix)};
export const createNotesIconComponents = (${createNotesIconClient.toString()})(
  ${JSON.stringify(appIconOptions)}, appIconPrefix, ${appIconFiles.toString()});`;
    return reply(request, source, 'text/javascript; charset=utf-8');
  }

  const [icon, file] = path.slice(appIconPrefix.length).split('/');
  if (!Object.hasOwn(appIconOptions, icon)) return new Response(null, {status: 404});
  const files = appIconFiles(icon);
  const page = appIconPrefix + icon;
  if (path === page) {
    const original = await assets.fetch(new Request(new URL('/', request.url)));
    if (!original.ok) return original;
    let html = await original.text();
    for (const [kind, href] of Object.entries(appIconFiles('original'))) {
      html = html.replace(`href="${href}"`, `href="${files[kind]}"`);
    }
    html = html.replace('href="/manifest.webmanifest"', `href="${page}/manifest.webmanifest"`);
    return reply(request, html, 'text/html; charset=utf-8');
  }

  if (path === page + '/manifest.webmanifest') {
    const original = await assets.fetch(new Request(new URL('/manifest.webmanifest', request.url)));
    if (!original.ok) return original;
    const manifest = await original.json();
    // Keep the existing app identity while carrying the icon into an isolated iOS install.
    manifest.id ??= manifest.start_url;
    manifest.start_url = page;
    if (icon !== 'original') {
      manifest.icons = [192, 512].map(size => ({
        src: files['png' + size], sizes: size + 'x' + size, type: 'image/png', purpose: 'any'
      }));
    }
    return reply(request, JSON.stringify(manifest), 'application/manifest+json; charset=utf-8');
  }

  const artwork = appIconAssets[icon] ?? glossyIconAssets[icon];
  if (artwork && path === files.svg) return reply(request, artwork.svg, 'image/svg+xml');
  if (artwork && appIconSizes.some(size => path === files['png' + size])) {
    return reply(request, Uint8Array.from(atob(artwork[file]), char => char.charCodeAt(0)), 'image/png');
  }
  return new Response(null, {status: 404});
}

export function patchAppIconBundle(source) {
  const brand = 'M.jsx("img",{src:"/notes-icon.svg",width:"44",height:"44",alt:""})';
  const settings = 'M.jsx(nq,{})]}),sync:';
  const components = 'function sq({initialSection:';
  if (![brand, settings, components].every(marker => source.includes(marker))) return source;
  return `import {createNotesIconComponents} from "${clientPath}";\n` + source
    .replace(components, 'const {NotesBrandIcon,NotesIconSetting}=createNotesIconComponents(M,Ce);\n' + components)
    .replace(brand, 'M.jsx(NotesBrandIcon,{})')
    .replace(settings, 'M.jsx(NotesIconSetting,{}),M.jsx(nq,{})]}),sync:');
}

export function patchAppIconPrecache(source, bundlePath, stylesPath) {
  const pages = keys.map(key => appIconPrefix + key);
  const files = keys.filter(key => key !== 'original').flatMap(key => {
    const icon = appIconFiles(key);
    return [icon.svg, ...appIconSizes.map(size => icon['png' + size])];
  });
  const entries = [clientPath, ...pages, ...pages.map(page => page + '/manifest.webmanifest'), ...files]
    .map(url => `{url:${JSON.stringify(url.slice(1))},revision:"${revision}"},`).join('');
  const marker = '{url:"' + bundlePath.slice(1) + '",revision:"';
  const styles = '{url:"' + stylesPath.slice(1) + '",revision:"';
  return source.replace(marker, entries + marker + revision + '-').replace(styles, styles + revision + '-');
}

export const appIconStyles = `
.notes-app-icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(74px, 1fr));
  gap: 8px;
  margin: 10px 0;
}
.notes-app-icon-grid button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  padding: 8px 3px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--subtle);
  color: inherit;
  font: inherit;
  font-size: 12px;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
}
.notes-app-icon-grid button[aria-pressed="true"] {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: var(--accent-soft);
}
.notes-app-icon-grid button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.notes-app-icon-grid img { display: block; border-radius: 9px; }
`;
