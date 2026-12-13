"""Cut EAD Critical Habitat (layer 147) down to the Asab demo area for the Athar web app.

Usage:
    python prepare_asab_habitat.py HABITAT_FOLDER OUTPUT.geojson [TOLERANCE_M, default 0]

Steps (BUILD_SPEC.md section 4):
1. Load every downloaded page and remove duplicates by feature id
   (the same rule as route_habitat_check.py).
2. Cut to the Asab demo area: 54.25-54.60 E, 22.87-23.53 N.
3. Simplify in UTM zone 40N metres (default 0 m = no simplification; see DECISIONS.md:
   5 m, 2 m and 1 m changed the reference detour result), keeping shapes valid.
4. Save as GeoJSON in WGS84 with 6 decimal places, with the EAD credit.

Check afterwards that route_habitat_check.py gives the same inside_km
(within 0.02 km) for the full folder and for the output file.
"""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import box, mapping, shape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from route_habitat_check import _TRANSFORMER, to_utm  # noqa: E402

BBOX = (54.25, 22.87, 54.60, 23.53)  # lon_min, lat_min, lon_max, lat_max
CREDIT = ("Critical Habitat data: Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline "
          "Habitat Mapping project, via Abu Dhabi Spatial Data Infrastructure (layer 147). "
          "Based on 2011–2013 imagery.")


def to_wgs84(geom):
    def project(coords):
        lon, lat = _TRANSFORMER.transform(coords[:, 0], coords[:, 1], direction="INVERSE")
        return np.column_stack([lon, lat])
    return shapely.transform(geom, project)


def load_features(folder):
    paths = [os.path.join(folder, n) for n in sorted(os.listdir(folder))] if os.path.isdir(folder) else [folder]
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
    return features


def rounded_mapping(geom):
    """GeoJSON mapping with coordinates rounded to 6 decimal places (about 0.1 m)."""
    def rnd(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], 6), round(c[1], 6)]
        return [rnd(x) for x in c]
    m = mapping(geom)
    return {"type": m["type"], "coordinates": rnd(m["coordinates"])}


def polygons_only(geom):
    """Keep only polygon parts (clipping can leave lines or points on the box edge)."""
    if geom.is_empty:
        return None
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    parts = [g for g in getattr(geom, "geoms", []) if g.geom_type in ("Polygon", "MultiPolygon")]
    return shapely.union_all(parts) if parts else None


def main(folder, out_path, tolerance=0.0):
    features = load_features(folder)
    area = box(*BBOX)
    out, n_fixed = [], 0
    for fid, f in features.items():
        g = shape(f["geometry"])
        if not g.is_valid:
            g = g.buffer(0)
        if not g.intersects(area):
            continue
        g = polygons_only(g.intersection(area))
        if g is None:
            continue
        g = to_utm(g).simplify(tolerance, preserve_topology=True)
        g = to_wgs84(g)
        g = shapely.set_precision(g, 1e-6)  # snap to 6 decimal places, keeping the shape valid
        g = polygons_only(g)
        if g is None:
            continue
        geom = rounded_mapping(g)
        if not shape(geom).is_valid:
            g = polygons_only(shapely.make_valid(shape(geom)))
            if g is None:
                continue
            geom = rounded_mapping(g)
            n_fixed += 1
        props = f.get("properties", {})
        out.append({"type": "Feature", "id": fid,
                    "properties": {"subtype": props.get("HABITATSUBTYPE")},
                    "geometry": geom})
    collection = {"type": "FeatureCollection", "name": "EAD Critical Habitat (layer 147), Asab demo area",
                  "attribution": CREDIT, "bbox_wgs84": list(BBOX),
                  "simplification_m": tolerance, "features": out}
    text = json.dumps(collection, separators=(",", ":"), ensure_ascii=False)
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(text)
    invalid = sum(not shape(f["geometry"]).is_valid for f in out)
    print(json.dumps({"features_loaded": len(features), "features_written": len(out),
                      "made_valid_after_rounding": n_fixed, "invalid_in_output": invalid,
                      "size_bytes": os.path.getsize(out_path)}))


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 0.0)
