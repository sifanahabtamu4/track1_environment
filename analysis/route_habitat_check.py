"""Measure how much of an off-road route runs through EAD Critical Habitat.

Usage:
    python route_habitat_check.py HABITAT ROUTE1.gpx [ROUTE2.kml ...]

HABITAT: EAD habitat layer 147 ("Sand sheets and dunes with shrub /
dwarf shrub cover") from Abu Dhabi Spatial Data Infrastructure open data.
Either one GeoJSON file, or a folder containing the downloaded pages
(each page is a GeoJSON response from MapServer/147/query; duplicates are
removed by feature id).

Routes may be GPX files (tracks or routes, any number of segments) or KML
files (any number of LineStrings). Each segment is measured separately, so
gaps between segments are not counted as driven distance.

Distances are calculated in UTM zone 40N (EPSG:32640).
"""
import json
import os
import sys
import xml.etree.ElementTree as ET

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, MultiLineString, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

_TRANSFORMER = Transformer.from_crs(4326, 32640, always_xy=True)


def to_utm(geom):
    """Project a longitude/latitude geometry to UTM zone 40N (metres)."""
    def project(coords):
        x, y = _TRANSFORMER.transform(coords[:, 0], coords[:, 1])
        return np.column_stack([x, y])
    return shapely.transform(geom, project)


def _local(tag):
    return tag.rsplit("}", 1)[-1]


def read_route(path):
    """Return a list of segments; each segment is a list of (lon, lat)."""
    try:
        root = ET.parse(path).getroot()
    except (ET.ParseError, OSError) as err:
        sys.exit(f"Could not read route file {path}: {err}")
    segments = []
    if path.lower().endswith(".kml"):
        for el in root.iter():
            if _local(el.tag) != "LineString":
                continue
            for child in el:
                if _local(child.tag) == "coordinates" and child.text:
                    pts = [tuple(map(float, c.split(",")[:2])) for c in child.text.split()]
                    segments.append(pts)
    else:
        for el in root.iter():
            if _local(el.tag) not in ("trkseg", "rte"):
                continue
            pts = [(float(p.get("lon")), float(p.get("lat")))
                   for p in el if _local(p.tag) in ("trkpt", "rtept")
                   and p.get("lat") is not None and p.get("lon") is not None]
            segments.append(pts)
    segments = [s for s in segments if len(s) >= 2]
    if not segments:
        sys.exit(f"No route found in {path}: expected a GPX track or route, "
                 "or a KML LineString, with at least two points.")
    return segments


def read_habitat(habitat_path):
    paths = [habitat_path]
    if os.path.isdir(habitat_path):
        paths = [os.path.join(habitat_path, n) for n in sorted(os.listdir(habitat_path))]
    features = {}
    for p in paths:
        if not os.path.isfile(p):
            continue
        try:
            data = json.load(open(p, encoding="utf-8"))
        except (ValueError, UnicodeDecodeError):
            continue
        if not isinstance(data, dict):
            continue
        for f in data.get("features", []):
            features[f.get("id", len(features))] = f
    if not features:
        sys.exit(f"No habitat features found in {habitat_path}")
    shapes = []
    for f in features.values():
        g = shape(f["geometry"])
        if not g.is_valid:
            g = g.buffer(0)
        shapes.append(to_utm(g))
    print(f"Loaded {len(shapes)} habitat areas", file=sys.stderr)
    return shapes


class HabitatIndex:
    """Habitat areas projected once and indexed for fast lookup."""

    def __init__(self, habitat_path):
        self.shapes = read_habitat(habitat_path)
        self.tree = STRtree(self.shapes)

    def near(self, geom):
        idx = self.tree.query(geom)
        return unary_union([self.shapes[i] for i in idx])


def check(index, route_path, radius_m=10000):
    route = to_utm(MultiLineString(read_route(route_path)))
    area = route.buffer(radius_m)
    habitat = index.near(area)
    inside = route.intersection(habitat).length
    return {
        "route": route_path,
        "length_km": round(route.length / 1000, 1),
        "inside_km": round(inside / 1000, 2),
        "inside_pct": round(100 * inside / route.length, 1),
        "inside_or_within_200m_km": round(route.intersection(habitat.buffer(200)).length / 1000, 1),
        "inside_or_within_1km_km": round(route.intersection(habitat.buffer(1000)).length / 1000, 1),
        "habitat_within_10km_km2": round(habitat.intersection(area).area / 1e6),
    }


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    index = HabitatIndex(sys.argv[1])
    for route in sys.argv[2:]:
        print(json.dumps(check(index, route)))
