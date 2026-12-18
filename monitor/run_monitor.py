"""Athar satellite flags (features 9 and 10), run automatically.

Does the same work as vegetation_change.js and track_change.js (Earth Engine Code Editor), then writes the
results straight into monitor_data.json next to index.html, so the app shows the latest flags.

Runs from the GitHub workflow .github/workflows/satellite-flags.yml, or by hand:
    pip install earthengine-api
    set EE_PROJECT=analog-period-474910-r4
    python monitor/run_monitor.py          (opens a browser sign-in the first time)

Settings come from environment variables:
    EE_PROJECT  Google Cloud project registered for Earth Engine (required)
    EE_KEY      service-account key (JSON text); if missing, your own sign-in is used
    HAB_ASSET   habitat table asset (default: projects/<EE_PROJECT>/assets/habitat_asab)
    OUT         output file (default: monitor_data.json in the app folder)

Every flag is a place to check on the ground, never confirmed damage.
If anything fails, the old monitor_data.json is left as it was.
"""
import datetime as dt
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import ee

PROJECT = os.environ.get('EE_PROJECT', '').strip()
HAB_ASSET = os.environ.get('HAB_ASSET') or f'projects/{PROJECT}/assets/habitat_asab'
OUT = os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'monitor_data.json')
OUT_PATCHES = os.path.join(os.path.dirname(os.path.abspath(OUT)), 'monitor_patches.json')  # loaded by the app only when a route needs it

FIRST = 2019            # first year of the vegetation trend
MONTHS = (2, 4)         # February to April each year
SD_FLAG = 1.5           # vegetation flag: trend this many standard deviations from the typical patch
RING_M = 250            # 'is it still greener than the sand around it': compare with non-habitat ground within this distance
CONTRAST = 0.01         # NDVI above the surrounding sand that counts as a plant signal (sparse shrubs give small differences)
EDGE = 0.012            # track edges: strength threshold
MIN_PIXELS = 8          # track edges: at least ~80 m long
MAX_SLOPE = 12          # track edges: ignore steeper ground (dune faces)
MAX_POINTS = 600        # keep the longest track flags only, so the app file stays small
TILE_DEG = 0.1          # track search runs in tiles of about 10 x 11 km, so no request hits the time limit
MAX_IMAGES = 12         # clearest images per season used for the track search
# Track search is off by default: checked on 18 Dec 2026 against 2026 Airbus imagery, the flags followed dune ripples
# and sabkha texture, not vehicle tracks. 10 m images are too coarse here. Set TRACKS=1 to run it anyway (for research).
TRACKS = os.environ.get('TRACKS') == '1'


def init():
    if not PROJECT:
        sys.exit('Set EE_PROJECT to your Earth Engine Cloud project ID.')
    key = os.environ.get('EE_KEY')
    if key:
        email = json.loads(key)['client_email']
        print(f'Signing in to Earth Engine as {email} (project {PROJECT})')
        ee.Initialize(ee.ServiceAccountCredentials(email, key_data=key), project=PROJECT)
    else:
        ee.Authenticate()
        ee.Initialize(project=PROJECT)


def seasons(today):
    # latest year whose February-April has ended (from May), and latest October-March that has ended (from April)
    last = today.year if today.month >= 5 else today.year - 1
    y = today.year if today.month >= 4 else today.year - 1
    return last, ('2019-10-01', '2020-03-31'), (f'{y - 1}-10-01', f'{y}-03-31')


def s2(region):
    return ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED').filterBounds(region)


def clear(img):
    scl = img.select('SCL')
    return scl.eq(4).Or(scl.eq(5)).Or(scl.eq(7))


