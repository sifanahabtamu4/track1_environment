# Athar: Build Spec for Milestone 3

**Team TriplePoint · Tatweer Hackathon Edition 2, Track 1: Environment**
**Deadline: 15 December 2026, 23:59 UAE time. Aim to submit by 18:00.**

**Updates (13–14 Dec 2026):**
- **Update 1:** section 0 rule 1 replaced (when to stop and ask; `DECISIONS.md`).
- **Update 2:** existing tracks added as Milestone 3 core: section 5.3 (trip types moved to 5.4), check 3b, three items in section 13.
- **Update 3:** spot-check version 2 facts (section 5.3), sparse GPS warning (section 6, item 2, and section 7.3), Asab headline wording (section 11), demo default view (section 6, item 1), check 3b(vi).
- **Update 4:** answers to the build report: grid-cell limitation (section 5.1) and checks 5(a) and 5(c) reworded to the reference behaviour; walking-mode planning margin and warning logic (sections 5.2, 7.1, 7.2), Test A site rules (section 10); satellite imagery through the Esri Basemap Styles service with an API key and a street-map fallback (section 8, section 11); sunset and fuel-range extras accepted while off unless their inputs are entered (section 6). After the check 7 trade-off, the team chose a 25 m planning margin, a 15 m warning and 3 readings (14 Dec 2026).
- **Update 5:** fixes from an independent review: switching mode clears the route (section 6, item 1); headline wording with no tracks loaded (section 5.3, rule 6); "Within 25 m of test areas" in Test area mode (section 6, item 2); legend collapsed on phones (section 8); walking off-route 20 m for 5 s (section 7.2) and a 3 m wobble scenario in check 7 (section 9); a UI check for the mode switch (section 9, check 9). The 404 for `data/asab_tracks.geojson` is known and accepted (handled silently).
- **Update 6:** oversized detour loop in Test area mode (14 Dec 2026). Cells that are only in a planning zone cost 3× (real test-area cells stay 30×), and a detour is also kept when it reduces the real test-area length (sections 5.1 and 5.2). Warning boxes for tests that cannot work, and prompts for test areas that look drawn by accident (section 6, item 7). A "times longer" line on long detours in both modes (section 6, items 3 and 4). Site rule for start and end points (section 10). UI check 10 (section 9).

This file holds every decision the team has already made. Build exactly this. Where anything here conflicts with existing code, or something is unclear, **stop and ask**; don't guess.

---

## 0. How to work (rules for the assistant building this)

1. **When to stop and ask** (Update 1). Ask ONLY for:
   - (a) a conflict between BUILD_SPEC.md and `detour_suggest.py`;
   - (b) anything that changes the evidence numbers (7.16 km, 0.90 km, or the settings in sections 5 and 7);
   - (c) anything irreversible or public: git commit, git push, deleting files, publishing.

   For everything else, decide yourself and keep going. That includes file and folder names, library choice, code structure, UI wording, layout, colours within section 8, and error messages. Record each such decision as one line in `DECISIONS.md` (in the repo root: what you chose and why), marked `[ASSUMPTION]`. The team reviews it in batches.
   If several questions come up, ask them together at the end of a step, not one at a time.
