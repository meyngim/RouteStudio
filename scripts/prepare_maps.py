"""Build compact, browser-local datasets from Natural Earth v5.1.2."""
import json
from pathlib import Path
from subprocess import check_output

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'maps'
SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/'
DETAILED = {'KHM', 'JPN'}


def read_layer(name):
    raw = check_output(['curl', '-fLsS', '--max-time', '90', SOURCE + name + '.geojson'])
    return json.loads(raw)['features']


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')


def open_ring(ring):
    points = []
    for lon, lat in ring:
        point = [round(lon, 5), round(lat, 5)]
        if not points or point != points[-1]:
            points.append(point)
    while len(points) > 1 and points[0] == points[-1]:
        points.pop()
    return points if len(points) >= 3 else []


def polygons_of(geometry):
    if geometry['type'] == 'Polygon':
        return [geometry['coordinates']]
    return geometry['coordinates']


def main():
    folder = ROOT / 'borders'
    folder.mkdir(parents=True, exist_ok=True)
    lower = read_layer('ne_50m_admin_0_countries')
    detailed = {item['properties']['ADM0_A3']: item['geometry']
                for item in read_layer('ne_10m_admin_0_countries')
                if item['properties']['ADM0_A3'] in DETAILED}
    country_index = []
    iso_by_country = {}
    for feature in lower:
        prop = feature['properties']
        code = prop['ADM0_A3']
        iso_by_country[code] = prop['ISO_A2_EH']
        geometry = detailed.get(code, feature['geometry'])
        polygons = []
        bounds = []
        for polygon in polygons_of(geometry):
            rings = [ring for raw in polygon if (ring := open_ring(raw))]
            if not rings:
                continue
            polygons.append(rings)
            lng, lat = zip(*rings[0])
            bounds.append([min(lng), min(lat), max(lng), max(lat)])
        if polygons:
            country_index.append({'code': code, 'bounds': bounds})
            write(folder / (code + '.json'), polygons)
    write(ROOT / 'country-index.json', country_index)

    places = {}
    for item in read_layer('ne_10m_populated_places_simple'):
        prop = item['properties']
        name = prop['name']
        code = prop['adm0_a3']
        if not name or not code or len(code) != 3:
            continue
        if name in ('Phnom Penh', 'Tokyo'):
            continue
        iso = iso_by_country.get(code) or prop['iso_a2'] or ''
        if len(iso) != 2 or not iso.isalpha():
            iso = ''
        key = f'ne-{prop["ne_id"]}'
        places[key] = {
            'id': key, 'name': name, 'country': prop['adm0name'] or prop['sov0name'] or code,
            'code': code, 'iso': iso.lower(), 'longitude': round(prop['longitude'], 5),
            'latitude': round(prop['latitude'], 5), 'rank': max(0, prop['pop_max'] or 0),
        }
    write(ROOT / 'cities.json', sorted(places.values(), key=lambda city: -city.pop('rank')))
    print(f'Prepared {len(places)} cities and {len(country_index)} countries.')


if __name__ == '__main__':
    main()
