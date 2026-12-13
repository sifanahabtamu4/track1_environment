# Tests and checks (BUILD_SPEC.md section 9)

Every route and shape in this folder is **made up**; none is a real drive. The Wikiloc Asab to Hameem GPX is not in the repository. Checks that need it take its path as an argument.

## Setup

```
cd tests
npm install          # proj4 2.23.0, the same version the app loads from the CDN
python -m pip install -r ../analysis/requirements.txt   # numpy 2.5.3, pyproj 3.8.0, shapely 2.2.0
```

Python checks used Python 3.14 with shapely 2.2.0 (GEOS 3.14.1). Node checks used Node 26. Expected results for checks 4, 5 and 3b were written before running, in [EXPECTED.md](EXPECTED.md).

## Results (13 Dec 2026; re-run 14 Dec 2026 after Update 4 and again after Update 5: checks 1–5 unchanged)

| Check | How to run | Result |
|---|---|---|
| **1. Cut habitat data** | `python ../analysis/route_habitat_check.py HABITAT ASAB.gpx`, run with the full download and with `../data/asab_habitat.geojson` | **Pass.** 7.16 km against both (7,158.5 m each). Within 200 m: 20.5 km against both. |
| **2. Engine match** | `node check2_engine_match.js ASAB.gpx --ref REF.json` (REF from `reference/dump_reference.py`) | **Pass.** 11 stretches, 11 detours suggested. Length 106.1 → **108.8 km** (108,795.2 m), habitat 7.16 → **0.90 km** (898.9 m). All 11 detours are identical to `detour_suggest.py`: same grid, same A* path, same simplified line; grid bounds agree within 1.4e-9 m. Runtime about 0.2 s. |
| **3. Independent confirmation** | Export the revised GPX from the app, then run `route_habitat_check.py` on it | **Pass.** 108.8 km, 0.90 km inside (full habitat download). The GPX exported through the app's own buttons in headless Chrome has the same 483 points as the Python engine's revised route (differences only in the 6th decimal). |
| **3b(i) No tracks** | `check2_engine_match.js` without `--tracks`, and with `--tracks cases/empty_tracks.geojson` | **Pass.** Both are identical to check 2 (11/11 detours). |
| **3b(ii) Split** | `node check3b_tracks.js cases/tracks_route.gpx --habitat cases/tracks_habitat_square.geojson --tracks cases/tracks_track.geojson` | **Pass on the made-up fixture**: total 1.000 km, on-track 0.515 km, off-track 0.485 km; on + off − total = 0 m. `data/asab_tracks.geojson` does not exist yet, so the real Asab split is not measured. |
| **3b(iii) Python, not the app's code** | `python check3b_python.py cases/tracks_habitat_square.geojson cases/tracks_track.geojson cases/tracks_route.gpx 15 OUT.geojson` (shapely: habitat minus tracks widened by 15 m, then `route_habitat_check.py`) | **Pass.** `inside_km` 0.49 against the app's 0.485. |
| **3b(iv) No detour starts or ends on a track** | `check3b_tracks.js` (as above) | **Pass.** The only detour starts at route m 2015, where the route leaves the track corridor. |
| **3b(v) Before and after** | `check3b_tracks.js` | Off-track 0.485 → 0.007 km, extra distance 0.889 km. |
| **3b(vi) Sparse GPS** | Last line of `check2_engine_match.js` output; independently, `python check3b_sparse.py ASAB.gpx` (pyproj + numpy) | **Pass.** 460 points; median spacing 157.7 m by both methods (90th percentile 467.6 m, maximum 2,754.1 m); the app shows "Sparse GPS track: one point every ~158 m". |
| **4. Six practice routes** | `node check4_5_cases.js` | **All six match EXPECTED.md:** (1) 3.0 km, 2.82 km inside, 3.0 km within 200 m; (2) green result; (3) 0.00 km inside, 0.4 km within 200 m, green; (4) 2 parts, 2.0 km, 0.00 km, green; (5) KML 3.0 km, 1.55 km inside; (6) clear error "No route found in this file … The file looks damaged or cut short." |
| **5(a) Square on a straight route** | `check4_5_cases.js` | Detour suggested: 400 m → **26 m** inside, extra 224 m. The spec expects 0 m. `detour_suggest.py` gives the same 26 m: its 25 m cells and 25 m simplification clip the square's corners. **Pass against the reworded check (Update 4):** clipping by up to about one cell is expected. |
| **5(b) Destination surrounded** | `check4_5_cases.js` | **Pass.** 525 m → 400 m (the shortest crossing), with the "ends inside habitat" warning. |
| **5(c) Narrow gap** | `check4_5_cases.js` | Gaps of 10 and 20 m are closed; 30, 40 and 60 m are open (96, 75 and 64 m inside after). The spec expects gaps under 50 m to be closed. `detour_suggest.py` behaves the same way: a cell is habitat only if its centre is inside. **Pass against the reworded check (Update 4):** a gap is closed only when no cell centre falls inside it. |
| **5(d) No detour within max extra** | `check4_5_cases.js` | **Pass.** "No safe detour found (does not reduce habitat)", route unchanged. |
| No-go areas | `check4_5_cases.js` | No-go on one side: the detour goes round the south side, 0.03 km inside, and never enters the no-go area. No-go on both sides: no detour. |
| **6. Phones** | Team, on one iPhone and one Android | **Not done yet.** |
| **7. Walking desk test** | `node check7_walking_desk.js` | **Pass** (Update 4 and Update 5 targets): in all four follow-route scenarios, including 1.5 m and 3 m walker wobble, 0 runs with a false off-route alert, 0 false inside alerts, at most 0.2 false warnings per walk; finishes by itself; warned before entering in 20/20 with each GPS error model. |
| **8. Whole flow on a phone** | Team, before Test A | **Not done yet.** |
| **9. Mode switch (Update 5)** | UI check 8 below | **Pass.** Cancel keeps the route and mode; OK clears route, detours, check results and live display; no "Checked: no test area crossed". |