2. **Check with a different method, not a second read.** Recompute numbers independently, run the code, open the output.
3. **Never say "done", "fixed" or "correct" without evidence.** Say what you checked and how. Mark important claims as Verified, Unverified or Assumption.
4. **Before any git push, commit or deletion:** show the list of files and the diff, and wait for a yes.
5. **Never commit:**
   - anything from `Desktop\tatweer\routes\` (third-party GPS tracks);
   - the full habitat download in `Desktop\tatweer\habitat\` (about 160 MB);
   - credentials.
6. **Report mistakes immediately.** Don't quietly patch them.

---

## 1. Goal and what Milestone 3 requires

**Milestone 3 ("Working core")** is pass/fail. A team that fails does not advance. The submission form asks for:
- **GitHub repository link:** https://github.com/sifanahabtamu4/track1_environment
- **"What works and who tested it"** (2,000 characters maximum): what the working core does today, **2 or more real people** who tried it (roles are enough, no names), and what the team learned from them. In English.
- **"Your working core":** a link that shows it working (a video, a live demo, or a page in the repo).

**Athar** is a phone-friendly web app. It:
- checks off-road routes in Al Dhafra against EAD Critical Habitat (EAD habitat layer 147);
- suggests detours around habitat that stay close to the driver's own route;
- lets the convoy leader review every detour and export the revised route;
- gives live warnings while driving.

**Main users:** convoy leaders, because one leader's route choice is followed by 10–20 vehicles.

**Evidence already produced by the team's Python engine** (`detour_suggest.py`), on the real 2020 Asab to Hameem drive:
- Habitat driven: 7.16 km → 0.90 km.
- Route length: 106.1 km → 108.8 km.
- 11 crossing stretches.

**Verified scope fact (checked 13 Dec 2026 against the official ADSDI municipality boundary layer, MapServer layer 6):** the crossing zone north of Asab (54.38–54.56°E, 23.28–23.48°N) and the whole Asab to Hameem route area (54.28–54.56°E, 22.90–23.50°N) lie entirely inside **Al Dhafra Region**. A control point in Al Ain city returned "Al Ain", so the check does tell regions apart.

---

## 2. Inputs

Everything is in `C:\Users\<user>\Desktop\tatweer\`. Check the real path.

```
tatweer/
├── habitat/   EAD layer 147 GeoJSON pages (about 7 files of up to 2,000 areas, about 160 MB). Do not rename.
├── routes/    Asab to Hameem GPX (Wikiloc, recorded 2020) + optional convoy GPX + DCT Hameem Loop KML
└── code/      detour_suggest.py (the reference engine) + any outputs
```

Also in the repo already (`analysis/`): `route_habitat_check.py`, `requirements.txt` (numpy 2.5.3, pyproj 3.8.0, shapely 2.2.0) and `README.md`. The analysis write-up is `docs/habitat-analysis.md`.

**First steps:**
1. List the `tatweer` folder.
2. If more than one file could be "the Asab to Hameem GPX", ask which one.
3. Read `detour_suggest.py` completely **before** writing any engine code. It is the reference. If its parameters or method differ from section 5, **report the differences and ask** before choosing.

---

## 3. Architecture (decided)

- **A static web app, with no server.**
  - Map: Leaflet.
  - Geometry: Turf.js.
  - Coordinate conversion: proj4js.
  - All loaded from cdnjs or jsdelivr.
- **The route engine runs in the browser,** in a Web Worker so the map doesn't freeze.
  - Reason: a free server can sleep or fail during a demo, and live mode must work without a server.
  - **Required check:** the browser engine must reproduce the Python engine's result (section 9).
- **Hosting: GitHub Pages,** from the `main` branch, root folder. The app lives at the repo root (`index.html` + `app/`). The existing `analysis/` and `docs/` folders stay as they are.
- **Distances are calculated in UTM zone 40N (EPSG:32640),** the same as the Python scripts. Test areas in Dubai (about 55.3°E) also fall in zone 40.
- **One version for all phones.** Phone differences are handled inside the app (section 7.4).

**Suggested repo layout:**
```
index.html
app/            js, css, worker
data/asab_habitat.geojson   (clipped, credited; see section 4)
data/test_areas/            example test-area files (no personal locations needed)
data/asab_tracks.geojson    existing tracks, traced by the team (section 5.3)
DECISIONS.md                every [ASSUMPTION] and decision, with its reason
docs/habitat-spot-check.md  satellite spot-check (copied from the tatweer folder)
tests/          practice routes + expected results
analysis/       (existing)
docs/           (existing)
BUILD_SPEC.md
```

---

## 4. Data preparation (Python, run once on the laptop)

1. Load all habitat pages. Remove duplicates by feature id, as `route_habitat_check.py` does.
2. Cut the habitat to the **Asab demo area: 54.25–54.60°E, 22.87–23.53°N**. That's the Asab to Hameem route's area plus about 3 km of margin.
3. Simplify the shapes lightly, in UTM metres (start at a 5 m tolerance), and keep them valid. Save as GeoJSON (WGS84, 6 decimal places) to `data/asab_habitat.geojson`. Report the file size.
4. **Check:** run `route_habitat_check.py` on the Asab GPX twice, once against the full habitat folder and once against the cut file. Both must give **inside_km = 7.16**, within ±0.02 km. If not, reduce the simplification and repeat. Report both numbers.

**Licence (checked 13 Dec 2026):** the layer 147 licence text says the data must be used appropriately for the scale of mapping, and any use must credit Environment Agency Abu Dhabi as the data producer. It does not contain the "government entities only" restriction that some other ADSDI layers carry. [Unverified] It does not explicitly grant redistribution either; the team accepted publishing a cut-down piece with credit as low risk.

**Required credit,** shown in the app and in the README:
> Critical Habitat data: Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline Habitat Mapping project, via Abu Dhabi Spatial Data Infrastructure (layer 147). Based on 2011–2013 imagery.

**Never commit the Wikiloc GPX.** In demos, the user loads it with the app's "Upload route" button. Don't commit the revised route made from it either.

---

## 5. Detour engine (follows Athar plan section 6.1; `detour_suggest.py` takes priority if it differs)

### 5.1 Method
1. Find every stretch of the route inside habitat. Stretches less than the **merge gap** apart count as one stretch.
2. For each stretch, take the route from the **start/end margin** before it to the margin after it. The detour starts and ends on the driver's own route.
3. Lay a grid of **cell size** squares over a corridor **corridor width** either side of that section of route.
   - Open ground costs 1.
   - Habitat costs **30**.
   - **No-go areas and cells outside the corridor are blocked.**
4. Find the lowest-cost path with A*.
   - Moves go to any of the 8 neighbouring cells. A move costs its length × the cost of the cells it crosses.
   - The A* distance estimate is the straight-line distance (cost 1 per metre).
5. **Keep the detour only if:**
   - it reduces the habitat driven; and
   - its extra length is no more than **max extra**; and
   - it enters no no-go area.

   **Update 6 (walking mode, planning zones):** "reduces" means the detour reduces the length inside planning zones **or** the length inside the real test areas. Without the second part, a detour that removes every metre of real test area could still be rejected when the route's own start or end lies inside a zone, because no detour can leave that zone.

   Otherwise report **"No safe detour found"** for that stretch and leave the route unchanged there.
6. Smooth or simplify the path **only the way `detour_suggest.py` does.** If you add smoothing, the smoothed line must not enter more habitat or any no-go area.

**Limitation (Update 4):** habitat is assigned to grid cells by cell centre, so a detour can clip habitat edges by up to about one cell (25 m in Al Dhafra), and gaps narrower than 2 cells are not always closed. This is how `detour_suggest.py` works, and check 2 depends on matching it. Reported km figures are still measured against the exact habitat shapes, so the numbers stay honest.
7. Every detour is a **suggestion**. The leader accepts or rejects each one (section 6).

### 5.2 Settings
| Setting | Al Dhafra | Walking test | Note |
|---|---|---|---|
| Cell size | 25 m | 2 m | A cell is habitat when its centre is inside habitat: gaps narrower than 2 cells are not always closed (section 5.1, limitation) |
| Habitat cost | 30 × open ground | 30 × open ground; 3 × for cells that are only in a planning zone (Update 6) | Real habitat and real test-area cells cost the same in both modes |
| Corridor (either side of the route) | 1 km | 60 m | |
| Max extra distance per detour | 2 km | 150 m | |
| Merge gap | 500 m | 30 m | |
| Start/end margin | 150 m | 10 m | |
| Planning margin (Update 4) | none | 25 m (team decision after check 7, 14 Dec 2026) | Walking only. The detour engine treats each test area and no-go area as grown by this margin ("planning zones"): stretches, grid costs and the keep/reject test use the grown areas, so detours keep this far away. **Update 6:** on the grid, cells only in a zone cost 3× and real area cells 30×. At 30× for zone cells, A* looped round the corridor edge to avoid zone cells near a route end inside a zone (a 109 m detour, about 3 × the route, to avoid 3.1 m of test area). Reported figures still use the real areas. |

The walking values are the Al Dhafra values scaled down, then adjusted for phone GPS error (roughly 5–10 m [Unverified]). Check them in the desk test before the field test (section 9, check 7).

**Principle (Update 4):** in walking mode, warning distance < planning margin − GPS error (about 8–10 m). Otherwise a walker correctly following a detour sets off warnings. With the chosen values: 15 m < 25 m − 10 m. The first values (20 m margin, 10 m warning) warned before entering in at most 17 of 20 desk-test approaches (section 9, check 7).

**Why some habitat remains (explain this in the app's help text):** with a cost of 30, a detour more than about 30 times longer than the habitat it avoids is not worth it, and any detour is also capped at max extra. A few crossings therefore stay. This is deliberate.

### 5.3 Existing tracks (Update 2, 13 Dec 2026; Milestone 3 core)

**Why:** the satellite spot-check (`docs/habitat-spot-check.md`) found existing graded tracks, visible before the 2020 drive, at some crossings of the Asab to Hameem route. Driving on an existing track adds little new damage; a detour off it could create new tracks. So detours must not pull drivers off existing tracks, and "km inside habitat" is split into on-track and off-track.

**Spot-check version 2 facts (Update 3; exact GPX on January 2025 imagery).** Version 1's claim that the 4 northern crossings were on a graded track was only partly right:
- S01 (0.22 km) is on a graded track.
- S02 (3.08 km, route km 8.09–12.90) only partly follows a graded track.
- S03–S10 (3.73 km) are clearly off-track through shrubland.
- S11 (0.13 km) is unchecked.
- The GPX has 460 points over 106 km (median spacing 158 m; 316 m in S02).

**Rules:**
1. **New input layer "existing tracks":** GeoJSON **lines**, from `data/asab_tracks.geojson` (traced by the team) and/or drawn in the app with a new **"Draw existing track"** tool next to the no-go tool. Saved and loaded like the other drawn layers.
2. **Track corridor:** each line widened by **15 m each side in Al Dhafra mode** and **2 m each side in walking-test mode**. This is a setting. The 15 m is an [ASSUMPTION], recorded in `DECISIONS.md`.
3. **Cost:** a grid cell inside the track corridor costs 1, even if it is inside habitat.
4. **Split** route length inside habitat into:
   - **on-track** = habitat AND track corridor;
   - **off-track** = habitat AND NOT track corridor.
5. **Detours are suggested only for off-track stretches.** On-track sections are labelled **"On existing track: low added impact"**.
6. **Headline = km of habitat crossed off existing tracks.** Always show all three numbers together (total / on track / off track). Never hide the total. **Update 5:** use the "off existing tracks" headline only when at least one track is loaded. With no tracks loaded, the headline is "X km inside Critical Habitat" (in Test area mode, "X m inside test areas"), with the line "Existing tracks: none loaded, so the on/off-track split is not available".
7. **With no tracks loaded, the engine behaves exactly as before,** so check 2 (0.90 km, 108.8 km, 11 stretches) stays valid.
8. **Colour:** existing tracks are **grey dashed lines**. Not green, amber or red.

If `data/asab_tracks.geojson` doesn't exist yet, build and test the feature with a small made-up track crossing a made-up habitat square. A teammate is tracing the real tracks; the minimum is the east-west graded track through about 23.43–23.47°N within 1 km of the route.

### 5.4 Trip types in Milestone 3
| Trip type | In Milestone 3? |
|---|---|
| Known route: upload GPX or KML (several parts allowed), or **draw a route by tapping points** | **Yes, core** |
| Free roaming: no route, warnings only | **Yes** (cheap) |
| Destination only, where the app plans the whole route (wide search) | **No.** Postponed until a slope check exists, per Athar plan section 6.4 |

---

## 6. Screens and features for Milestone 3

**Core (must have):**
1. **Home map:**
   - satellite background, habitat in amber, no-go areas in purple hatching;
   - "Upload route" and "Draw route" buttons;
   - mode switch: **Al Dhafra** / **Test area**. **Update 5:** switching mode clears the loaded route, its detours, the check results and the live display. If a route is loaded, first ask "Switching mode clears the current route. Continue?".
   - **Demo default (Update 3):** when the Asab route is loaded, open the map on S03–S10 (about 23.33–23.43°N, 54.49–54.54°E), not S02.
2. **Route check:**
   - route sections inside habitat in red;
   - figures: total km, km inside habitat and %, number of habitat patches crossed, km within 200 m of habitat (**Update 5:** in Test area mode, "Within 25 m of test areas", the planning margin);
   - a **green "Checked: no habitat crossed"** result when the route crosses none;
   - a **data date notice:** "EAD habitat map based on 2011–2013 imagery."
   - **Sparse GPS warning (Update 3, core):** on route upload, compute the median and the 90th-percentile spacing between consecutive points. If the median spacing is over **50 m** [ASSUMPTION, in `DECISIONS.md`], show: "Sparse GPS track: one point every ~X m. Crossing figures are approximate, and the on-track/off-track split is unreliable." Show it in the route check results and in the trip report.
   - **Headline wording:** report total km inside habitat together with the on-track/off-track split. When the sparse GPS warning is active, don't present the split as a precise measurement.
3. **Detours:** run the engine and list each detour. For each one show:
   - habitat avoided (m or km);
   - **extra distance**;
   - **extra time**, at an adjustable average speed (default 40 km/h in Al Dhafra [ASSUMPTION, adjustable], 4.5 km/h walking);
   - **extra fuel in litres**, from consumption entered by the user (default 20 L/100 km [ASSUMPTION, labelled "estimate, edit me"]), plus AED only if the user enters a fuel price;
   - the label **"untested ground: check terrain"**.
   - **Update 6, both modes:** if the detour is more than 2 × the length of the section it replaces, the line "This detour is N times longer than the stretch it replaces. Check it carefully before accepting." Display only; the engine is unchanged.
4. **Detour review:** the original and the detour side by side on satellite imagery, with Accept and Reject buttons. Only accepted detours go into the revised route. **Update 6:** the review shows the same "times longer" line as the list.
5. **Drawing no-go areas:** the leader draws polygons. Detours never enter them.
   - **"Draw existing track"** tool next to the no-go tool (section 5.3). Route figures then show habitat km as total / on track / off track, with off track as the headline.
6. **Export:**
   - Before export, a **responsibility notice** the leader must tick: "I have checked terrain, access and conditions. Athar's detours are suggestions."
   - Then the revised route downloads as a GPX file.
7. **Test area mode:**
   - draw "test protected areas" (shown in amber, labelled clearly as test areas, never called Critical Habitat) and no-go areas;
   - **save and load them as GeoJSON**, so every tester gets the same areas;
   - import GeoJSON;
   - uses the walking settings (sections 5.2 and 7.2);
   - **Update 6, warning boxes on Check route** (warnings, not blocks), so testers do not set up a test that cannot work:
     - the route's start or end is within 25 m of a test area or no-go area: "Start is within 25 m of a test area: detours can't keep 25 m clear there. Move the point further away." ("End is …"; "Start and end are … Move the points further away." when both are near the same kind of area);
     - a test area is under 15 m across at its narrowest: "Test area X is only N m across: phone GPS error is 5–10 m, so alerts will be unreliable. Draw areas at least 20–30 m across.";
     - the route is shorter than 100 m: "Route is very short for a walking test (N m). Aim for 400–500 m.";
   - **Update 6, test areas that look accidental:** when loading or saving layers, ask about each test area more than 1 km across (its longest dimension) or more than 5 km from the others: "Test area X looks accidental: it is N km across / N km from the others. Delete it?". OK deletes it; Cancel keeps it. When more than 3 areas look accidental (for example a real habitat file loaded as test areas), one question lists them and offers to delete them all.
8. **Live mode** (section 7), including **recording the GPS track and exporting it as GPX**.
9. **Replay mode:** play back an uploaded GPX at an adjustable speed through live mode, so alerts can be shown without driving.

**Cut these first if time runs out, in this order:**
1. arriving-after-dark warning (sunset calculated from date and location; warn if the revised route probably finishes after sunset);
2. fuel-range check (warn if the total distance exceeds the fuel available minus a 25% reserve).

**Update 4:** both extras are built and accepted, as long as they stay off unless their inputs are entered (a planned start time for the sunset warning, the fuel available for the range check).

**Not in Milestone 3:** wide search, must-visit points, slope check, convoy sharing and QR codes, briefing page, Arabic interface, plant guide, legal summary, offline maps, community features, UAE-wide layers.

---

## 7. Live mode

### 7.1 What triggers what
| Trigger | What happens |
|---|---|
| Trip start ("Start trip" button) | Unlock sound, start GPS, start recording |
| Within **warning distance** of habitat or a no-go area, and heading toward it (direction from the last few GPS readings). **Walking test mode (Update 4):** within the warning distance, by distance only (heading from 5–10 m GPS error is unreliable at walking speed) | Sound + screen flash + large banner (+ vibration on Android). No reroute yet |
| Further than the **off-route distance** from the route for at least the **off-route time** | Alert + "Return to route": A* from the current position back to the route ahead, same costs, within the corridor |
| Inside habitat | Urgent alert + **shortest way out** (A* to the nearest cell outside habitat), then back to the route |
| GPS reading's reported accuracy worse than the **accuracy limit** | Show "Weak GPS"; ignore that reading for off-route decisions |
| Less than the **cooldown** since the last reroute | Don't reroute again yet |
| Within the **arrival distance** of the end | Trip finished → summary |

Free-roaming mode uses only the habitat warning and the inside-habitat rows.

### 7.2 Settings
| Setting | Al Dhafra | Walking test |
|---|---|---|
| Warning distance | 500 m (Athar plan: early enough that no sudden turns are needed) | 15 m, distance only (Update 4; team decision after check 7, 14 Dec 2026) |
| Readings in a row needed for a warning or an inside alert | 1 | 3 (Update 4; confirmed by the team after check 7, 14 Dec 2026) |
| Off-route distance / time | 75 m for 10 s | 20 m for 5 s (Update 5) [ASSUMPTION]. Safe because routes keep 25 m from areas and the 15 m area warning still fires before anyone reaches an area |
| GPS accuracy limit | 30 m | 15 m |
| Cooldown between reroutes | 15 s | 5 s |
| Arrival distance | 50 m | 12 m, so trips auto-finish despite GPS error (Update 4) [ASSUMPTION] |

### 7.3 Trip summary
Shows distance travelled, metres inside habitat or test areas, number of warnings, number of reroutes, and a GPX export. Shows the sparse GPS warning (section 6, item 2) when the recorded or replayed track's median point spacing is over 50 m (Update 3).

The app's own number is for display only. The **official figure** comes from running `route_habitat_check.py` on the exported GPX.

### 7.4 Phone differences [Verified: W3C implementation report, last checked April 2026]
- **iPhone:** no browser supports web-page vibration. Alerts are sound + screen flash + banner. Sound only plays after a user tap, which the "Start trip" button provides.
- **Android:** vibration works. Use it alongside sound.
- **Keep the screen awake** with the Screen Wake Lock API where it's available. [Unverified] Check whether it's supported on each phone; if not, show "Keep screen on" advice.
- GPS needs **HTTPS**. GitHub Pages provides it. Plain `http://<laptop-ip>` on Wi-Fi will **not** get GPS on phones.
- **Safety:** the driver never reads the screen while moving. Show "Passenger operates the phone" on the Start screen in Al Dhafra mode.

