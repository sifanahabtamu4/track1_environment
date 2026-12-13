# Athar: off-road route check for Al Dhafra

**Team TriplePoint · Tatweer Hackathon Edition 2 · Track 1: Environment · Milestone 3 "Working core"**

**Live app:** https://sifanahabtamu4.github.io/track1_environment/ (open it on a phone; GPS needs this HTTPS link)

Athar is a phone-friendly web app for off-road convoy leaders. One leader's route choice is followed by 10–20 vehicles, so the leader is the person to reach. Athar:

- **checks a route** (GPX or KML upload, or drawn by tapping on the map) against EAD Critical Habitat (EAD habitat layer 147), and shows where the route crosses habitat and for how far;
- **splits habitat crossings into on-track and off-track** when existing tracks are loaded. Driving on an existing track adds little new damage, so the headline is habitat crossed **off** existing tracks. The total is always shown too;
- **suggests detours** that stay close to the driver's own route, and never suggests one for a stretch that is on an existing track;
- **lets the leader review every detour** side by side on satellite imagery, accept or reject it, and export the revised route as GPX;
- **warns while driving** (live mode): sound, screen flash, banner and vibration (Android) when heading toward habitat or a no-go area, when off the route, and when inside habitat, with the shortest way out;
- has a **Test area mode** with walking settings, for testing the whole flow on foot with made-up test areas (they are never called habitat).

## The evidence: one real drive

The 2020 Asab to Hameem exploration drive (Wikiloc GPX, not included in this repository) crosses **7.16 km inside habitat; about 0.2 km on a graded track, about 3.1 km in a stretch that partly follows one, about 3.7 km clearly off-track through shrubland.** The track facts come from the satellite spot-check in [docs/habitat-spot-check.md](docs/habitat-spot-check.md).

With all 11 suggested detours accepted, habitat driven falls from **7.16 km to 0.90 km**, and the route grows from **106.1 km to 108.8 km**. The browser engine gives the same 11 detours as the team's Python engine ([analysis/detour_suggest.py](analysis/detour_suggest.py)), and the exported GPX re-measured with [analysis/route_habitat_check.py](analysis/route_habitat_check.py) gives 108.8 km and 0.90 km. Details: [tests/README.md](tests/README.md).

That GPS file has only one point every ~158 m (median), so the app shows a **sparse GPS warning**: crossing figures from it are approximate, and its on-track/off-track split is unreliable.

## How to use it

1. Open the live app. **Al Dhafra** mode loads EAD Critical Habitat for the Asab demo area (54.25–54.60°E, 22.87–23.53°N). Routes outside that area are flagged as not checked.
2. **Upload route** (GPX or KML; several parts are fine) or **Draw route**. Optionally draw **no-go areas** and **existing tracks**.
3. **Check** shows the habitat figures and warnings. **Detours** lists each suggestion with habitat avoided, extra distance, extra time and fuel (estimates you can edit), and the label "untested ground: check terrain".
4. **Export**: tick the responsibility notice, then download the revised route (accepted detours only).
5. **Live**: press **Start trip** (this also enables sound). In Al Dhafra mode the passenger operates the phone. **Replay** plays a GPX through live mode without driving.

**Test area mode:** draw test areas and a no-go area (or press "Load example test areas"), save them as GeoJSON so every tester gets the same areas, and walk the revised route in live mode.

## Run it locally

It is a static site with no build step and no server code. Serve the folder with any static file server, for example:

```
python -m http.server 8000
```

Then open http://localhost:8000. Phone GPS only works over HTTPS, so use the GitHub Pages link on phones. Leaflet, proj4js and Turf.js load from jsdelivr, with integrity hashes.

The route engine runs in a Web Worker, in UTM zone 40N (EPSG:32640) like the Python scripts. The engine tests and checks are in [tests/](tests/README.md). The Python analysis is in [analysis/](analysis/README.md).

## Data and credits

- **Critical Habitat data:** Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline Habitat Mapping project, via Abu Dhabi Spatial Data Infrastructure (layer 147). Based on 2011–2013 imagery.
  `data/asab_habitat.geojson` is EAD layer 147 cut to the Asab demo area, not simplified ([analysis/prepare_asab_habitat.py](analysis/prepare_asab_habitat.py)).
- **Satellite imagery:** Esri World Imagery. Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community. Powered by Esri.
- **Map tiles (alternative layer):** © OpenStreetMap contributors.
- **Libraries:** Leaflet, proj4js, Turf.js.

## Limitations

- The habitat map is based on **2011–2013 imagery**. The spot-check of the Asab crossings on January 2025 imagery found shrubs present at 11 of 15 points, sparse at 3 and unclear at 1; other areas have not been checked.
- Habitat edges are **not accurate to the metre**. The data must be used appropriately for the scale of mapping.
- **Detours are not checked for terrain, slope, fences or access.** Every detour is a suggestion on untested ground, and the leader must confirm it before export.
- A GPS track **cannot show whether a vehicle followed an existing track**. Sparse GPS files make the on-track/off-track split unreliable.
- The 15 m existing-track corridor, the 40 km/h average speed and the 20 L/100 km fuel use are assumptions (see [DECISIONS.md](DECISIONS.md)).
- Phone GPS error is about 5–10 m. In Test area mode, alerts near the edge of a test area can fire while the walker is correctly following a detour that passes close to it.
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
