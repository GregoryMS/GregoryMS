#!/usr/bin/env python3
"""Regenerate the shared, JavaScript-independent Gregle app launcher."""
from pathlib import Path
import argparse
import json
from urllib.parse import urlsplit, urlunsplit
import re

ROOT = Path(__file__).resolve().parents[1]
PAGES = json.loads((ROOT / 'assets/site-routes.json').read_text())

def canonical(href):
    parsed = urlsplit(href)
    if parsed.netloc and parsed.netloc not in ('gregle.uk', 'www.gregle.uk'):
        return href
    page = parsed.path.lstrip('/') or 'index.html'
    return urlunsplit(('https', PAGES[page], '/', parsed.query, parsed.fragment)) if page in PAGES else href

APPS = [
    ('Gregle', '/', 'favicons/favicon.svg'),
    ('Maps', '/maps.html', 'assets/maps-app/icon.svg'),
    ('Weather', '/weather.html', 'assets/weather-app/icon-192.png'),
    ('Sports', '/sports.html', 'assets/sports-app/icon-192.png?v=20261029-football-v2'),
    ('Astronomy', '/astro.html', 'assets/astro-app/icon-192.png'),
    ('Finance', '/finance.html', 'assets/finance-app/icon-192.png'),
    ('News', '/news.html', 'assets/news-app/icon-192.png'),
    ('Cloud', 'https://cloud.gregle.uk', 'assets/cloud-app/icon.svg'),
    ('Notes', 'https://notes.gregle.uk/', 'assets/notes-app/icon.svg?v=20261121-notes'),
    ('Calendar', 'https://cloud.gregle.uk/apps/calendar/', 'assets/calendar-app/icon.svg'),
    ('Earthquakes', '/earthquakes.html', 'assets/earthquakes-app/icon-192.png'),
    ('Satellites', 'https://satellites.gregle.uk/', 'assets/satellites-app/icon.svg'),
    ('Radio', '/radio.html', 'assets/radio-app/icon-192.png?v=20261111-retro-radio'),
    ('Recipes', 'https://recipes.gregle.uk/', 'recipes/icon-192.png?v=pot2'),
    ('Dictionary', '/dictionary.html', 'assets/dictionary-app/icon-192.png'),
    ('Translate', '/translate.html', 'assets/translate-app/icon-192.png'),
    ('Calculator', '/calc.html', 'assets/calc-app/icon-192.png'),
    ('Docs', 'https://cloud.gregle.uk/apps/files/files', 'assets/docs-app/icon.svg'),
    ('More', '/links.html', 'assets/tools-app.svg'),
]
EXTRAS = [
    ('Portal', 'https://portal.gregle.uk'), ('The Times', 'https://www.thetimes.com'),
    ('Apple Maps', 'https://maps.apple.com'), ('Dictionary', '/dictionary.html'),
    ('Music', 'https://music.apple.com'),
    ('iCloud', 'https://icloud.com'), ('SpaceWeather', 'https://spaceweather.com'),
    ('Hacker News', 'https://news.ycombinator.com'), ('xkcd', 'https://xkcd.com'),
    ('Contact', 'https://gsuth.net'),
]
MAP_EXTRAS = [
    ('OpenStreetMap', 'https://www.openstreetmap.org/'),
    ('Google Maps', 'https://www.google.com/maps'),
    ('Apple Maps', 'https://maps.apple.com'),
    ('TomTom Planner', 'https://plan.tomtom.com/en/'),
    ('MarineTraffic', 'https://www.marinetraffic.com/'),
    ('ADS-B Exchange', 'https://globe.adsbexchange.com/'),
    ('PlugShare', 'https://www.plugshare.com/'),
    ('Google Earth Web', 'https://earth.google.com/web/'),
]
PATTERN = r'<!-- Gregle app menu -->.*?<!-- /Gregle app menu -->'

