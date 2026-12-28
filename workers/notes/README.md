# Gregle Notes webpage importer

The existing app is a built React editor served from the `gregle-notes` Worker's ASSETS binding. It uses Dexie database `gregle-notes` (notes and attachments), Markdown and an authenticated Nextcloud WebDAV proxy. The full Worker source recovered from the deployed version on 3 December 2026 is now tracked here; its previous editor, tag icons, offline revisions and sync patches are retained.

The importer adds an **Add Webpage** item in the library drawer. File import is available only under **Settings → Files → Import .md or .zip**. Preview article, full page, link or shared selected text, add tags, optionally save images, then choose **Save note**. The Markdown preview is editable. URL and iOS shares open a preview. The extension’s **Add to Notes** action saves directly with remembered choices. Manual webpage imports also remember their last format, image choice and tags on this browser.

Notes and attachments are committed together through the app's existing Dexie instance, marked dirty, and picked up by the existing sync engine. Each new clipping starts with `Source:` and the full clickable page URL above its title. Source URL, title, available author/publication date and import timestamp are ordinary Markdown, so they survive exports and WebDAV. Images are regular `attachments/<uuid>-webclip.ext` records, with relative Markdown links. The existing heading-based filename sync names imported notes after their titles.

## iPhone / iPad Shortcut installation

