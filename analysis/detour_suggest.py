"""Suggest detours around EAD Critical Habitat for an off-road route.

Usage:
    python detour_suggest.py HABITAT ROUTE.gpx [OUTPUT.gpx]

Method:
1. Find the stretches of the route that run inside habitat. Stretches less
   than 500 m apart are treated as one.
2. For each stretch, take the route from 150 m before it to 150 m after it.
3. Lay a 25 m grid over a corridor 1 km either side of that section.
   Cells inside habitat cost 30 times more to cross than open sand; cells
   outside the corridor are blocked.
4. Find the cheapest path through the grid (A* search). The path avoids
   habitat where it can, and crosses as little as possible where it cannot.
5. Keep the detour only if it reduces distance inside habitat and adds no
   more than 2 km. Otherwise report "No safe detour found".

Terrain, slope, fences and access are not checked here: every detour must be
reviewed by the convoy leader before use.
"""
import heapq
import json
import math
import os
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, MultiLineString
from shapely.ops import substring, unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from route_habitat_check import HabitatIndex, read_route, to_utm, _TRANSFORMER

CELL = 25            # grid cell size, metres
CORRIDOR = 1000      # detours stay within this distance of the route, metres
MAX_EXTRA = 2000     # maximum extra distance per detour, metres
MERGE_GAP = 500      # crossings closer than this are treated as one stretch
MARGIN = 150         # start and end each detour this far outside the habitat
HABITAT_COST = 30    # cost of crossing one habitat cell relative to open sand


def crossing_stretches(route, habitat):
    """Return (start, end) distances along the route of each habitat stretch."""
    parts = route.intersection(habitat)
    spans = []
    for g in getattr(parts, "geoms", [parts]):
        if g.is_empty or g.length == 0:
            continue
        a, b = route.project(shapely.Point(g.coords[0])), route.project(shapely.Point(g.coords[-1]))
        spans.append((min(a, b), max(a, b)))
    spans.sort()
    merged = []
    for s, e in spans:
        if merged and s - merged[-1][1] < MERGE_GAP:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return merged


def astar(cost, start, goal):
    rows, cols = cost.shape
    steps = [(-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1),
             (-1, -1, math.sqrt(2)), (-1, 1, math.sqrt(2)), (1, -1, math.sqrt(2)), (1, 1, math.sqrt(2))]
    best = {start: 0.0}
    came = {}
    queue = [(0.0, start)]
    while queue:
        _, cur = heapq.heappop(queue)
        if cur == goal:
            path = [cur]
            while cur in came:
                cur = came[cur]
                path.append(cur)
            return path[::-1]
        r, c = cur
        for dr, dc, d in steps:
            nr, nc = r + dr, c + dc
            if not (0 <= nr < rows and 0 <= nc < cols) or not np.isfinite(cost[nr, nc]):
                continue
            g = best[cur] + d * (cost[r, c] + cost[nr, nc]) / 2
            if g < best.get((nr, nc), math.inf):
                best[(nr, nc)] = g
                came[(nr, nc)] = cur
                heapq.heappush(queue, (g + math.hypot(goal[0] - nr, goal[1] - nc), (nr, nc)))
    return None


def detour(section, habitat):
    corridor = section.buffer(CORRIDOR)
    x0, y0, x1, y1 = corridor.bounds
    xs = np.arange(x0, x1, CELL) + CELL / 2
    ys = np.arange(y0, y1, CELL) + CELL / 2
    gx, gy = np.meshgrid(xs, ys)
    cost = np.ones(gx.shape)
    cost[shapely.contains_xy(habitat, gx, gy)] = HABITAT_COST
    cost[~shapely.contains_xy(corridor, gx, gy)] = np.inf
    cell = lambda p: (int((p[1] - y0) // CELL), int((p[0] - x0) // CELL))
    path = astar(cost, cell(section.coords[0]), cell(section.coords[-1]))
    if not path:
        return None
    pts = [section.coords[0]] + [(xs[c], ys[r]) for r, c in path[1:-1]] + [section.coords[-1]]
    return LineString(pts).simplify(CELL)


def suggest(index, route_path):
    segments = read_route(route_path)
    route = to_utm(LineString([p for seg in segments for p in seg]))
    habitat = index.near(route.buffer(CORRIDOR + 500))
    new_parts, cursor, results = [], 0.0, []
    for n, (s, e) in enumerate(crossing_stretches(route, habitat), 1):
        a, b = max(0.0, s - MARGIN), min(route.length, e + MARGIN)
        section = substring(route, a, b)
        before = section.intersection(habitat).length
        d = detour(section, habitat)
        result = {"stretch": n, "starts_at_km": round(a / 1000, 2), "inside_before_km": round(before / 1000, 2)}
        if d is not None:
            after = d.intersection(habitat).length
            extra = d.length - section.length
            if after < before and extra <= MAX_EXTRA:
                result.update(status="detour suggested", inside_after_km=round(after / 1000, 2),
                              extra_km=round(extra / 1000, 2))
                new_parts += [substring(route, cursor, a), d]
                cursor = b
                results.append(result)
                continue
        result.update(status="No safe detour found")
        results.append(result)
    new_parts.append(substring(route, cursor, route.length))
    revised = LineString([p for part in new_parts for p in part.coords])
    summary = {
        "route": route_path,
        "length_before_km": round(route.length / 1000, 1),
        "inside_before_km": round(route.intersection(habitat).length / 1000, 2),
        "length_after_km": round(revised.length / 1000, 1),
        "inside_after_km": round(revised.intersection(habitat).length / 1000, 2),
    }
    return summary, results, revised


def write_gpx(line_utm, path, name):
    lon, lat = _TRANSFORMER.transform(*np.array(line_utm.coords).T, direction="INVERSE")
    pts = "\n".join(f'      <trkpt lat="{y:.6f}" lon="{x:.6f}"/>' for x, y in zip(lon, lat))
    open(path, "w", encoding="utf-8").write(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<gpx version="1.1" creator="Athar" xmlns="http://www.topografix.com/GPX/1/1">\n'
        f'  <metadata><name>{name}</name><desc>Suggested route. Detours have not been checked for terrain, '
        'slope, fences or access: review every detour before driving.</desc></metadata>\n'
        f'  <trk><name>{name}</name><trkseg>\n{pts}\n    </trkseg></trk>\n</gpx>\n')


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    index = HabitatIndex(sys.argv[1])
    summary, results, revised = suggest(index, sys.argv[2])
    for r in results:
        print(json.dumps(r))
    print(json.dumps(summary))
    if len(sys.argv) > 3:
        write_gpx(revised, sys.argv[3], "Revised route (Athar suggestion)")