---

## 8. Look and data honesty (Athar plan section 7.4)

**Colours:**
- Critical Habitat in **amber**.
- Route sections inside habitat in **red**.
- No-go areas in **purple hatching**.
- **Green only means "fine"** (the "checked" result).
- Test protected areas: amber + dashed outline + the label "Test area (not real habitat)".
- Existing tracks: **grey dashed lines** (section 5.3).

**Every map shows:** a legend, a scale bar, a north arrow, and the attribution line for EAD and the imagery provider. **Update 5:** the legend starts collapsed on screens narrower than 600 px (tap "Legend" to open) and open on wider screens.

**Labels:**
- Only EAD data is ever called "Critical Habitat".
- Results state that a GPS track cannot show whether a vehicle followed an existing track.

**Satellite imagery (Update 4):** esri-leaflet's terms require Esri content to be licensed with an API key or ArcGIS identity, and the World Imagery item is under the Esri Master License Agreement, so the published app must **not** use the keyless World_Imagery tile URL.
- Use the **Esri Basemap Styles service** (imagery style) through esri-leaflet, with the API key read from `app/config.js`.
- The key is an ArcGIS Location Platform key with only the basemap privilege, restricted to the referrer `https://sifanahabtamu4.github.io/*`, with pay-as-you-go disabled.
- If the key is missing or a request fails, switch automatically to OpenStreetMap and show: "Satellite imagery unavailable; showing street map".
- Esri attribution exactly as esri-leaflet adds it.