## Check 7: walking settings, desk test (Updates 4 and 5, re-run 14 Dec 2026)

`node check7_walking_desk.js` uses the example test areas (`data/test_areas/example_test_areas.geojson`), laid out to the Update 4 site rules: three test areas 25–30 m across and a no-go area, 65 m apart, on a straight 450 m walk. Section 10: areas must be at least about 60 m apart if the route should pass between them; closer areas merge into one zone that the route goes around. The walk is replayed at 4.5 km/h through the app's live-mode code, 20 runs per GPS error model, with 5–10 m error that either drifts slowly (correlated) or jumps every second (independent). Walker wobble is a sideways offset that wanders within ±1.5 m or ±3 m, added on top of the drifting GPS error. Options: `--margin`, `--warn-dist`, `--warn-confirm`, `--inside-confirm`, `--arrival`, `--plan-zone`, `--warn-heading`, `--offroute-dist`, `--offroute-time`.

Test area mode settings now: planning margin 25 m, as planning zones; warning within 15 m, by distance only; 3 readings in a row for a warning and for an inside alert; off route after 20 m for 5 s (Update 5); arrival within 12 m. Update 4 first set 20 m and 10 m. Those missed the warning target (17/20), so the team chose 25 m and 15 m from the trade-off table below (14 Dec 2026).

- **Plan:** 85 m inside test areas and 20 m inside the no-go area → 0 m after one detour (extra 47.4 m); revised walk 497.4 m. It keeps at least 24.1 m from every area and does not enter the no-go area. It goes round the north side of all four areas (26–34 m clear): on this straight walk, where every area straddles the line, that is shorter than weaving between them.
- **Following the revised route,** 20 runs per scenario:

| Scenario | Runs with a false off-route alert (20 m / 5 s now) | Same, with the old 10 m / 3 s | False inside alerts | False warnings per walk | Finished by itself |
|---|---|---|---|---|---|
| Drifting GPS error | **0 / 20** | 0 / 20 | 0 | 0.05 | 20 / 20 |
| Jumping GPS error | **0 / 20** | 0 / 20 | 0 | 0 | 20 / 20 |
| Drifting error + 1.5 m wobble | **0 / 20** | 9 / 20 | 0 | 0.05 | 20 / 20 |
| Drifting error + 3 m wobble (Update 5) | **0 / 20** | 14 / 20 | 0 | 0.2 | 20 / 20 |

- **Walking into an area** (turning 45.4 m from it; 37 s to reach it): **warned before entering in 20/20 runs with each model** (median 9 s and 8 s before entering). The inside alert, with a way out, came in 20/20 runs with each model.

Acceptance (BUILD_SPEC.md section 9, check 7, Updates 4 and 5):

| Criterion | Target | Result now (margin 25 m, warning 15 m, off route 20 m / 5 s) |
|---|---|---|
| False inside alerts, 40 runs following the route | 0 | **0** |
| False warnings per correctly followed walk, drifting error | 1 or fewer | **0.05** |
| Warning before entering, 20 deliberate approaches | at least 19 (Update 5: 20) | **20 / 20** (drifting / jumping) |
| Replay finishes by itself | yes | **yes**: 20/20 in every scenario, and in the app (UI check 2) |
| Every follow-route scenario, both wobble ones included (Update 5) | at most 1 of 20 runs with a false off-route alert, 0 false inside alerts, at most 1 false warning per walk | **0 / 20, 0, at most 0.2** |

Trade-off on the same layout (20 runs per model, drifting / jumping error; arrival 12 m and 3 readings for the inside alert in every row). Re-run with off route 20 m / 5 s: these columns are unchanged, and no row has a false off-route alert in any of the four follow-route scenarios:

