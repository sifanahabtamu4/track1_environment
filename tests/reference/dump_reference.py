"""Record what the Python reference engine (analysis/detour_suggest.py) does, stretch by stretch,
so the browser engine can be compared with it (BUILD_SPEC.md section 9, check 2).

Usage:
    python dump_reference.py HABITAT ROUTE.gpx OUTPUT.json

It does not re-implement anything: it wraps detour_suggest's own functions and records their
inputs and outputs (section line, grid origin and size, A* path, simplified detour).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "analysis"))

import detour_suggest as ds  # noqa: E402
from route_habitat_check import HabitatIndex  # noqa: E402

records = []
_orig_astar = ds.astar
_orig_detour = ds.detour


def astar_recorder(cost, start, goal):
    path = _orig_astar(cost, start, goal)
    records[-1].update(grid_shape=list(cost.shape), start_cell=list(start), goal_cell=list(goal),
                       habitat_cells=int((cost == ds.HABITAT_COST).sum()),
                       blocked_cells=int((~(cost < float("inf"))).sum()),
                       path=[list(map(int, p)) for p in path] if path else None)
    return path


def detour_recorder(section, habitat):
    x0, y0, x1, y1 = section.buffer(ds.CORRIDOR).bounds
    records.append({"section": [list(c) for c in section.coords], "bounds": [x0, y0, x1, y1],
                    "section_length": section.length,
                    "inside_before": section.intersection(habitat).length})
    d = _orig_detour(section, habitat)
    if d is not None:
        records[-1].update(detour=[list(c) for c in d.coords], detour_length=d.length,
                           inside_after=d.intersection(habitat).length)
    return d


ds.astar = astar_recorder
ds.detour = detour_recorder

if __name__ == "__main__":
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    index = HabitatIndex(sys.argv[1])
    summary, results, revised = ds.suggest(index, sys.argv[2])
    for rec, res in zip(records, results):
        rec["result"] = res
    out = {"summary": summary, "stretches": records,
           "revised_length": revised.length,
           "settings": {k: getattr(ds, k) for k in ("CELL", "CORRIDOR", "MAX_EXTRA", "MERGE_GAP", "MARGIN", "HABITAT_COST")}}
    with open(sys.argv[3], "w", encoding="utf-8") as fh:
        json.dump(out, fh)
    print(json.dumps(summary))