**Never claim** that a habitat edge is accurate to the metre. The data must be "used appropriately for the scale of mapping".

---

## 9. Checks: each must pass before saying anything is "done"

Report each check's actual numbers.

1. **Cut habitat data:** `route_habitat_check.py` gives 7.16 ± 0.02 km on the Asab GPX against both the full and the cut data.
2. **Engine match:** the browser engine run on the Asab GPX with the Al Dhafra settings gives habitat **0.90 ± 0.05 km**, length **108.8 ± 0.2 km**, and **11 stretches**. If it differs, find out why by comparing stretch by stretch with `detour_suggest.py`. Don't adjust the settings until the numbers happen to match.
3. **Independent confirmation:** export the browser engine's revised route as GPX, then run `route_habitat_check.py` on it. It must agree with check 2.

   **3b. Existing tracks (section 5.3).** Report actual numbers for each:
   1. **No tracks loaded:** results identical to check 2.
   2. **Tracks loaded, original Asab route:** report total, on-track and off-track km. On-track + off-track must equal the total within ±0.01 km.
   3. **Independent confirmation in Python, not with the app's code:** build `habitat.difference(tracks widened by 15 m)` with shapely, run `route_habitat_check.py` with it, and its `inside_km` must equal the app's off-track km within ±0.05 km.
   4. **With tracks loaded,** no detour may start or end on an on-track stretch.
   5. **Report** off-track km before and after detours, plus the extra distance.
   6. **Sparse GPS (Update 3):** on the Asab GPX, the app reports median spacing **158 m ± 5 m**, and the sparse GPS warning appears.
