"""Join GeoMet city identifiers to ECCC Datamart codes by province and exact name."""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import urlopen

CITIES = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items?f=json&limit=1000&properties=identifier,name.en,name.fr,currentConditions.station.value.en'
SITES = 'https://dd.weather.gc.ca/today/citypage_weather/xml/siteList.xml'


def build(cities, sites):
    codes = {(s.findtext('provinceCode').lower(), s.findtext('nameEn')): s.get('code')
             for s in sites.findall('site')}
    rows = {}
    for f in cities['features']:
        p = f['properties']
        key, name = p['identifier'], p['name']['en']
        station = (((p.get('currentConditions') or {}).get('station') or {}).get('value') or {}).get('en')
        rows[key] = [name, *f['geometry']['coordinates'], station, codes.get((key[:2], name))]
    if (len(rows) < 800 or sum(bool(r[-1]) for r in rows.values()) < 800
            or any(link['rel'] == 'next' for link in cities.get('links', []))):
        raise ValueError('Incomplete station directory')
    return rows


if __name__ == '__main__':
    data, sites = json.load(urlopen(CITIES, timeout=45)), ET.parse(urlopen(SITES, timeout=30))
    output = Path(__file__).resolve().parents[1] / 'assets/weather-stations-ca.json'
    output.write_text(json.dumps(build(data, sites), ensure_ascii=False, sort_keys=True,
                                 separators=(',', ':')) + '\n', encoding='utf-8')

    # GeoMet supplies coordinates. Datamart assigns each location to a regional folder.
    aqhi = 'https://api.weather.gc.ca/collections/aqhi-observations-realtime/items?f=json&latest=true&limit=1000'
    base = 'https://dd.weather.gc.ca/today/air_quality/aqhi/'
    regions = {}
    for region in ('atl', 'ont', 'pnr', 'pyr'):
        index = urlopen(base + region + '/observation/realtime/json/', timeout=30).read()
        for code in re.findall(rb'Observation_([A-Z]{5})\.json', index):
            regions[code.decode()] = region
    observations = json.load(urlopen(aqhi, timeout=45))
    air = {f['properties']['location_id']: f['geometry']['coordinates'] for f in observations['features']}
    rows = {k: [regions[k], *v] for k, v in air.items() if k in regions}
    if len(rows) < 100:
        raise ValueError('Incomplete air quality directory')
    output.with_name('weather-aqhi-ca.json').write_text(json.dumps(rows, sort_keys=True, separators=(',', ':')) + '\n')