def menu(page):
    circles = ''.join(f'<circle cx="{x}" cy="{y}" r="1.8"/>' for y in (5, 12, 19) for x in (5, 12, 19))
    current_id = 'https://recipes.gregle.uk/' if page == 'recipes/index.html' else ('/' if page == 'index.html' else '/' + page)
    links = []
    for label, href, icon in APPS:
        current = ' aria-current="page"' if href == current_id else ''
        app_id = {'Docs': 'docs', 'Calendar': 'calendar'}.get(label, href)
        identity = f' data-gregle-app-id="{app_id}"'
        href = canonical(href)
        links.append(f'<a class="gregle-app" href="{href}"{current}{identity}><img src="/{icon}" width="44" height="44" alt="" loading="lazy" decoding="async"><span>{label}</span></a>')
    extras = ''
    extra_links = EXTRAS if page == 'index.html' else MAP_EXTRAS if page == 'maps.html' else [('FotMob News', 'https://www.fotmob.com/news'), ('BBC Sport', 'https://www.bbc.co.uk/sport/my')] if page == 'sports.html' else []
    if extra_links:
        extras = '<section class="gregle-menu-more" aria-label="More links"><h3>More links</h3><div>' + ''.join(f'<a href="{canonical(href)}" rel="noreferrer">{label}</a>' for label, href in extra_links) + '</div></section>'
    # Weather and Earthquakes move their switch between this slot and mobile Settings.
    prefix = {'weather.html': 'weather', 'earthquakes.html': 'quake'}.get(page)
    theme_switch = f'<div class="{prefix}-menu-theme" id="{prefix}MenuThemeHome" hidden><span>Dark mode</span></div>' if prefix else '<button class="gregle-theme-switch" id="themeToggle" type="button" role="switch" aria-label="Dark mode" aria-checked="false" title="Dark mode"></button>' 
    home_link = ''
    if page == 'dictionary.html':
        home_link = (
            '<a class="gregle-home-link" href="https://gregle.uk/" aria-label="Gregle home" title="Gregle home">'
            '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'
            '<path d="m2 10 10-8 10 8M4.5 8.5V20a1 1 0 0 0 1 1H10v-7h4v7h4.5a1 1 0 0 0 1-1V8.5"/></svg></a>'
        )
    if page == 'index.html':
        theme_switch += (
            '<button type="button" id="homeSettingsButton" aria-label="Settings" title="Settings" aria-haspopup="dialog" aria-controls="homeSettings">'
            '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">'
            '<path d="M2 7h3m6 0h11M2 17h11m6 0h3"/><circle cx="8" cy="7" r="3"/><circle cx="16" cy="17" r="3"/></svg></button>'
        )
    return '\n'.join([
        '<!-- Gregle app menu -->',
        '<details class="gregle-app-menu" id="gregleAppMenu" data-gregle-menu>',
        f'<summary class="gregle-menu-toggle" aria-label="Gregle apps" aria-controls="gregleMenuPanel" aria-expanded="false" title="Gregle apps"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">{circles}</svg></summary>',
        f'<nav class="gregle-menu-panel" id="gregleMenuPanel" aria-label="Gregle apps"><div class="gregle-menu-heading"><h2>Gregle apps</h2>{home_link}{theme_switch}</div>',
        '<p class="gregle-menu-sr-only" id="gregleAppHelp">Drag apps to rearrange them. On a touch screen, hold an app before dragging. With an app focused, use Alt and the arrow keys to move it.</p>',
        '<div class="gregle-app-grid" aria-describedby="gregleAppHelp">' + '\n'.join(links) + '</div>',
        '<div class="gregle-menu-sr-only" role="status" aria-live="polite" data-gregle-app-status></div>',
        extras + '</nav></details>',
        '<!-- /Gregle app menu -->',
    ])

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    outdated = []
    for path in [*sorted(ROOT.glob('*.html')), ROOT / 'recipes/index.html']:
        if path.name == 'environment-canada.html':
            continue  # This URL immediately redirects to weather.html.
        source = path.read_text()
        if not re.search(PATTERN, source, re.S):
            outdated.append(path.name)
            continue
        updated = re.sub(PATTERN, lambda _: menu(path.relative_to(ROOT).as_posix()), source, flags=re.S)
        if updated != source:
            outdated.append(path.name)
            if not args.check:
                path.write_text(updated)
    if args.check and outdated:
        raise SystemExit('Menus need regeneration: ' + ', '.join(outdated))

if __name__ == '__main__':
    main()