4. **Six practice routes** (Athar plan section 11), each with its expected result written down **before** running:
   - one that crosses habitat;
   - a clean one (green result);
   - an edge case (touches the habitat border);
   - a two-part GPX;
   - a KML;
   - a broken file (clear error message).

   These can be made-up routes near Asab. Commit them under `tests/`; they aren't third-party data.
5. **Made-up test cases:**
   - a square area on a straight route → the detour goes around it. Because cells are habitat by cell centre and the path is simplified as in `detour_suggest.py`, it can clip the corners by up to about one cell (Update 4; the reference gives 400 m → 26 m inside, extra 224 m);
   - a destination surrounded by habitat → shortest crossing plus a warning;
   - a gap between two habitat areas → closed only when no cell centre falls inside it. Gaps under about one cell may be closed or open depending on where the grid falls; wider gaps are open (Update 4; the reference closes 10 and 20 m gaps and opens 30, 40 and 60 m gaps);
   - no detour within the max extra → "No safe detour found".
6. **Phones:** open the GitHub Pages link on **one iPhone and one Android**. Check GPS, sound, banner and recording on each. On Android also check vibration.
7. **Walking settings, desk test:** replay a made-up walk with random GPS error of 5–10 m along a test route. Expect no false off-route alerts, and a warning when the walk heads into an area. If this fails, adjust the walking settings and report the change.
   **Acceptance (Update 4):** 0 false inside alerts in 40 runs; on average 1 or fewer false warnings per correctly followed walk with drifting GPS error; a warning before entering an area in at least 19 of 20 deliberate approaches; the replay auto-finishes. If the settings can't meet this, report the trade-off with numbers and propose values.
   **Acceptance (Update 5):** follow-route scenarios include walker wobble of 1.5 m and 3 m on top of drifting GPS error. For every follow-route scenario: at most 1 of 20 runs with a false off-route alert, 0 false inside alerts, at most 1 false warning per walk on average. Deliberate approaches: warned before entering in 20 of 20.
