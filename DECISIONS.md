# Decisions and assumptions

One line each: what was chosen and why. Items marked **[ASSUMPTION]** were decided while building and are waiting for team review (BUILD_SPEC.md section 0, rule 1). Items marked **[TEAM]** were decided by the team.

## Repository and data

- **[TEAM]** The repository's first commit is built from the newest repo files (`repo_base_newest`), with `analysis/detour_suggest.py` committed beside `route_habitat_check.py`.
- **[TEAM]** (Update 4) Commits use a repository-only git identity, "Team TriplePoint" with the account's GitHub noreply address, so no personal email goes into the history. Commit 1 holds the 65 Milestone 3 files; every later change is a separate commit.
- **[TEAM]** Habitat pages and route files stay outside the repository, in the local `habitat/` and `routes/` folders. `.gitignore` excludes them, and the Wikiloc GPX and anything made from it are never committed.
- **[TEAM]** (Update 4, accepted) `data/asab_habitat.geojson` is **not simplified** (tolerance 0 m; 634 areas, 2.13 MB). Simplifying at 5 m, 2 m and 1 m changed the reference engine's own result from 0.90 km to 0.83, 0.78 and 0.86 km. Section 4 says to reduce the simplification until the checks pass. Unsimplified, all 11 reference detours are identical to those on the full data.
- **[ASSUMPTION]** The clip keeps coordinates to 6 decimals (about 0.1 m) and checks every shape is valid. The file's `attribution` member carries the EAD credit, and `bbox_wgs84` records the area covered.
- **[ASSUMPTION]** Routes, or parts of routes, outside the habitat file's area get the warning "outside the area Athar has habitat data for … not checked". A green "no habitat crossed" result would otherwise be wrong there.
- **[ASSUMPTION]** Example test areas (`data/test_areas/example_test_areas.geojson`) are made-up shapes in open desert near the Asab demo area (about 54.33°E, 23.08°N), laid out to the Update 4 site rules in section 10: a 450 m straight walk from Start to End, test areas of 30 × 30, 30 × 30 and 25 × 25 m, and one 20 × 34 m no-go area, with 65 m between neighbouring areas (section 10: at least about 60 m if a route should pass between them). On this straight walk the planned route still goes round the north side of all four, 26–34 m clear, because that is shorter than weaving between them. They are for trying the app; the team replaces them with its own file for Test A.

## Route engine

- **[ASSUMPTION]** The engine geometry is hand-written in UTM metres, porting the GEOS steps `detour_suggest.py` relies on: buffer bounds, cell-centre tests, numpy `arange`, and topology-preserving `simplify(25)`. Turf.js is used only to check drawn shapes for self-crossing and size. The browser result must match the Python one exactly (check 2), and a general-purpose library would differ.
- **[TEAM]** (Update 4) Checks 5(a) and 5(c) keep the reference behaviour, because check 2 depends on it. Habitat is assigned to grid cells by cell centre, so a detour can clip a habitat edge by up to about one cell (25 m in Al Dhafra), and gaps narrower than 2 cells are not always closed. The two checks were reworded to say what the engine does, and section 5 and the README list it as a limitation. Reported km figures are still measured on the exact habitat shapes.
- **[TEAM]** A GPX or KML with several segments or lines is analysed **part by part**; the gaps between parts are not counted.
- **[TEAM]** With tracks loaded: (a) a detour is kept only if it reduces **off-track** habitat; (b) off-track pieces are never merged across an on-track piece; (c) if a 150 m margin would land on an on-track stretch, the detour starts or ends exactly where the route leaves the track corridor.
- **[ASSUMPTION]** Existing-track corridor: **15 m each side** in Al Dhafra, 2 m in walking mode, adjustable under Trip settings. The 15 m is not measured; it is meant to cover a graded track plus GPS error.
- **[ASSUMPTION]** Near existing tracks only, simplification may not replace a stretch of path with a straight line if that adds off-track habitat (0.01 m tolerance). Without this, the reference simplification pulled a test detour 27.5 m off the track and the detour was rejected. With no tracks loaded this rule is inactive, so results are identical to `detour_suggest.py`.
- **[ASSUMPTION]** No-go areas: a grid cell is blocked if its centre is inside a no-go area or within half a cell diagonal of its edge. Route sections inside a no-go area get a detour like habitat stretches do. Such a detour is kept if it takes the route out of the no-go area and stays within max extra, even if habitat does not fall. If the simplified line touches a no-go area, the unsimplified A* path is used; if that also touches it, there is no detour.
- **[ASSUMPTION]** "Habitat patches crossed" counts the distinct habitat areas the route enters. "Within 200 m" is the route length inside or within 200 m of habitat, as in `route_habitat_check.py`.
- **[ASSUMPTION]** If the route starts or ends inside habitat, the app warns that no detour can avoid the crossing there.

