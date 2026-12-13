# Expected results, written before running the app (BUILD_SPEC.md section 9, checks 4 and 5)

Written 13 Dec 2026, before the browser engine was run on these files. Expected numbers for the practice routes come
from the team's Python script `analysis/route_habitat_check.py` (run on both `data/asab_habitat.geojson` and the
full habitat download; both gave the same values). All routes and shapes here are made up; none is a real drive.

## Check 4: six practice routes (`tests/routes/`, Al Dhafra mode)

| # | File | What it tests | Expected app result |
|---|---|---|---|
| 1 | `1_crosses_habitat.gpx` | Crosses habitat | Length 3.0 km; **2.82 km inside habitat** (94%); red sections shown; within 200 m: 3.0 km; detour list shown. |
| 2 | `2_clean.gpx` | Clean | Length 3.0 km; 0.00 km inside; within 200 m: 0.0 km; **green "Checked: no habitat crossed"**. |
| 3 | `3_edge_touch.gpx` | Touches a habitat corner at one point | Length 3.1 km; **0.00 km inside** (touching is not crossing); within 200 m: 0.4 km; green result; no detours. |
| 4 | `4_two_parts.gpx` | Two-part GPX | 2 parts; length **2.0 km** (gap not counted); **0.00 km inside**; green result. If the parts were joined with a straight line it would be 4.02 km with 0.53 km inside, so this shows the gap is not driven. |
| 5 | `5_route.kml` | KML (Google My Maps style) | Length 3.0 km; **1.55 km inside habitat** (51.6%); within 200 m: 3.0 km. |
| 6 | `6_broken.gpx` | Broken file (cut off mid-point) | No route loaded; clear error: "No route found in this file ... The file looks damaged or cut short." The app keeps working. |

Tolerance: the app should match the Python figures to the shown precision (km to 2 decimals; within-200 m to 1 decimal).

## Check 5: made-up test cases (`tests/cases/`, Al Dhafra settings)

| Case | Fixture | Expected |
|---|---|---|
| (a) Square area on a straight route | 400 m square centred on a straight 4.4 km route | 400 m inside before; **detour goes around the square; 0 m inside after**; extra roughly 150–400 m; status "suggested". |
| (b) Destination surrounded by habitat | Route ends at the centre of an 800 m habitat block, entering at a slant (about 525 m inside) | A **warning that the route ends inside habitat**. The detour is the **shortest crossing**: about 400 m inside after (straight in from the nearest edge, give or take one or two 25 m cells), less than before, so status "suggested". |
| (c) Gap narrower than 2 cells | Two 6 km-long habitat blocks with a gap of 10, 20, 30, 40 or 60 m; route 300 m from the gap, crossing the 200 m-thick blocks | **Spec expectation:** gaps under 50 m (2 cells) are treated as closed, so no detour (the route already crosses the minimum, 200 m) and "No safe detour found"; the 60 m gap is open, so a detour through it with about 0 m inside. **My prediction from reading `detour_suggest.py`:** cells count as habitat only when their *centre* is inside, so any gap that contains a column of cell centres is open. A gap wider than 25 m always contains one, and a 10–20 m gap does or doesn't depending on where the grid falls. So I expect the 30 m and 40 m gaps to be **open** in both the Python reference and the browser engine. If so, this is a conflict between the spec and the reference, to be raised with the team. |
| (d) No detour within max extra | A 300 m-thick, 6 km-long habitat wall crossed at right angles | No way round within the 1 km corridor; any path crosses at least 300 m; **"No safe detour found"**, route unchanged. |
| No-go, one side | Square habitat on the route, no-go area over its north side | Detour goes round the **south** side, 0 m inside, and **never enters the no-go area**. |
| No-go, both sides | No-go areas over both sides | **"No safe detour found"** (would enter a no-go area or cannot reduce habitat). |

## Check 3b fixtures (`tests/cases/tracks_*`)

| Item | Expected |
|---|---|
| Total / on-track / off-track (15 m corridor) | 1.000 km / 0.515 km / 0.485 km (route runs 5 m beside the track for the western half of the square; the track turns north in the middle). |
| Detour | Only for the off-track stretch; starts where the route leaves the track corridor (route m 2015), not inside the on-track stretch. |
| Python independent (`check3b_python.py`) | `inside_km` of habitat minus the 15 m track corridor = app off-track km (0.485) within 0.05 km. |