def vegetation(hab, region, last):
    def year_image(y):
        y = ee.Number(y)
        ndvi = (s2(region)
                .filter(ee.Filter.calendarRange(y, y, 'year'))
                .filter(ee.Filter.calendarRange(MONTHS[0], MONTHS[1], 'month'))
                .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 30))
                .map(lambda img: img.normalizedDifference(['B8', 'B4']).rename('ndvi').updateMask(clear(img)))
                .median())
        return ee.Image.constant(y).float().rename('year').addBands(ndvi).set('year', y)

    years = ee.ImageCollection.fromImages(ee.List.sequence(FIRST, last).map(year_image))
    trend = years.select(['year', 'ndvi']).reduce(ee.Reducer.linearFit()).select('scale').rename('slope')
    early = years.filter(ee.Filter.inList('year', [FIRST, FIRST + 1])).select('ndvi').mean().rename('ndvi_early')
    late = years.filter(ee.Filter.inList('year', [last - 1, last])).select('ndvi').mean().rename('ndvi_late')
    # Plant signal now: NDVI of the patch (latest two seasons) minus the NDVI of non-habitat ground within RING_M around it.
    # Done as one image band so everything is measured in a single pass: a patch still greener than the sand next to it
    # most likely still has plant cover, which checks the 2011-13 map.
    nonhab = ee.Image(0).paint(hab, 1).eq(0)
    # sum and count of clear non-habitat pixels around each pixel, at 30 m so the neighbourhood stays small and fast
    valid = nonhab.And(late.mask().gt(0)).unmask(0)
    k = ee.Kernel.circle(radius=RING_M, units='meters')
    ssum = late.unmask(0).multiply(valid).reduceNeighborhood(ee.Reducer.sum(), k).reproject(crs='EPSG:32640', scale=30)
    scnt = valid.reduceNeighborhood(ee.Reducer.sum(), k).reproject(crs='EPSG:32640', scale=30)
    sand = ssum.divide(scnt).updateMask(scnt.gt(0))
    contrast_img = late.subtract(sand).rename('contrast')
    stats = (trend.addBands(early).addBands(late).addBands(contrast_img)
             .reduceRegions(collection=hab, reducer=ee.Reducer.mean(), scale=10, tileScale=8)
             .filter(ee.Filter.notNull(['slope', 'ndvi_early', 'ndvi_late'])))
    med = ee.Number(stats.aggregate_array('slope').reduce(ee.Reducer.median()))
    sd = ee.Number(stats.aggregate_array('slope').reduce(ee.Reducer.stdDev()))

    def label(f):
        rel = ee.Number(f.get('slope')).subtract(med)
        status = ee.Algorithms.If(rel.lt(sd.multiply(-SD_FLAG)), 'decline',
                                  ee.Algorithms.If(rel.gt(sd.multiply(SD_FLAG)), 'recovery', 'stable'))
        return f.set({'rel_slope': rel, 'status': status})

    # one request for everything; flagged patches and counts are taken from it here
    every = (stats.map(label).map(lambda f: f.simplify(15))
             .select(['status', 'contrast', 'ndvi_early', 'ndvi_late', 'slope', 'SUBTYPE'])
             .getInfo())['features']
    counts = {}
    for f in every:
        counts[f['properties']['status']] = counts.get(f['properties']['status'], 0) + 1
    for f in every:
        f['geometry'] = polygonal(f['geometry']) if f.get('geometry') else None
    every = [f for f in every if f['geometry']]
    flagged = [f for f in every if f['properties']['status'] in ('decline', 'recovery')]
    return counts, flagged, [f for f in every if f['properties'].get('contrast') is not None]


def tracks_tile(hab, tile, before, after):
    habitat = ee.Image(0).paint(hab, 1).clip(tile)

    def brightness(dates):
        return (s2(tile).filterDate(dates[0], dates[1])
                .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
                .sort('CLOUDY_PIXEL_PERCENTAGE').limit(MAX_IMAGES)
                .map(lambda img: img.select(['B2', 'B3', 'B4', 'B8']).divide(10000)
                     .reduce(ee.Reducer.mean()).rename('b').updateMask(clear(img)))
                .median())

    def edges(img):
        return ee.Algorithms.CannyEdgeDetector(image=img, threshold=EDGE, sigma=1).gt(0)

    old = edges(brightness(before)).focal_max(radius=2, units='pixels')
    flat = ee.Terrain.slope(ee.Image('USGS/SRTMGL1_003')).lt(MAX_SLOPE)
    new = edges(brightness(after)).And(old.Not()).And(flat).And(habitat.eq(1)).selfMask()
    long_enough = new.updateMask(new.connectedPixelCount(100, True).gte(MIN_PIXELS)).toInt()
    pts = (long_enough.addBands(long_enough)
           .reduceToVectors(reducer=ee.Reducer.count(), geometry=tile, scale=10, geometryType='centroid',
                            eightConnected=True, labelProperty='flag', maxPixels=1e9, tileScale=4)
           .filter(ee.Filter.gte('count', MIN_PIXELS))
           .getInfo())
    return pts['features']