## Results and wording

- **[ASSUMPTION]** Sparse GPS threshold: the warning shows when the median point spacing is **over 50 m**. Spacing is the distance between consecutive points within each part, and the 90th percentile uses linear interpolation (as numpy does).
- **[ASSUMPTION]** The sparse warning is not shown for routes **drawn in the app**. There the straight lines between taps are the plan itself, so point spacing says nothing about accuracy.
- **[ASSUMPTION]** When the sparse warning is active, the on-track and off-track figures carry "≈" and the label "unreliable". The total is always shown. With no tracks loaded, the on-track box says "no tracks loaded".
- **[ASSUMPTION]** Test area mode shows habitat figures in metres, and detours show extra time only (no fuel), because test areas are tens of metres across.
- **[ASSUMPTION]** Demo default: in Al Dhafra mode, a route with points inside 23.33–23.43°N, 54.49–54.54°E (S03–S10 of the Asab drive) opens the map on that box instead of the whole route.
- **[ASSUMPTION]** Colours within section 8: suggested detours are cyan dashed, accepted detours blue, and rejected detours grey dotted. Habitat crossings on an existing track are red dashed, route sections in a no-go area purple, and the recorded GPS track light blue.
- **[TEAM]** (Update 4) Satellite imagery comes from the Esri Basemap Styles service (`arcgis/imagery` style) through esri-leaflet 3.0.19 and esri-leaflet-vector 5.0.0, with the API key in `app/config.js`. The keyless World_Imagery tile URL is not used. The key is a client key with only the basemap privilege, restricted to `https://sifanahabtamu4.github.io/*`, with pay-as-you-go disabled, so it is public by design. If the key is missing or imagery fails, the app switches to OpenStreetMap and shows "Satellite imagery unavailable; showing street map". The Esri attribution is left exactly as esri-leaflet adds it.
- **[ASSUMPTION]** Imagery counts as failed on any map-style or tile error except "not found" (404, which occurs for missing tiles at the edge of coverage), or if the style has not loaded after 20 s. The check runs on the main map; review mini-maps then use the street map too. A key that still contains the placeholder text counts as missing.
- **[ASSUMPTION]** The EAD habitat credit is its own map line ("Habitat: EAD via ADSDI layer 147 (2011–13 imagery)", full credit on hover and in Help and the README), shown only in Al Dhafra mode. It is kept out of the Leaflet attribution line because esri-leaflet shortens that line on narrow screens and would hide "Powered by Esri" behind it. On phones, the map credits are lifted 18 px so the panel handle does not cover them.
- **[ASSUMPTION]** Test-area labels ("Test area A / Test area (not real habitat)") are hidden when zoomed out below level 18, where they overlap. The legend always says "Test area (not real habitat)".
- **[ASSUMPTION]** The data date notice also says habitat edges are not accurate to the metre. The results always add that a GPS track cannot show whether a vehicle followed an existing track.
- **[ASSUMPTION]** The exported GPX drops consecutive duplicate points, which occur where a detour meets the route. This does not change the length.

## Drawing and saving layers

- **[ASSUMPTION]** The drawing tool is custom and tap-based (tap points, then Undo / Finish / Cancel) rather than a Leaflet drawing plugin. That means one less dependency and large touch targets.
- **[ASSUMPTION]** Drawn layers and settings are kept in the browser (localStorage), separately for each mode. The selected mode is remembered too.
- **[ASSUMPTION]** Saved GeoJSON tags each feature with `properties.layer` = `test_area`, `nogo`, `track` or `marker`. On import, untagged polygons become no-go areas in Al Dhafra mode and test areas in Test area mode, and lines become existing tracks. Importing replaces the current shapes after a confirmation. A file containing test areas offers to switch to Test area mode.

