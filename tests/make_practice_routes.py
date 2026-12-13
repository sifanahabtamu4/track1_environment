"""Make the six made-up practice routes in tests/routes/ (BUILD_SPEC.md section 9, check 4).

Routes are invented straight lines near Asab, placed against data/asab_habitat.geojson. None is a real drive.
Usage: python make_practice_routes.py
"""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, Point, box, shape

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "analysis"))
from route_habitat_check import _TRANSFORMER, to_utm  # noqa: E402

OUT = os.path.join(HERE, "routes")
os.makedirs(OUT, exist_ok=True)
data = json.load(open(os.path.join(HERE, "..", "data", "asab_habitat.geojson"), encoding="utf-8"))
polys = [to_utm(shape(f["geometry"])) for f in data["features"]]
union = shapely.union_all(polys)
tree = shapely.STRtree(polys)


def ll(x, y):
    lon, lat = _TRANSFORMER.transform(x, y, direction="INVERSE")
    return round(float(lon), 6), round(float(lat), 6)


def gpx(parts, name):
    segs = "\n".join("    <trkseg>\n" + "\n".join(
        f'      <trkpt lat="{lat:.6f}" lon="{lon:.6f}"></trkpt>' for lon, lat in pts) + "\n    </trkseg>" for pts in parts)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Athar tests" '
            'xmlns="http://www.topografix.com/GPX/1/1">\n'
            f"  <metadata><name>{name}</name><desc>Made-up practice route (not a real drive).</desc></metadata>\n"
            f"  <trk><name>{name}</name>\n{segs}\n  </trk>\n</gpx>\n")


def write(name, text):
    with open(os.path.join(OUT, name), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


# 1. Crosses habitat: west-east through the centroid of a large habitat area near 54.52 E, 23.39 N.
cx, cy = to_utm(Point(54.52, 23.39)).coords[0]
cands = sorted((p for p in polys if p.distance(Point(cx, cy)) < 3000), key=lambda p: -p.area)
c = cands[0].representative_point()
pts1 = [ll(c.x - 1500, c.y), ll(c.x + 1500, c.y)]
write("1_crosses_habitat.gpx", gpx([pts1], "Practice 1: crosses habitat"))

# 2. Clean: a 3 km line with no habitat within 1.5 km (searched on a 1 km grid, south of Asab).
x0, y0, x1, y1 = to_utm(box(54.30, 22.95, 54.55, 23.20)).bounds
clean = None
for y in np.arange(y0, y1, 1000):
    for x in np.arange(x0, x1, 1000):
        line = LineString([(x - 1500, y), (x + 1500, y)])
        if not len(tree.query(line.buffer(1500), predicate="intersects")):
            clean = line
            break
    if clean:
        break
write("2_clean.gpx", gpx([[ll(*clean.coords[0]), ll(*clean.coords[1])]], "Practice 2: clean"))

# 3. Edge case: touches the habitat border at one corner. The route comes from the west, touches the
#    westernmost vertex of a habitat area and turns back north-west, so it meets the area at a single point.
#    The vertex coordinates are taken from the data file itself (6 decimals), so the touch is exact.
#    Searched over all areas for one whose approach from the west is clear of every other habitat area.
pts3 = None
for f in sorted(data["features"], key=lambda f: -to_utm(shape(f["geometry"])).area):
    g = f["geometry"]
    ring = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
    west = min(ring, key=lambda c: c[0])
    vx, vy = to_utm(Point(west[0], west[1])).coords[0]
    cand = [ll(vx - 1500, vy - 300), (west[0], west[1]), ll(vx - 1500, vy + 300)]
    # keep the whole route (and 2 km around it) inside the clipped area, away from its cut edges
    if not all(54.28 < lon < 54.57 and 22.90 < lat < 23.50 for lon, lat in cand):
        continue
    line = to_utm(LineString(cand))
    if line.intersection(union).length == 0 and line.distance(union) == 0:
        pts3 = cand
        break
assert pts3, "no clear corner found"
write("3_edge_touch.gpx", gpx([pts3], "Practice 3: touches the habitat border"))

# 4. Two-part GPX: two clean parts; a straight line joining them would cross habitat (the gap is not driven).
part_a = part_b = None
for d in sorted(polys, key=lambda p: -p.area):
    if not (2e5 < d.area < 3e6):
        continue
    bx0, by0, bx1, by1 = d.bounds
    gy = d.representative_point().y
    a = [ll(bx0 - 1300, gy), ll(bx0 - 300, gy)]
    b = [ll(bx1 + 300, gy), ll(bx1 + 1300, gy)]
    if not all(54.28 < lon < 54.57 and 22.90 < lat < 23.50 for lon, lat in a + b):
        continue
    la = LineString([to_utm(Point(*a[0])).coords[0], to_utm(Point(*a[1])).coords[0]])
    lb = LineString([to_utm(Point(*b[0])).coords[0], to_utm(Point(*b[1])).coords[0]])
    if la.intersection(union).length == 0 and lb.intersection(union).length == 0:
        part_a, part_b = a, b
        break
assert part_a, "no place found for route 4"
write("4_two_parts.gpx", gpx([part_a, part_b], "Practice 4: two parts with a gap"))

# 5. KML (Google My Maps style), crossing habitat south-west to north-east near 54.50 E, 23.36 N.
kx, ky = to_utm(Point(54.50, 23.36)).coords[0]
k = sorted((p for p in polys if p.distance(Point(kx, ky)) < 3000), key=lambda p: -p.area)[0].representative_point()
pts5 = [ll(k.x - 1200, k.y - 900), ll(k.x, k.y), ll(k.x + 1200, k.y + 900)]
coords = " ".join(f"{lon:.6f},{lat:.6f},0" for lon, lat in pts5)
write("5_route.kml", '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n'
      "  <Document>\n    <name>Practice 5: KML route</name>\n    <Placemark>\n      <name>Made-up line</name>\n"
      f"      <LineString>\n        <tessellate>1</tessellate>\n        <coordinates>\n          {coords}\n"
      "        </coordinates>\n      </LineString>\n    </Placemark>\n  </Document>\n</kml>\n")

# 6. Broken file: a GPX cut off part-way through its first track point.
full = gpx([pts1], "Practice 6: broken file")
write("6_broken.gpx", full[: full.index("<trkpt") + 18])

print("wrote practice routes to", OUT)
