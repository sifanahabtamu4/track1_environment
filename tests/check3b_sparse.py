"""Check 3b(vi), independent of the app's code: GPS point spacing of a route, measured in UTM zone 40N with
pyproj and numpy, reading the file with analysis/route_habitat_check.py's own reader.

Usage:
    python check3b_sparse.py ROUTE.gpx
Expected on the Asab to Hameem GPX: median about 158 m (the app must report 158 +- 5 m), so the sparse GPS
warning (median over 50 m) appears.
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "analysis"))
from route_habitat_check import _TRANSFORMER, read_route  # noqa: E402

gaps = []
points = 0
for seg in read_route(sys.argv[1]):
    a = np.array(seg)
    x, y = _TRANSFORMER.transform(a[:, 0], a[:, 1])
    gaps.extend(np.hypot(np.diff(x), np.diff(y)))
    points += len(seg)
gaps = np.array(gaps)
median = float(np.median(gaps))
print(json.dumps({"points": points, "spacing_median_m": round(median, 1),
                  "spacing_p90_m": round(float(np.percentile(gaps, 90)), 1),
                  "spacing_max_m": round(float(gaps.max()), 1), "sparse_warning": median > 50}))
