# Athar: off-road route check for Al Dhafra

**Team TriplePoint · Tatweer Hackathon Edition 2 · Track 1: Environment · Milestone 3 "Working core"**

| | |
|---|---|
| **Live demo** | https://sifanahabtamu4.github.io/track1_environment/milestone3/ (works on phone and laptop; GPS needs the HTTPS link). On 18 Dec 2026 this version moved into `milestone3/`; the repository root now serves the final app. |
| **Demo video** | Link in the Milestone 3 submission form |
| **Code** | This repository. Static web app: no install, no server code |
| **Testing** | Tested on 15 Dec 2026 by real people outside the team, on their own devices. Results are in the Milestone 3 submission |

## What Athar does

Off-road convoys in Al Dhafra often drive straight through Critical Habitat (desert shrubland) without knowing it. One convoy leader's route is followed by 10–20 vehicles, so Athar helps that leader choose a better route **before** and **during** the trip.

## What works today (the working core)

1. **Check a route.** Upload a GPX or KML file, or draw a route on the map. Athar shows in red where it crosses EAD Critical Habitat (EAD layer 147), and for how far.
2. **Suggest detours.** Short detours that rejoin the route, shown side by side like a maps app: the blue Athar route and the grey original.
3. **You decide.** Tap a numbered circle to accept or reject each detour, then export the revised route as GPX.
4. **Warn while driving.** A live trip, or a preview from the route start, warns with a banner, a sound and vibration before habitat or a no-go area.
5. **Roads crossed like a car would.** If a route crosses a major road, Athar sends it round the nearest roundabout or junction instead of straight over (OpenStreetMap roads).
6. **Test field mode.** Anyone can try the whole flow where they are: add a test field, drop shrubs (pretend habitat), no-go areas and dunes, draw a route and preview the trip. The map starts empty on every refresh; checked routes stay under **Saved routes** in that browser.

**Simulation, stated clearly:** testers were not in Al Dhafra. The Al Dhafra part uses real EAD habitat data and a real GPS drive (Asab to Hameem). The test field uses made-up shrub areas near the tester, and the trip preview is a simulation.

## Try it in 2 minutes

1. Open the live demo and tap **Test field** at the top.
2. Tap **Field** in the bottom bar, then tap the map to place a test field (or tap the target button to go to where you are first).
3. Drag **Shrubs** into the field.
4. Open the panel and tap **Route A → C**. Red shows where the route crosses the shrubs.
5. Tap the **numbered circle** on the blue route and accept the detour.
6. Press **Start**, then **Preview from route start**, and watch the warnings.

## The evidence: one real drive

The 2020 Asab to Hameem exploration drive (Wikiloc GPX, not included in this repository) crosses **7.16 km inside habitat; about 0.2 km on a graded track, about 3.1 km in a stretch that partly follows one, about 3.7 km clearly off-track through shrubland.** The track facts come from the satellite spot-check in [docs/habitat-spot-check.md](docs/habitat-spot-check.md).

With all 11 suggested detours accepted, habitat driven falls from **7.16 km to 0.90 km**, and the route grows from **106.1 km to 108.8 km**. The browser engine gives the same 11 detours as the team's Python engine ([analysis/detour_suggest.py](analysis/detour_suggest.py)), and the exported GPX re-measured with [analysis/route_habitat_check.py](analysis/route_habitat_check.py) gives 108.8 km and 0.90 km. Details: [tests/README.md](tests/README.md).

That GPS file has only one point every ~158 m (median), so the app shows a **sparse GPS warning**: crossing figures from it are approximate, and its on-track/off-track split is unreliable.

## How to use it (full detail)

1. Open the live app. **Al Dhafra** mode loads EAD Critical Habitat for the Asab demo area (54.25–54.60°E, 22.87–23.53°N). Routes outside that area are flagged as not checked.
2. **Upload route** (GPX or KML; several parts are fine) or **Draw route**. Optionally draw **no-go areas** and **existing tracks**.
3. **Check** shows the habitat figures and warnings. **Detours** lists each suggestion with habitat avoided, extra distance, extra time and fuel (estimates you can edit), and the label "untested ground: check terrain".
4. **Export**: tick the responsibility notice, then download the revised route (accepted detours only).
5. **Live**: press **Start trip** (this also enables sound). In Al Dhafra mode the passenger operates the phone. **Replay** plays a GPX through live mode without driving.

**Test area mode:** draw test areas and a no-go area (or press "Load example test areas"), save them as GeoJSON so every tester gets the same areas, and walk the revised route in live mode. Phone GPS is only accurate to about 5–10 m, so in this mode detours keep 25 m clear of test areas and no-go areas, the warning comes within 15 m of an area (by distance, not heading), alerts need 3 GPS readings in a row, a walker counts as off route after 20 m for 5 s, and a trip finishes within 12 m of the end. Switching between Al Dhafra and Test area mode clears the loaded route (the app asks first); drawn shapes stay with their mode. Test areas should be 20–30 m across, on a walk of about 400–500 m. Areas must be at least about 60 m apart if the route should pass between them; closer areas merge into one zone that the route goes around. Start and end the route at least 25 m from every area. The app warns when a route end is within 25 m of an area, when an area is under 15 m across or when the route is under 100 m, and asks before keeping a test area that looks drawn by accident (more than 1 km across, or more than 5 km from the others). In both modes, a detour more than twice as long as the stretch it replaces is flagged for a careful check.