8. **The whole flow,** done once start to finish in Test area mode on a phone before Monday's testers arrive.
9. **Mode switch (Update 5):** load practice route 1 in Al Dhafra mode and switch to Test area mode. Expect the question "Switching mode clears the current route. Continue?"; Cancel keeps the route and mode; OK clears the route, detours, check results and live display, and no "Checked: no test area crossed" result appears.
10. **Test area guards (Update 6):** made-up cases in `tests/cases/u6_*`, each loaded on its own in Test area mode. The loop case gives a detour about 1.2 × the stretch it replaces (2.8 × before the fix). Each warning box appears on its own case (ends near, small area, short route). The accidental-areas file asks on load and on save (Cancel keeps, OK deletes). The long-detour case shows the "times longer" line in the detour list and in the review. The example test areas with the straight walk show no guard box.

---

## 10. Test A: the walking test (guaranteed). Test B (expert driver) is unconfirmed.

**Testers:** at least 2 people **from outside the team** (roles only, no names). Team members run the session and film it.

**Location requirements:**
- open sky, away from tall buildings;
- each test area at least about 20–30 m across (Update 4). Areas must be at least about 60 m apart if the route should pass between them; closer areas merge into one zone that the route goes around. With the 25 m planning margin, areas 50 m apart give zones that just touch;
- a walk of about 400–500 m (Update 4);
- start and end points at least 25 m from every test area and no-go area (Update 6): detours cannot keep 25 m clear of an area the route itself starts or ends next to;
- areas visible on satellite (lawns, sand);
- no cars, and permission to be there.