| Planning margin | Warning distance | Readings for a warning | Revised walk | Closest to an area | False warnings per walk following | False inside alerts following (40 runs) | Warned before entering | Median warning before entering |
|---|---|---|---|---|---|---|---|---|
| 20 m (first Update 4 values) | 10 m | 3 | 491.4 m | 19.7 m | 0 / 0 | 0 | 17 / 13 | 6 / 3 s |
| 20 m | 10 m | 2 | 491.4 m | 19.7 m | 0 / 0 | 0 | 19 / 20 | 7 / 8 s |
| 25 m | 13 m | 3 | 497.4 m | 24.1 m | 0 / 0 | 0 | 20 / 19 | 8 / 6 s |
| **25 m (chosen)** | **15 m** | **3** | 497.4 m | 24.1 m | 0.05 / 0 | 0 | **20 / 20** | 9 / 8 s |
| 30 m | 15 m | 3 | 502.9 m | 29.1 m | 0 / 0 | 0 | 20 / 20 | 9 / 7 s |
| 30 m | 18 m | 3 | 502.9 m | 29.1 m | 0 / 0 | 0 | 20 / 20 | 12 / 10 s |

All rows: 0 off-route alerts while following, finished 40/40, inside alert with a way out 20/20. A 10 m warning is about the size of the GPS error, so 3 readings in a row inside 10 m are sometimes not collected before the walker reaches the edge. The chosen row keeps the Update 4 principle (15 m < 25 m − 10 m GPS error) and meets every criterion. The team chose it from the same table on the first example layout (areas 55–63 m apart), where the first values gave 17 / 17 and the chosen row 20 / 20 with 0 false warnings.

An earlier version of this check (before Update 4: 300 m walk, no planning margin, heading-based warning) found 142 false warnings and 119 false inside alerts per 20 runs while following the revised route; that led to the Update 4 fixes.

## UI checks (headless Chrome, phone-sized screen; re-run 14 Dec 2026)

The app was also driven through its own buttons in headless Chrome at 390×844, served from a local static server, with fresh browser profiles:
1. Asab upload: headline "7.16 km inside Critical Habitat" with "Existing tracks: none loaded, so the on/off-track split is not available" (Update 5), sparse warning (~158 m), 11 detours; accept all → 108.8 km / 0.90 km; export enabled only after ticking the notice. The exported GPX (483 points) gives 108.8 km and 0.90 km in `route_habitat_check.py` with the full habitat download (check 3).
2. Side-by-side review with Accept and Next. Test area mode: example areas, check ("85 m inside test areas", "Within 25 m of test areas: 235 m"), 1 detour accepted (497 m, 0 m inside), replay with GPS error: 0 warnings, 0 inside alerts, "Finished at the end of the route: yes". The track fixture as a test area (a track loaded): headline "≈ 485 m of test areas crossed off existing tracks" with total 1000 m, on-track 515 m, off-track 485 m, and the "On existing track: low added impact" note.
3. Broken-file error, tap-to-draw route and no-go area, layer save as GeoJSON with layer tags, and layers restored after reload.
4. Sunset and fuel: nothing shown until a start time or fuel amount is entered; then the finish-versus-sunset line, the fuel-range warning (20 L) and "Starts after sunset" (18:30).
5. Satellite imagery. Locally (the key is refused off the Pages address, HTTP 401): street map only, notice "Satellite imagery unavailable; showing street map" after 1.3 s, review maps on the street map. With requests sent with the Pages address as referrer: Esri imagery on the map and review maps, attribution "Powered by Esri | Esri, Earthstar Geographics, TomTom, Garmin, METI/NASA, USGS" as esri-leaflet adds it, and the EAD credit on its own line. The key itself: refused with no referrer and with `http://127.0.0.1:8765/` (498), accepted with `https://sifanahabtamu4.github.io/track1_environment/`.
6. Inside alerts: replaying the unrevised walk into the test areas gives "Inside a test area! Leave by the shortest way out (cyan line), then back to the route" and the same for the no-go area. This check found two mistakes, both corrected (DECISIONS.md, Live mode): the reroute cooldown could block the first way out, and no way out could be found from inside a no-go area. Now, from six points inside the no-go area, the way out crosses exactly the distance to the nearest edge (within 0.1 m) and ends outside.
7. Settings text and Help in Test area mode show 25 m planning margin, 15 m warning, off route 20 m for 5 s, 3 readings.
8. Update 5: (a) practice route 1 in Al Dhafra mode ("2.82 km inside Critical Habitat"), then Test area: the question "Switching mode clears the current route. Continue?" appears; Cancel keeps Al Dhafra mode and the route; OK switches and clears the route, detours, check results and export, with no "Checked: no test area crossed"; switching with no route asks nothing; after a replay, switching mode also clears the live display (20 drawn shapes → 0). (b) Legend: collapsed on load at 375 px; a tap opens it (165 × 192 px, about 22% of the map) and a second tap closes it; open on load at 1280 px; collapses when the window is narrowed to 375 px and reopens when widened. The previous version (checked on the live site) stayed open after narrowing a page loaded wider than 600 px. (c) The 404 for `data/asab_tracks.geojson` shows no message in the app.

## Files

- `routes/`: the six practice routes for check 4 (`make_practice_routes.py` made them).
- `cases/`: made-up fixtures for checks 3b, 5 and 7 (`make_fixtures.js` made them).
- `lib/load.js`: loads the app's own engine files into Node.
- `reference/dump_reference.py`: runs `detour_suggest.py` and records each stretch's grid, A* path and detour, for check 2 (`python reference/dump_reference.py HABITAT ASAB.gpx REF.json`).
- `check3b_sparse.py`: point spacing measured without the app's code.