def tracks(hab, before, after):
    """Returns (points, tiles done, tiles in total). Tiles without habitat are skipped; a failed tile is retried once."""
    ring = hab.geometry().bounds().coordinates().get(0).getInfo()
    x0, x1 = min(p[0] for p in ring), max(p[0] for p in ring)
    y0, y1 = min(p[1] for p in ring), max(p[1] for p in ring)
    tiles, x = [], x0
    while x < x1:
        y = y0
        while y < y1:
            tiles.append(ee.Geometry.Rectangle([x, y, min(x + TILE_DEG, x1), min(y + TILE_DEG, y1)]))
            y += TILE_DEG
        x += TILE_DEG
    with_hab = [t for t in tiles if hab.filterBounds(t).size().getInfo() > 0]

    def one(t):
        for attempt in (1, 2):
            try:
                return tracks_tile(hab, t, before, after)
            except Exception as e:  # time-outs or service errors: try once more, then skip this tile
                err = e
        print('  tile skipped:', str(err)[:120])
        return None

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(one, with_hab))
    pts = [p for r in results if r for p in r]
    pts.sort(key=lambda f: -f['properties']['count'])
    return pts[:MAX_POINTS], sum(r is not None for r in results), len(with_hab)


def polygonal(g):
    """Polygon or MultiPolygon for the app; simplifying can turn a patch into a GeometryCollection, keep its polygon parts."""
    if g['type'] in ('Polygon', 'MultiPolygon'):
        return g
    parts = []
    for x in g.get('geometries', []):
        if x['type'] == 'Polygon':
            parts.append(x['coordinates'])
        elif x['type'] == 'MultiPolygon':
            parts.extend(x['coordinates'])
    return {'type': 'MultiPolygon', 'coordinates': parts} if parts else None


def rnd(c, n=5):
    return [rnd(x, n) for x in c] if isinstance(c[0], list) else [round(c[0], n), round(c[1], n)]


def main():
    init()
    today = dt.date.today()
    last, before, after = seasons(today)
    hab = ee.FeatureCollection(HAB_ASSET)
    region = hab.geometry().bounds().buffer(2000)
    print(f'Vegetation {FIRST}-{last} (months {MONTHS[0]}-{MONTHS[1]}); tracks {before} -> {after}')

    counts, veg, every = vegetation(hab, region, last)
    print('Patches by status:', counts)
    sig = sum(1 for f in every if f['properties']['contrast'] > CONTRAST)
    print(f'Plant signal (greener than surrounding sand by > {CONTRAST}): {sig} of {len(every)} patches')
    try:
        if not TRACKS:
            raise RuntimeError('track search is off (TRACKS=1 to run it)')
        trk, done, total = tracks(hab, before, after)
    except Exception as e:  # keep the vegetation results even if the track search fails as a whole
        print('Track search failed:', str(e)[:200])
        trk, done, total = [], 0, 0
    print(f'Possible new tracks: {len(trk)} (tiles searched {done} of {total})')

    data = {
        'made': today.isoformat(), 'veg_years': f'{FIRST}-{last}', 'track_seasons': [list(before), list(after)], 'track_tiles': [done, total], 'counts': counts,
        **({} if TRACKS else {'track_note': 'Track search turned off: checked against 2026 imagery, 10 m images pick up dune ripples, not tracks.'}),
        'veg': [{'type': 'Feature', 'geometry': {'type': f['geometry']['type'], 'coordinates': rnd(f['geometry']['coordinates'])},
                 'properties': {'status': f['properties']['status'], 'early': round(f['properties']['ndvi_early'], 3),
                                'late': round(f['properties']['ndvi_late'], 3), 'slope': round(f['properties']['slope'], 5),
                                'years': f'{FIRST}-{last}', 'sub': f['properties'].get('SUBTYPE')}} for f in veg],
        'tracks': [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': rnd(f['geometry']['coordinates'])},
                    'properties': {'len': f['properties']['count'] * 10, 'before': '/'.join(before), 'after': '/'.join(after)}} for f in trk],
    }
    data['patches_file'] = os.path.basename(OUT_PATCHES)
    patches = {'ring_m': RING_M, 'contrast_min': CONTRAST, 'season': f'{last - 1}-{last}, months {MONTHS[0]}-{MONTHS[1]}',
                    'features': [{'type': 'Feature', 'geometry': {'type': f['geometry']['type'], 'coordinates': rnd(f['geometry']['coordinates'], 4)},
                                  'properties': {'s': {'decline': 'd', 'recovery': 'r'}.get(f['properties']['status'], 's'), 'c': round(f['properties']['contrast'], 4)}} for f in every]}
    with open(OUT_PATCHES + '.tmp', 'w', encoding='utf-8') as fh:
        json.dump(patches, fh, ensure_ascii=False, separators=(',', ':'))
    os.replace(OUT_PATCHES + '.tmp', OUT_PATCHES)
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, OUT)   # only replaces the old file once the new one is complete
    print(f'Wrote {os.path.normpath(OUT)}: {len(data["veg"])} flagged patches, {len(data["tracks"])} track flags')


if __name__ == '__main__':
    main()