**Before the session (team):** draw 3–4 test protected areas and 1 no-go area so that the straight line from start to end crosses them. Save the GeoJSON file.

**Each tester, about 20 minutes:**
1. **Asab demo (laptop, about 5 minutes):** the tester uploads the Asab GPX (from the team's laptop, not from the repo), looks at the crossings, reviews 2 detours (accept or reject) and reads the numbers.
2. **Plan (phone, about 5 minutes):** load the test areas, draw a route from start to end, check it, review the detours, tick the notice and export.
3. **Walk (about 10 minutes):** follow the revised route in live mode. Halfway, a team member asks the tester to walk toward an area; the warning and reroute should follow.

**Record:**
- the screen recording and a video of the walk (the "working core" link);
- the exported GPX → `route_habitat_check.py` (run with the test-area GeoJSON as the "habitat" input) → metres inside;
- whether each task succeeded;
- detours accepted or rejected;
- the answers to: (1) Did the warning come early enough? (2) Would you trust and follow the detour? (3) What's missing?

**Limitation to state honestly in the submission:** the testers are not off-road drivers, so whether the detours are drivable hasn't been tested. Test B, if it happens, covers that.

---

## 11. Repo and publishing rules

- **Extend `.gitignore` to cover:** `routes/`, `habitat/`, `*.gpx` outside `tests/`, `*.kml` outside `tests/`, `.env`.
  - The current `.gitignore` excludes **all** `*.gpx`, `*.kml` and `*.geojson` files. Add exceptions for `data/asab_habitat.geojson`, `data/asab_tracks.geojson` (Update 2), `data/test_areas/*.geojson` and `tests/**`. Show the final `.gitignore` before committing.
- The repo was created empty on GitHub. The zip's existing files (`analysis/`, `docs/`, `.gitignore`) are the first commit.
- **Before every push:** run `git status` and `git diff --stat`, show them, and wait for a yes.
- **Turn on GitHub Pages:** Settings → Pages → Deploy from branch → `main` / root. Then check that the link loads over HTTPS.
- The README must include: what Athar does, how to run it, the Pages link, data credits (EAD, imagery, Copernicus if slope is ever added), and the limitations (2011–2013 data; detours not checked for terrain).
- **README note on the imagery key (Update 4):** why the key is public (a referrer-restricted client key with no billing) and what happens if the free tier runs out (imagery off, street-map fallback).
- **Asab result wording in README and docs (Update 3):** "7.16 km inside habitat; about 0.2 km on a graded track, about 3.1 km in a stretch that partly follows one, about 3.7 km clearly off-track through shrubland."
- `docs/habitat-spot-check.md` is copied from the tatweer folder (version 2, Update 3).

---

## 12. Timeline
| When | What |
|---|---|
| Sun night → Mon noon | Sections 4 and 5 + checks 1–5; core screens |
| Mon early afternoon | Live mode + test mode; checks 6–8; publish to Pages |
| Mon afternoon/evening | Test A with 2 or more outside testers; video |
| Tue | Fix what testers found; write the "What works" text (2,000 characters maximum); submit by about 18:00 |

---

## 13. Still unverified (don't present any of these as fact)
- That EAD layer 147 may be redistributed (the licence requires credit but doesn't explicitly grant redistribution).
- ~~Whether Esri World Imagery's terms allow this use.~~ Settled by Update 4: imagery through the Basemap Styles service with an API key (section 8). Still unverified: whether the free tier is enough for the demo and testing.
- Phone GPS accuracy at the test site.
- The default off-road speed (40 km/h) and fuel consumption (20 L/100 km).
- Screen Wake Lock support on the testers' phones.
- Whether the detours are drivable (no terrain or slope check yet).
- The habitat map's age: 2011–2013 imagery. A satellite spot-check of 10–20 crossing points is a non-code task for a teammate.
- The existing-track corridor width of 15 m each side (section 5.3).
- Whether tracing tracks from Esri imagery is allowed by its terms. If not, check OpenStreetMap for the same tracks (ODbL, with credit).
- Whether the 2020 driver actually drove on the existing track (check 3b, part 2, answers this).
