# Dictionary app icon

Original dictionary-book vector artwork made for Gregle. It uses the same opaque charcoal (#232323), violet (#9850ff) and warm white (#faf9f6) palette as the Translate app icon. No external imagery or fonts.

`icon.svg` is the scalable master. Rebuild the matching supersampled PNG and ICO assets with `python3 scripts/render_dictionary_icons.py` (Pillow required). Square, opaque source images let iOS apply its own corner mask. The artwork is inset for maskable app icon use.

Exports: 180px Apple touch icon, 192px and 512px web app icons, 32px PNG favicon, and multi-resolution 16/32/48px ICO favicon.

## Literary themes

Clarendon, Reading Room, Burgundy and Midnight have their own closed-book artwork generated for Gregle. The square 512 px icons are the masters for the opaque Apple touch and standard web app exports. The separate maskable versions have extra background around the book for circular and other launcher masks. The compact SVG designs use simplified covers, lettering and ribbons for small tabs. Each is also supplied as 16 and 32 px PNGs and a 16/32/48 px ICO. Automatic follows Reading Room or Midnight according to the device colour scheme.

The themed manifests share the dictionary subdomain’s app ID and scope. Their start URLs provide a theme for a fresh standalone installation. Preferences already saved on the device take precedence.
