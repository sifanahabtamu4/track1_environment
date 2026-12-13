# Decisions and assumptions

One line each: what was chosen and why. Items marked **[ASSUMPTION]** were decided while building and are waiting for team review (BUILD_SPEC.md section 0, rule 1). Items marked **[TEAM]** were decided by the team.

## Repository and data

- **[TEAM]** The repository's first commit is built from the newest repo files (`repo_base_newest`), with `analysis/detour_suggest.py` committed beside `route_habitat_check.py`.
- **[TEAM]** Habitat pages and route files stay outside the repository, in the local `habitat/` and `routes/` folders. `.gitignore` excludes them, and the Wikiloc GPX and anything made from it are never committed.
- **[ASSUMPTION]** `data/asab_habitat.geojson` is **not simplified** (tolerance 0 m; 634 areas, 2.13 MB). Simplifying at 5 m, 2 m and 1 m changed the reference engine's own result from 0.90 km to 0.83, 0.78 and 0.86 km. Section 4 says to reduce the simplification until the checks pass. Unsimplified, all 11 reference detours are identical to those on the full data.
- **[ASSUMPTION]** The clip keeps coordinates to 6 decimals (about 0.1 m) and checks every shape is valid. The file's `attribution` member carries the EAD credit, and `bbox_wgs84` records the area covered.
- **[ASSUMPTION]** Routes, or parts of routes, outside the habitat file's area get the warning "outside the area Athar has habitat data for … not checked". A green "no habitat crossed" result would otherwise be wrong there.
- **[ASSUMPTION]** Example test areas (`data/test_areas/example_test_areas.geojson`) are made-up shapes in open desert near the Asab demo area (about 54.33°E, 23.08°N), sized like section 10's areas. They are for trying the app; the team replaces them with its own file for Test A.

## Route engine

- **[ASSUMPTION]** The engine geometry is hand-written in UTM metres, porting the GEOS steps `detour_suggest.py` relies on: buffer bounds, cell-centre tests, numpy `arange`, and topology-preserving `simplify(25)`. Turf.js is used only to check drawn shapes for self-crossing and size. The browser result must match the Python one exactly (check 2), and a general-purpose library would differ.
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
- **[ASSUMPTION]** Basemap: Esri World Imagery by default, with OpenStreetMap in the layer switcher. The map attribution is shortened to fit phones ("Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community · Powered by Esri" and "Habitat: EAD via ADSDI layer 147"). The full EAD credit is in Help and the README. Esri's terms of use are still **[Unverified]**.
- **[ASSUMPTION]** Test-area labels ("Test area A / Test area (not real habitat)") are hidden when zoomed out below level 18, where they overlap. The legend always says "Test area (not real habitat)".
- **[ASSUMPTION]** The data date notice also says habitat edges are not accurate to the metre. The results always add that a GPS track cannot show whether a vehicle followed an existing track.
- **[ASSUMPTION]** The exported GPX drops consecutive duplicate points, which occur where a detour meets the route. This does not change the length.

## Drawing and saving layers

- **[ASSUMPTION]** The drawing tool is custom and tap-based (tap points, then Undo / Finish / Cancel) rather than a Leaflet drawing plugin. That means one less dependency and large touch targets.
- **[ASSUMPTION]** Drawn layers and settings are kept in the browser (localStorage), separately for each mode. The selected mode is remembered too.
- **[ASSUMPTION]** Saved GeoJSON tags each feature with `properties.layer` = `test_area`, `nogo`, `track` or `marker`. On import, untagged polygons become no-go areas in Al Dhafra mode and test areas in Test area mode, and lines become existing tracks. Importing replaces the current shapes after a confirmation. A file containing test areas offers to switch to Test area mode.

## Live mode

- **[ASSUMPTION]** Heading comes from good GPS fixes only: the most recent earlier fix at least 40 m away (Al Dhafra) or 8 m away (walking), looking back up to 15 fixes.
- **[ASSUMPTION]** "Heading toward" means within the warning distance, with a ray straight ahead or at ±20° (each as long as the warning distance) entering the area.
- **[ASSUMPTION]** The approach warning is not given while the user is correctly following a route that stays clear. That means on the route (within the off-route distance), heading within 30° of the route direction, and the route ahead does not enter the area within the warning distance. Accepted detours run close to habitat by design.
- **[ASSUMPTION]** Warnings for the same area, and inside-habitat alerts, repeat at most every 30 s (Al Dhafra) or 15 s (walking). An inside-habitat alert computes a way out only if the reroute cooldown has passed, and counts as a reroute.
- **[ASSUMPTION]** The return path after going off route uses A* back to the route ahead, within a window of 3 × the corridor along the route.
- **[ASSUMPTION]** Arrival needs both conditions: within the arrival distance of the end, and at least 90% of the route covered (so a loop route does not finish at its start).
- **[ASSUMPTION]** Replay makes one fix per second. It follows the file's timestamps when every point has one, and otherwise uses the speed setting. The optional GPS error is a slowly wandering 5–10 m offset.
- **[ASSUMPTION]** Three settings were added to test fixes for walking false alarms (tests/README.md, check 7), all **off by default**, so behaviour is unchanged: `planMargin` (open cells within this many metres of an area edge cost like habitat), `insideConfirm` (consecutive fixes inside before an inside alert) and `warnConfirm` (consecutive fixes heading toward before a warning). Switching any on is waiting for the team.
- **[ASSUMPTION]** The screen Wake Lock is requested again when the page becomes visible. Where it is not available, the app shows "set auto-lock to Never" advice.

## Optional extras (section 6, "cut first")

- **[ASSUMPTION]** Sunset warning (Al Dhafra mode, only once a planned start time is entered): finish time = planned start + route length ÷ average speed, using the revised route once detours are accepted. Sunset comes from the standard low-precision solar formulas at the route's end point, and agrees with the NOAA calculator method within 2 minutes.
- **[ASSUMPTION]** Fuel range (Al Dhafra mode, only if "fuel available" is entered): warn if the route needs more than 75% of the fuel available (25% reserve), at the fuel-use setting.
