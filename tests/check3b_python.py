"""Check 3b(iii): independent confirmation of the app's OFF-TRACK habitat km, in Python, without the app's code.

Builds habitat.difference(tracks widened by WIDTH m) with shapely, saves it as GeoJSON, then runs
analysis/route_habitat_check.py on the route with that file as the "habitat" input. Its inside_km must equal
the app's off-track km within 0.05 km.

Usage:
    python check3b_python.py HABITAT TRACKS.geojson ROUTE.gpx [WIDTH_M (default 15)] [OUT.geojson]
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import shapely
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ANALYSIS = os.path.join(HERE, "..", "analysis")
sys.path.insert(0, ANALYSIS)
from route_habitat_check import _TRANSFORMER, read_habitat, to_utm  # noqa: E402


def to_wgs84(geom):
    def project(coords):
        lon, lat = _TRANSFORMER.transform(coords[:, 0], coords[:, 1], direction="INVERSE")
        return np.column_stack([lon, lat])
    return shapely.transform(geom, project)


def main(habitat_path, tracks_path, route_path, width=15.0, out_path=None):
    habitat = unary_union(read_habitat(habitat_path))
    tracks = [to_utm(shape(f["geometry"])) for f in json.load(open(tracks_path, encoding="utf-8"))["features"]
              if f.get("geometry") and f["geometry"]["type"] in ("LineString", "MultiLineString")]
    corridor = unary_union(tracks).buffer(width) if tracks else shapely.Polygon()
    off_track = habitat.difference(corridor)
    out_path = out_path or os.path.join(tempfile.mkdtemp(), "habitat_minus_tracks.geojson")
    json.dump({"type": "FeatureCollection", "features": [
        {"type": "Feature", "id": 1, "properties": {}, "geometry": mapping(to_wgs84(off_track))}]},
        open(out_path, "w", encoding="utf-8"))
    print(f"habitat minus {width:g} m track corridor written to {out_path}", file=sys.stderr)
    script = os.path.join(ANALYSIS, "route_habitat_check.py")
    subprocess.run([sys.executable, "-W", "ignore", script, out_path, route_path], check=True)


if __name__ == "__main__":
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3],
         float(sys.argv[4]) if len(sys.argv) > 4 else 15.0,
         sys.argv[5] if len(sys.argv) > 5 else None)