## Run it locally

It is a static site with no build step and no server code. Serve the folder with any static file server, for example:

```
python -m http.server 8000
```

Then open http://localhost:8000. Phone GPS only works over HTTPS, so use the GitHub Pages link on phones. Leaflet, esri-leaflet, esri-leaflet-vector, proj4js and Turf.js load from jsdelivr, with integrity hashes. Satellite imagery only loads on the GitHub Pages address (see below); locally the app shows the street map.

### Satellite imagery and the public API key

Satellite imagery comes from the **Esri Basemap Styles service** (imagery style) through esri-leaflet, using the API key in [app/config.js](app/config.js). Esri's terms require Esri content to be used with an API key, so the app does not use Esri's keyless tile address.

The key is visible to anyone, as every key in a web page is. That is acceptable because it is a **client key** on a free ArcGIS Location Platform account:
- it has **only the basemap privilege**;
- it only works for pages served from **https://sifanahabtamu4.github.io/** (requests from any other address are refused; checked 14 Dec 2026);
- **pay-as-you-go is disabled**, so it cannot run up a bill.

If the key stops working (for example, the free tier runs out, or the key is revoked), the app switches automatically to the OpenStreetMap street map and shows "Satellite imagery unavailable; showing street map". Everything else keeps working.

The route engine runs in a Web Worker, in UTM zone 40N (EPSG:32640) like the Python scripts. The engine tests and checks are in [tests/](tests/README.md). The Python analysis is in [analysis/](analysis/README.md).

## Data and credits

- **Critical Habitat data:** Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline Habitat Mapping project, via Abu Dhabi Spatial Data Infrastructure (layer 147). Based on 2011–2013 imagery.
  `data/asab_habitat.geojson` is EAD layer 147 cut to the Asab demo area, not simplified ([analysis/prepare_asab_habitat.py](analysis/prepare_asab_habitat.py)).
- **Satellite imagery:** Esri, through the Basemap Styles service (imagery style). The map shows Esri's attribution as esri-leaflet adds it ("Powered by Esri" and the imagery sources).
- **Street map (alternative and fallback layer):** © OpenStreetMap contributors.
- **Libraries:** Leaflet, esri-leaflet, esri-leaflet-vector (includes MapLibre GL JS), proj4js, Turf.js.

## Limitations

- Road crossings use OpenStreetMap roads, downloaded live. Where a route crosses a major road, it is redrawn to go round the nearest roundabout or junction like a car would (see `DECISIONS.md`). If the road map does not load, the app says the roads were not checked.

- The habitat map is based on **2011–2013 imagery**. The spot-check of the Asab crossings on January 2025 imagery found shrubs present at 11 of 15 points, sparse at 3 and unclear at 1; other areas have not been checked.
- Habitat edges are **not accurate to the metre**. The data must be used appropriately for the scale of mapping.
- The detour engine assigns habitat to grid cells by cell centre, so a detour can clip habitat edges by up to about one cell (25 m in Al Dhafra), and gaps narrower than 2 cells are not always closed. Reported km figures are still measured against the exact habitat shapes.
- **Detours are not checked for terrain, slope, fences or access.** Every detour is a suggestion on untested ground, and the leader must confirm it before export.
- A GPS track **cannot show whether a vehicle followed an existing track**. Sparse GPS files make the on-track/off-track split unreliable.
- The 15 m existing-track corridor, the 40 km/h average speed and the 20 L/100 km fuel use are assumptions (see [DECISIONS.md](DECISIONS.md)).
- Phone GPS error is about 5–10 m. Test area mode allows for it (25 m planning margin, 15 m distance-only warning, 3 readings per alert). In the desk test, a walker heading straight into an area was warned before entering in 20 of 20 runs with each GPS error model (median 8–9 s before), and a walker following the revised route got no false inside alerts and 1 false warning in 40 runs. With 1.5 m or 3 m of walker wobble added, there were no false off-route alerts in 20 runs each. Real phones have not been tested yet.
- The app's live-trip numbers are for display. The official figure comes from running `analysis/route_habitat_check.py` on the exported GPX.

## Repository layout

```
index.html, app/           the web app (UI, Web Worker, engine, live mode)
data/                      clipped EAD habitat, example test areas
analysis/                  Python: habitat check, reference detour engine, data preparation
docs/                      habitat analysis and satellite spot-check
tests/                     practice routes, made-up cases, check scripts and results
BUILD_SPEC.md              the build specification
DECISIONS.md               every assumption and decision made while building, with its reason
```