[Download Save to Gregle Notes Shortcut](https://notes.gregle.uk/clipper/save-to-gregle-notes.shortcut), open the downloaded file in **Shortcuts**, review it and add it. The download serves the supplied `.shortcut` file unchanged; it is also tracked in `clipper/shortcuts`. Device installation has not been verified here.

For manual setup in Apple's **Shortcuts** app:

1. Create a shortcut named **Save to Gregle Notes**.
2. Open its details, enable **Show in Share Sheet**, and accept **URLs** and **Safari Web Pages**.
3. Add **Get URLs from Input**, with **Shortcut Input** as input.
4. Add **Get Item from List**, choosing **First Item** from those URLs.
5. Add **URL Encode** for that first URL (encode, not decode).
6. Add **Text**: `https://notes.gregle.uk/#import?url=` followed by the **URL Encoded Text** variable. Keep the variable on the same line.
7. Add **Open URLs** with that Text as input.
8. In Safari, open an HTTPS article, tap **Share → Save to Gregle Notes**. In Notes, choose Article, Full page or Title and link, then Preview and Save note. Images are optional.

The URL stays in a fragment, is removed when Notes receives it, and is not sent in the page request or a query string. Fetching a URL or image requires a connected Nextcloud session in the browser opening Notes. If Safari and your installed PWA use different website storage, connect Nextcloud in Safari too; they will meet through the same synced library. A new tab does not write directly to the PWA's separate local database.

For a selected-text variant, accept **Text** in the share sheet, use **URL Encode** on the selected text, and build `https://notes.gregle.uk/#import?url=<encoded source URL>&text=<encoded selected text>`. Ask for the source URL when the sharing app supplies only text. Keep selected text below 32 KB. This opens Selected text mode. Plain text is retained, with Markdown characters escaped. The URL Shortcut fetches the public article; it does not receive Safari login cookies or bypass paywalls. Use the Chromium clipper for content already accessible in a signed-in desktop tab.

## Chromium extension installation

1. Download and unzip [Gregle Notes Web Clipper](https://notes.gregle.uk/clipper/chromium.zip), or use the repository's `clipper/chromium` directory.
2. Open Chrome's `chrome://extensions`, Edge's `edge://extensions`, or the equivalent extension manager in another Chromium browser.
3. Enable **Developer mode**, choose **Load unpacked**, and select the unzipped directory containing `manifest.json`. To update an existing unpacked installation, replace its entire folder with the new package and click **Reload** on its card in the extensions manager.
4. Pin **Gregle Notes Web Clipper**. Open an HTTPS webpage, optionally select text, click the extension, choose Article / Full page / Selected text / Title and link, tags and optional images, and choose **Add to Notes**. These choices are remembered for next time.
5. Notes opens the saved, editable clipping automatically. There is no second confirmation dialog. If extraction or saving fails, Notes opens a retry dialog with your choices retained. Image download failures are reported while retaining the text.

The extension asks for activeTab, scripting and storage. Its circular notebook toolbar icon is explicitly refreshed on installation and startup, with packaged PNG fallbacks at common display scales. Page capture happens only after a click. Its static content script runs only at `https://notes.gregle.uk/`; it has no all-sites host permission, cookies permission or Nextcloud credentials. Capture preferences live in extension local storage, with no passwords or account credentials. Each Add to Notes action has a unique request ID so a repeated delivery cannot create duplicate local notes. Pending captures live in extension session storage, expire after ten minutes, are consumed once and are removed when the target tab closes. Captured page HTML never goes through the extraction Worker; optional images do. Restricted browser pages, PDFs, HTTP pages, cross-origin frames and pages above the capture limit cannot be clipped as full HTML. Use selected text or a link. Install on desktop Chromium; this package is not a Safari/iOS or Firefox extension and is not published in an extension store.

## Extraction, sanitisation and cost

`gregle-notes` authenticates `/api/import` using its existing encrypted session cookies and same-origin checks. It sends only the requested URL, kind and account username through the IMPORTER service binding. The separate `gregle-notes-import` Worker has no public route, preview URL or workers.dev endpoint, no Nextcloud binding/secret, and a 30/minute per-user rate limiter.

Fetching allows HTTPS DNS names on the default port, rejects URL credentials, IP literals/alternate IP spellings, local/special-use names and all `gregle.uk` hosts. Both A and AAAA DNS responses must contain only allowed public addresses. Every redirect is revalidated; there are at most three. Fetch uses manual redirects, fresh headers (no Cookie/Authorization/Referer), no shared cache, and a 15-second deadline. The fetch Worker alone enables `global_fetch_strictly_public` so same-zone front-door semantics do not affect the DAV Worker. DNS checks are defense in depth, not DNS pinning; Cloudflare's public outbound fetch is the network boundary.

HTML is capped at 1 MiB decompressed, stripped of active document elements by native HTMLRewriter, and returned as no-store JSON. Readability 0.6.0 runs on the device, with DOMPurify before/after article extraction and Turndown/GFM conversion. Imported HTML is never inserted into the editor or preview as HTML. Full page means cleaned page text/structure, not a pixel-identical archive; styles, forms, scripts, embeds, SVG/MathML and interactive widgets are discarded. Tables, lists, headings and links become Markdown. Equations are retained only where represented as readable text. Metadata depends on what the source supplies.

Article extraction retains a page’s featured image and caption when Readability omits them, and normalises common lazy-loaded image sources before sanitisation. Setup and download URLs bypass the app navigation fallback; installation instructions are available in the offline cache. Images default off. Enabled imports try at most six images, at most 2 MiB each and 12 MiB in total, limited to JPEG/PNG/WebP/GIF/AVIF response types. SVG and HTML responses are rejected. Original remote image URLs are removed from the saved Markdown; a failed image becomes its description and produces a visible warning. Optional downloads do not send login cookies, so protected images can fail.

There is no server-side note store, cron, KV, D1, R2, headless browser or AI extraction call. A URL page import uses one app endpoint invocation and one service invocation, with two DNS subrequests plus a source fetch per redirect hop. Each image uses the same pattern. Captured extension HTML, selected text and link-only imports avoid extraction requests unless images are requested. Actual Cloudflare account usage and plan headroom have not been verified. Installed PWA offline caching includes the clipper module; internet is still needed for new URL/image fetches. Browser captures, link and selected-text conversion/save can run offline after the module is cached.

## TextBundle import and export

Under **Settings → Files → TextBundle**, import Markdown TextPacks, ZIP archives containing TextBundles, or an unpacked TextBundle folder. The note menu and note context menu offer **Export TextPack** for a single note. **Export library as TextBundles** in Files downloads a ZIP with one bundle per active note. A selection or export can contain up to 256 MiB and 10,000 files. Imported attachments must each fit the 21 MiB Nextcloud proxy limit. Single TextPacks store info.json and text.markdown at the archive root. The regular Markdown picker also detects TextBundle ZIPs. Import loose Markdown separately from bundles.

Assets are written to the same local attachment store used by Nextcloud sync. Archive operations preserve the file bytes and rewrite relative Markdown attachment links. Export tries the local copy first and requests any missing attachments from Nextcloud. An unavailable attachment prevents an incomplete download. A failed import leaves the existing library intact.

## Folder icons and colours

Tap a folder icon or right-click its row to open the searchable icon picker. Select a colour swatch or choose a custom colour. The icon and colour can be reset separately. Folder names still open the folder. Like tag icons, these settings stay on the device and use the full folder path. They do not change Nextcloud files.

## Library filters and archiving

Todo includes ticked and unticked Markdown checklists. Today uses the local day of the most recent edit, with WebDAV last-modified times on download. Both exclude archived and deleted notes.

Archive and Unarchive are available from Note actions and the note context menu. The Archive view uses the top-level Archive folder, including any notes already stored there. Archiving Work/Plan.md creates Archive/Work/Plan.md and adjusts relative attachment links. The sync queue verifies the new upload before removing the previous file. Existing active destination names are never overwritten.

## Spelling

Settings → Editing → Spell check controls the browser’s underlines and the Notes context menu. Right-click a word for up to three British English suggestions. Option or Alt + right-click opens the native menu. The device dictionary may flag different words. The locked editor and lightweight large-note editor keep spelling disabled.

The PWA precaches /spelling-en-gb.js. A local Web Worker checks only the word under the pointer with nspell and the bundled en-GB dictionary. Run node spelling/build.mjs to regenerate the script and its licence notices. Include spelling/menu.mjs and generated/spelling-source.mjs when uploading the Notes Worker.

## Large notes

On opening a large note (60,000 characters, 800 line breaks, a 12,000-character line, 800 pipe characters or 32 image markers), Notes uses Write mode without live syntax highlighting or spellcheck. Read mode and deleted notes show plain Markdown until a formatted mode is manually selected. The automatic choice leaves the saved default unchanged. Use the mode menu to opt into formatting for that note.

## Build, check and deploy

From `workers/notes`, run `npm ci --ignore-scripts`, `npm run build`, and `npm test`. The lockfile pins dependency versions. Generated browser code and third-party notices are committed so the Worker can be deployed without npm at runtime. Run the repository's existing Site checks too.

Deploy `importer/fetcher.mjs` as `gregle-notes-import` with the configuration in `importer/wrangler.jsonc` (no public endpoint). Then upload `worker.mjs`, `tag-icons.mjs`, `clipper-patch.mjs`, `importer/fetcher.mjs` and the generated source modules to `gregle-notes`, **retaining existing assets and SESSION_KEY**, and add `{type:"service",name:"IMPORTER",service:"gregle-notes-import"}`. Keep the Notes Worker's existing compatibility date/flags, route, ASSETS binding and session key. Never put a session key or app password in source control.

The Notes Worker has no full reproducible ASSETS build in this repository. Upload `worker.mjs` and its imported modules with their relative paths, including `generated/glossy-icons.mjs`, `folder-icons.mjs`, `library-views.mjs`, `themes.mjs`, `performance.mjs`, the app icon modules, `generated/app-icons.mjs`, `textbundle/patch.mjs`, `textbundle/markdown.mjs` and `generated/textbundle-source.mjs`. The Worker patches the editor using function source text, so deploy the original modules to preserve that text. Use Cloudflare's content-only module upload to keep the existing configuration and bindings. Do not run a bare Wrangler deploy of the Notes Worker with a new empty assets directory. The repository workflow runs checks; it does not deploy Notes automatically.

## Locked notes

Use Settings → Privacy & Security or All Notes → Locked to initialise one keyring. Store the recovery key separately. Let the first device finish syncing before using another. On subsequent devices, sync the same Nextcloud folder first. Never initialise two separate keyrings for one folder.

Lock note converts a Markdown note and its local attachments in a single IndexedDB transaction. Shared attachments and pending moves must be resolved first. Encrypted notes have a separate Markdown editor, individual file downloads and no plaintext search index. Explicit downloads leave readable files outside Notes. Regular exports omit the vault. Back up the complete Gregle Locked directory including keyring.gnv. Clearing device data before syncing can permanently discard local changes.

Web Crypto uses AES-256-GCM with random IVs and item-specific additional data. PBKDF2-HMAC-SHA256 (600,000 iterations) with a random salt protects a random data key. Recovery and optional WebAuthn PRF credentials wrap that same key independently. The PRF wrapper stays on the enrolment device. Providers may offer a PIN. Password changes rewrap the data key and invalidate current device unlock settings. They do not revoke old keyring copies or previously disclosed keys.

The sync queue uses conditional writes, verifies encrypted uploads before conditional source deletion, and retains conflicting versions. Historical versions, backups, other clients, remote links and previous plain copies in Bin may still expose original content. File counts, sizes and modification times remain visible. This design depends on the integrity of the application served to the browser. It does not protect against a compromised endpoint or malicious application updates.

Run node vault/build.mjs after changing the client, bump its service worker revision in worker.mjs and run npm test. The client is also included in npm run build.