## Live mode

- **[ASSUMPTION]** Heading comes from good GPS fixes only: the most recent earlier fix at least 40 m away (Al Dhafra) or 8 m away (walking), looking back up to 15 fixes.
- **[ASSUMPTION]** "Heading toward" (Al Dhafra mode) means within the warning distance, with a ray straight ahead or at ±20° (each as long as the warning distance) entering the area. In Test area mode the warning uses distance only (Update 4), so this rule and the next one do not apply there.
- **[ASSUMPTION]** In Al Dhafra mode, the approach warning is not given while the user is correctly following a route that stays clear. That means on the route (within the off-route distance), heading within 30° of the route direction, and the route ahead does not enter the area within the warning distance. Accepted detours run close to habitat by design.
- **[ASSUMPTION]** Warnings for the same area, and inside-habitat alerts, repeat at most every 30 s (Al Dhafra) or 15 s (walking). The first inside alert on entering an area always computes a way out, even within the reroute cooldown, because it is the urgent case. Repeat alerts while still inside compute one only if the cooldown has passed. Each counts as a reroute. (Corrected 14 Dec 2026: before, the cooldown also blocked the first way out, and in the check 7 head-in runs only 6/20 and 3/20 inside alerts came with one.)
- **[ASSUMPTION]** A way out or return path that starts inside a no-go area may cross no-go cells at 100 × the habitat cost, so it leaves by the shortest way and then keeps out. Starting outside, no-go cells stay blocked. (Corrected 14 Dec 2026: before, no way out could be found from inside a no-go area.)
- **[ASSUMPTION]** Alert banners mention "the cyan line" only when a line was actually drawn. Otherwise they say "Leave it now, the way you came in" (inside alert) or "Return to the route" (off route).
- **[ASSUMPTION]** The return path after going off route uses A* back to the route ahead, within a window of 3 × the corridor along the route.
- **[ASSUMPTION]** Arrival needs both conditions: within the arrival distance of the end, and at least 90% of the route covered (so a loop route does not finish at its start).
- **[ASSUMPTION]** Replay makes one fix per second. It follows the file's timestamps when every point has one, and otherwise uses the speed setting. The optional GPS error is a slowly wandering 5–10 m offset.
- **[TEAM]** (Update 4; 25 m chosen after check 7, 14 Dec 2026) Test area mode plans with a **25 m planning margin** around test areas and no-go areas. The first value, 20 m (with a 10 m warning), gave a warning before entering in at most 17 of 20 desk-test approaches. **[ASSUMPTION]** How the margin works: the planner treats each area as grown by the margin: stretches to detour, the grid costs and the acceptance rule all use the grown areas. A detour is kept if it shortens the route's length inside the grown areas (habitat off-track, or no-go) and stays within max extra. Reported metres are still measured on the real areas, and each detour shows its closest approach to an area before and after. Raising only the grid cost near edges was tried first and was not enough: detours still met the route about 10 m from an area.
- **[TEAM]** (Update 4; chosen after check 7, 14 Dec 2026) Test area mode warns when within **15 m** of an area, by distance only, with no heading condition. A warning and an inside alert each need **3 readings in a row** (Al Dhafra: 1). This follows the principle warning distance < planning margin − GPS error (15 m < 25 − 10 m).
- **[ASSUMPTION]** (Update 4) Test area mode arrival distance is **12 m**, so a walk auto-finishes despite GPS error.
- **[ASSUMPTION]** Al Dhafra mode has no planning margin and keeps its section 7 settings.
- **[ASSUMPTION]** The screen Wake Lock is requested again when the page becomes visible. Where it is not available, the app shows "set auto-lock to Never" advice.

## Optional extras (section 6, "cut first")

- **[TEAM]** (Update 4) Both extras are accepted, as long as each stays off until its input is entered.
- **[ASSUMPTION]** Sunset warning (Al Dhafra mode, only once a planned start time is entered): finish time = planned start + route length ÷ average speed, using the revised route once detours are accepted. Sunset comes from the standard low-precision solar formulas at the route's end point, and agrees with the NOAA calculator method within 2 minutes.
- **[ASSUMPTION]** Fuel range (Al Dhafra mode, only if "fuel available" is entered): warn if the route needs more than 75% of the fuel available (25% reserve), at the fuel-use setting.
