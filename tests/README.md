# Tests and checks (BUILD_SPEC.md section 9)

Every route and shape in this folder is **made up**; none is a real drive. The Wikiloc Asab to Hameem GPX is not in the repository. Checks that need it take its path as an argument.

## Setup

```
cd tests
npm install          # proj4 2.23.0, the same version the app loads from the CDN
python -m pip install -r ../analysis/requirements.txt   # numpy 2.5.3, pyproj 3.8.0, shapely 2.2.0
```

Python checks used Python 3.14 with shapely 2.2.0 (GEOS 3.14.1). Node checks used Node 26. Expected results for checks 4, 5 and 3b were written before running, in [EXPECTED.md](EXPECTED.md).

## Results (13 Dec 2026)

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
| **5(a) Square on a straight route** | `check4_5_cases.js` | Detour suggested: 400 m → **26 m** inside, extra 224 m. The spec expects 0 m. `detour_suggest.py` gives the same 26 m: its 25 m cells and 25 m simplification clip the square's corners. **Raised with the team.** |
| **5(b) Destination surrounded** | `check4_5_cases.js` | **Pass.** 525 m → 400 m (the shortest crossing), with the "ends inside habitat" warning. |
| **5(c) Narrow gap** | `check4_5_cases.js` | Gaps of 10 and 20 m are closed; 30, 40 and 60 m are open (96, 75 and 64 m inside after). The spec expects gaps under 50 m to be closed. `detour_suggest.py` behaves the same way: a cell is habitat only if its centre is inside. **Raised with the team.** |
| **5(d) No detour within max extra** | `check4_5_cases.js` | **Pass.** "No safe detour found (does not reduce habitat)", route unchanged. |
| No-go areas | `check4_5_cases.js` | No-go on one side: the detour goes round the south side, 0.03 km inside, and never enters the no-go area. No-go on both sides: no detour. |
| **6. Phones** | Team, on one iPhone and one Android | **Not done yet.** |
| **7. Walking desk test** | `node check7_walking_desk.js` | See below. |
| **8. Whole flow on a phone** | Team, before Test A | **Not done yet.** |

## Check 7: walking settings, desk test

Uses the example test areas (three 25–30 m areas and a no-go area) and a straight 300 m walk crossing them. The walk is replayed at 4.5 km/h through live mode, 20 runs per GPS error model, with 5–10 m error that either drifts slowly (correlated) or jumps every second (independent).

- **Plan:** 85 m inside test areas → 0.5 m after 3 detours; revised walk 331.6 m; it does not enter the no-go area.
- **Following the revised route:** **0 false off-route alerts** in 40 runs. With an extra ±1.5 m of walker wobble, there were 9 alerts in 5 of 20 runs.
- **Walking into an area** (turning 20.5 m from it; 18 s to reach it): a **warning before entering in 20/20 runs** with both models (median 9 s and 16 s before entering). An inside alert with a way out followed in 16/20 and 20/20 runs.
- **Problem found:** while correctly following the revised route, testers get **false alarms**. The detours pass about 1 m from test areas, and GPS error is 5–10 m. Over 20 runs: 142 approach warnings and 119 "inside" alerts with drifting error; 712 and 611 with jumping error.

Two candidate fixes were added as settings, **off by default**, and tried with `--margin M`, `--inside-confirm N` and `--warn-confirm N`. Figures are per 20 runs, drifting / jumping error:

| Option | Revised walk | Closest point to an area | False "inside" alerts | False warnings | Warned before entering |
|---|---|---|---|---|---|
| Current settings | 332 m | 0 m | 119 / 611 | 142 / 712 | 20/20, 20/20 |
| Planning margin 8 m | 391 m | 8 m | 10 / 40 | 151 / 1192 | 20/20, 20/20 |
| Planning margin 12 m | 446 m | 10 m | **0 / 0** | 180 / 1373 | 19/20, 20/20 |
| Confirm (3 fixes inside, 2 toward) | 332 m | 0 m | 91 / 77 | 105 / 205 | 19/20, 16/20 |
| Margin 12 m + confirm | 446 m | 10 m | 0 / 0 | 126 / 443 | 19/20, 17/20 |

The planning margin removes the false "inside" alerts. The approach warnings remain, because at walking speed a heading worked out from 5–10 m GPS positions is unreliable. Changing the settings is waiting for the team's decision.

## UI checks (headless Chrome, phone-sized screen)

The app was also driven through its own buttons in headless Chrome at 390×844, served from a local static server:
- Asab upload: 7.16 km headline with "≈", sparse warning (~158 m), 11 detours; accept all → 108.8 km / 0.90 km; export enabled only after ticking the notice.
- Side-by-side review with Accept and Next.
- Test area mode: example areas, a check, 3 detours accepted, replay with GPS error, trip summary and recorded-track download.
- The track fixture as a test area: total 1.00, on-track 0.51, off-track 0.49 km, with the "On existing track: low added impact" note.
- Broken-file error, tap-to-draw route and no-go area, layer save as GeoJSON with layer tags, and layers restored after reload.

## Files

- `routes/`: the six practice routes for check 4 (`make_practice_routes.py` made them).
- `cases/`: made-up fixtures for checks 3b, 5 and 7 (`make_fixtures.js` made them).
- `lib/load.js`: loads the app's own engine files into Node.
- `reference/dump_reference.py`: runs `detour_suggest.py` and records each stretch's grid, A* path and detour, for check 2 (`python reference/dump_reference.py HABITAT ASAB.gpx REF.json`).
- `check3b_sparse.py`: point spacing measured without the app's code.
