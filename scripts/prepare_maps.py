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


def rounded_points(line, precision=5):
    points = []
    for lon, lat in line:
        point = [round(lon, precision), round(lat, precision)]
        if not points or point != points[-1]:
            points.append(point)
    return points


def open_ring(ring, precision=5):
    points = rounded_points(ring, precision)
    while len(points) > 1 and points[0] == points[-1]:
        points.pop()
    return points if len(points) >= 3 else []


def polygons_of(geometry):
    if geometry['type'] == 'Polygon':
        return [geometry['coordinates']]
    return geometry['coordinates']


def write_geography(countries, admin_regions, admin_lines):
    labels = []
    world = {}
    for feature in countries:
        prop = feature['properties']
        code = prop['ADM0_A3']
        if prop['LABEL_X'] is not None and prop['LABEL_Y'] is not None:
            labels.append({
                'id': 'country-' + code, 'name': prop['NAME'], 'kind': 'countries',
                'detail': 'Country', 'longitude': prop['LABEL_X'], 'latitude': prop['LABEL_Y'],
                'priority': prop['LABELRANK'],
            })
        # Reuse the detailed national outlines where available. Three decimal places
        # are sufficient for the current flat map camera ranges.
        path = ROOT / 'borders' / (code + '.json')
        if not path.exists():
            continue
        polygons = json.loads(path.read_text())
        world[code] = []
        for outer_ring, *hole_rings in polygons:
            outer = open_ring(outer_ring, 3)
            if outer:
                holes = [ring for raw in hole_rings if (ring := open_ring(raw, 3))]
                world[code].append([outer, *holes])
    regions = ROOT / 'regions'
    regions.mkdir(exist_ok=True)
    for feature in admin_regions:
        prop = feature['properties']
        if prop['adm0_a3'] not in DETAILED or not prop['name']:
            continue
        kind = prop['type_en'] or 'Region'
        name = prop['name']
        if kind in ('Metropolis', 'Municipality') and name in ('Tokyo', 'Phnom Penh'):
            name += ' ' + kind
        region_id = 'region-' + prop['adm1_code']
        polygons = []
        for outer_ring, *hole_rings in polygons_of(feature['geometry']):
            outer = open_ring(outer_ring)
            if outer:
                polygons.append([outer, *(ring for raw in hole_rings if (ring := open_ring(raw)))])
        if not polygons:
            continue
        write(regions / (region_id + '.json'), polygons)
        labels.append({
            'id': region_id, 'name': name, 'kind': 'regions', 'code': prop['adm0_a3'],
            'detail': kind + ', ' + prop['admin'], 'longitude': prop['longitude'],
            'latitude': prop['latitude'], 'priority': 4.8,
        })
    borders = []
    for feature in admin_lines:
        code = feature['properties']['ADM0_A3']
        if code not in DETAILED:
            continue
        geometry = feature['geometry']
        lines = [geometry['coordinates']] if geometry['type'] == 'LineString' else geometry['coordinates']
        borders.extend({'code': code, 'points': line} for raw in lines if len(line := rounded_points(raw, 4)) > 1)
    write(ROOT / 'geography.json', {'labels': labels, 'borders': borders})
    write(ROOT / 'flat-world.json', world)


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
    write_geography(
        lower, read_layer('ne_10m_admin_1_states_provinces'), read_layer('ne_10m_admin_1_states_provinces_lines'),
    )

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
