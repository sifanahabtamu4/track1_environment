# Athar أثر: Guide for the Judges

Team TriplePoint · Track 1: Environment

Athar checks an off-road route against the Environment Agency – Abu Dhabi (EAD) Critical Habitat map, suggests short detours around it, shares the checked route with the convoy by QR code, and warns the driver by voice on the way.

| What | Where |
|---|---|
| **Live app** (phone or laptop, no sign-in) | https://sifanahabtamu4.github.io/track1_environment/ (add `?guide=1` for the first-use guide) |
| **Field test video** (live GPS, in this repository) | [Play](https://sifanahabtamu4.github.io/track1_environment/media/athar-field-demo.mp4) · [media/athar-field-demo.mp4](media/athar-field-demo.mp4) |
| **Desktop demo video** (the app on a laptop, in this repository) | [Play](https://sifanahabtamu4.github.io/track1_environment/media/athar-desktop-demo.mp4) · [media/athar-desktop-demo.mp4](media/athar-desktop-demo.mp4) |
| **Test report (PDF, in this repository)** | [Athar_Milestone3_Report.pdf](https://github.com/sifanahabtamu4/track1_environment/blob/main/home/Athar_Milestone3_Report.pdf) |
| **Demo video, test report, survey results** | [Team Google Drive folder](https://drive.google.com/drive/folders/1RVcE-g2AOxeK4RA_R__iCme9d2dfizes?usp=sharing) |
| **Try it yourself in 2 minutes** | [DEMO.md](DEMO.md) |
| **Route bulletin** (four official DCT routes measured) | [audit.html](https://sifanahabtamu4.github.io/track1_environment/audit.html) |
| **Full overview** | [README.md](README.md) |

---

## 1. The MVP working

Athar is software only: there is no hardware. Everything below can be opened and tried in the live app.

<p>
<img src="img/readme/route-check.webp" width="19%" alt="Route checked against EAD habitat">
<img src="img/readme/detour.webp" width="19%" alt="A detour: red is the old line, blue is Athar's detour">
<img src="img/readme/receipt.webp" width="19%" alt="Route receipt">
<img src="img/readme/share.webp" width="19%" alt="QR code to share the route with the convoy">
<img src="img/readme/warning.webp" width="19%" alt="Spoken warning with the way out">
</p>

From left to right: a route checked against EAD habitat, one suggested detour, the route receipt, the convoy QR code, and a live warning with the way out.

<a href="https://sifanahabtamu4.github.io/track1_environment/media/athar-field-demo.mp4"><img src="media/athar-field-demo.jpg" width="270" alt="Field test video: a team member walks toward shrubs and a no-entry area with Athar on a tablet; play button"></a>

**Field test with live GPS (2 min 41 s):** a team member walks with Athar on a tablet toward shrubs and a no-entry area drawn in Practice mode. Athar warns before the area, shows the detour, and draws the way out after he walks in. [Play the video](https://sifanahabtamu4.github.io/track1_environment/media/athar-field-demo.mp4) (opens in the browser) · [file in the repository](media/athar-field-demo.mp4)

<a href="https://sifanahabtamu4.github.io/track1_environment/media/athar-desktop-demo.mp4"><img src="media/athar-desktop-demo.jpg" width="424" alt="Desktop demo video: Athar on a laptop; play button"></a>

**The app on a laptop (4 min 50 s):** a screen recording of the live app, from the start screen to checking a route, choosing detours and driving it. [Play the video](https://sifanahabtamu4.github.io/track1_environment/media/athar-desktop-demo.mp4) (opens in the browser) · [file in the repository](media/athar-desktop-demo.mp4)

**Measured on real routes** (route line against EAD's mapped habitat polygons):

| Route | Habitat crossed | With Athar's detours | Extra driving |
|---|---|---|---|
| Asab to Hameem, a real recorded drive, 106.1 km | 7.16 km | 0.90 km (−87%) | +2.68 km |
| Al Remah, official DCT route, 95.1 km | 13.71 km | 5.60 km with "Use all" (−59%) | +165 m |
| All four official DCT routes, 411.89 km | 29.42 km | 3.72 km if every detour is passable (−87%) | +5.62 km |

How to reproduce these: section 3 below, and the [route bulletin](audit.html).

**Satellite check of the old plant map** (Google Earth Engine, Sentinel-2 images, Feb–Apr 2025–26, run on 18 Dec 2026): **949 of 959** mapped plant areas in the Asab area are still greener than the non-habitat sand within 250 m (median difference 0.037 NDVI), including all 18 areas crossed by the Asab to Hameem drive. Over 2019–2026, 889 of 969 areas are stable, 31 show a possible decline and 49 a possible recovery. These are relative signals from 10 m images, not a ground survey. Results: `monitor_data.json`, `monitor_patches.json`; the app shows them on the route card in the Asab area.

---

## 2. How it works

### Data flow

```mermaid
flowchart LR
  A[Route in<br/>GPX / KML file, drawn line,<br/>DCT trail or typed place] --> B[Route check<br/>engine.js analyse]
  H[(EAD habitat layers<br/>live from ADSDI:<br/>147 shrubland, 148 tree cover,<br/>132 burqas + measured layers)] --> B
  B --> C[Detour search<br/>grid A* around habitat<br/>engine.js detourForSection]
  E[(Elevation tiles<br/>about 30 m)] --> D[Terrain check<br/>features.js terrainOf]
  C --> D
  D --> F{Leader accepts<br/>or rejects each detour}
  F --> G[Revised route<br/>engine.js revise]
  G --> R[Receipt and<br/>GPX export]
  G --> Q[QR code / link<br/>route stored in the link]
  Q --> P[Follower's phone<br/>re-checks the route]
  G --> L[Live drive<br/>live.js LiveSession:<br/>warnings, way out, voice]
  P --> L
  L --> T[Trip report and<br/>field reports]
  S[(Sentinel-2 via<br/>Google Earth Engine)] --> M[Satellite check<br/>monitor/run_monitor.py]
  M --> N[monitor_data.json,<br/>monitor_patches.json]
  N --> R
```

### How the data is structured

| Data | Form | Where |
|---|---|---|
| Route | One or more lines of points, converted to UTM metres for measuring (proj4) | `geo.js`, `engine.js` |
| Habitat | GeoJSON polygons from EAD's public ArcGIS service, fetched for the route's area and cached; offline copies for the Asab area and a simplified copy of the emirate | `services.js`, `asab_exact.js`, `habitat_overview.js` |
| Check result | Total length, length inside habitat, stretches inside habitat, and one suggested detour per stretch (detour line, metres saved, extra metres, terrain flag) | `engine.js` `analyse` |
| Shared route | The approved route encoded inside the link after `#r=`; nothing is uploaded or stored on a server | `features.js` `shareLink` |
| Field reports | Photo, GPS position and note, kept on the phone (IndexedDB) and exported as GeoJSON | `features.js` |
| Satellite flags | Vegetation index per habitat patch, compared over seasons (stable, possible decline, possible recovery) | `monitor/run_monitor.py` → `monitor_data.json`, `monitor_patches.json` |

---

## 3. Technical notes

### How the code is organised

| File | What it does |
|---|---|
| `index.html`, `app.js`, `style.css`, `i18n.js` | The app: map, route card, receipt, trip and warnings, English and Arabic text and voice |
| `engine.js` | Route check and detour search: rasterises habitat into a grid along the route and runs A* to find the shortest way round each stretch, then simplifies the line |
| `geo.js` | Geometry: distances, point-in-polygon, line splitting, GPX/KML reading and writing |
| `live.js` | `LiveSession`: follows GPS fixes, decides when to warn, detects being inside an area, computes the way out and the way back to the route |
| `services.js`, `roads.js` | EAD habitat layers, routing on real roads, place search, elevation |
| `features.js`, `guide.js`, `sw.js` | QR sharing, field reports, trip report, terrain check, ground checklist, first-use guide, offline cache |
| `circuits.js`, `audit.html` | Official DCT trails and the route bulletin |
| `monitor/`, `.github/workflows/satellite-flags.yml` | Satellite check in Google Earth Engine, run by GitHub Actions |
| `milestone3/` | The Milestone 3 version, the Python analysis scripts and the automated checks |

### How to run it

- **The app:** open the live link. To run it locally, it is a static site with no build step:
  ```
  git clone https://github.com/sifanahabtamu4/track1_environment
  cd track1_environment
  python -m http.server 8000
  ```
  Then open http://localhost:8000.
- **Automated checks** (Node), on made-up test routes that ship with the repository:
  ```
  cd milestone3/tests
  npm install
  node check4_5_cases.js        # six practice routes and detour edge cases
  node check7_walking_desk.js   # live warnings replayed with simulated GPS error
  ```
  Both were re-run on 19 Dec 2026 from a fresh `npm install` and finished without errors, with the results listed in the checks' README. The checks load `engine.js`, `geo.js` and `live.js` from `milestone3/app/js/`, which are identical to the live app's files. Expected results were written before running, in [milestone3/tests/EXPECTED.md](milestone3/tests/EXPECTED.md). All checks and their results: [milestone3/tests/README.md](milestone3/tests/README.md).
- **Independent check in Python:** [milestone3/analysis/route_habitat_check.py](milestone3/analysis/route_habitat_check.py) measures any GPX or KML route against the EAD habitat download, without using the app's code. The engine and the Python script agree on the Asab to Hameem drive (check 2: all 11 detours identical). Setup and the habitat download link: [milestone3/analysis/README.md](milestone3/analysis/README.md).
- **Satellite check:** `monitor/run_monitor.py` uses a Google Earth Engine service account registered for non-commercial use. It ran on 18 Dec 2026 (the two "Update satellite flags" commits) and is set to run monthly once the Earth Engine key is added as a repository secret; the key is never stored in the code. It can also be run by hand: set `EE_PROJECT` and sign in to Earth Engine, then `python monitor/run_monitor.py`.

---

## 4. What is new, and where to see it

| What is new | Where to see it in the app | Where in the code |
|---|---|---|
| Checks the driver's **own route** against EAD's official Critical Habitat layers, live, for the whole emirate | Pick **Al Remah** in Desert mode, or open a GPX file | `services.js` (layers 147, 148, 132), `engine.js` `analyse` |
| Suggests the **smallest detour** for each stretch and shows its cost; the leader accepts each one | The detour list on the route card | `engine.js` `detourForSection`, `revise` |
| Holds back detours that look **steeper** than the stretch they replace | "Steep" note on the route card | `features.js` `terrainOf` |
| Gives the **whole convoy** the checked route with one QR code, with no server | **Share** on the route card | `features.js` `shareLink` |
| While driving: the dashed detour **before** an area, and the **shortest way out** after entering | Practice mode, **Start**, **Watch it** | `app.js` `offerAhead`, `previewOut`; `live.js` |
| Measures habitat crossed **per convoy** on a receipt | **Receipt** on the route card | `app.js`, `features.js` |
| Measures the **official DCT routes** against habitat | [audit.html](audit.html) | `circuits.js`, `audit.html` |
| Checks whether mapped plant areas are **still green**, with Sentinel-2 images in Google Earth Engine | Plant-map check on the route card (Asab area) | `monitor/run_monitor.py` |

Comparison with existing apps (Navra, Desert Maps, GeoEnvAE, onX Offroad and others): [README, What exists and what is new](README.md#what-exists-and-what-is-new).

---

## 5. What is real and what is simulated

| Real | Simulated, sample or estimated |
|---|---|
| EAD Critical Habitat layers, fetched live from EAD's public service (ADSDI) | **Practice mode** uses test areas you place on the map yourself, so anyone can try the warnings anywhere. The field test video uses such areas, with real live GPS while walking |
| The Asab to Hameem drive: a real recorded GPS track (the file is not published, for licence reasons; the figures are reproducible with the analysis script) | **Preview drive** ("Watch it") simulates the car moving along the route |
| The four official DCT routes, from their published lines | Testers used the live app from Dubai, not in Al Dhafra: real data, simulated trip |
| Road routing, place search and elevation from live public services | Convoy figures (km of tyre tracks kept off habitat) are an exposure estimate: cars × km saved, not measured damage |
| The satellite check ran on real Sentinel-2 images on 18 Dec 2026 | Satellite flags are relative signals, not a ground survey, and cover the Asab area only |
| The automated checks in `milestone3/tests/` run the app's own engine: `engine.js`, `geo.js` and `live.js` in `milestone3/app/js/` are identical to the live app's files | Those checks use made-up routes and shapes, stated in their README |

**Other limits:** the EAD habitat map dates from 2011–13. Detours use about 30 m elevation data, which misses small dunes, and are not surveyed tracks. Sabkha, fences and private land rely on the leader's checklist. Automatic detection of new vehicle tracks from satellite images was tested and turned off, because it picked up dune ripples instead of tracks.

---

## 6. Partnership

We do not claim a partnership. We have no signed agreement or written confirmation from a partner, so none is listed.

---

## 7. Team and history

Sifana Habtamu Eshetu · Saron Tesfaye Araya · Amanuel Mulugeta Endale · Japi Gezachew Wolde

The commit history shows the work over the month. Who made which commits, including the team's satellite bot and the AI-assisted Milestone 3 commits, is explained in [README, Team and commit history](README.md#team-and-commit-history).
