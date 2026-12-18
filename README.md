# Athar

**Try it in 2 minutes:** see [DEMO.md](DEMO.md). Licence: [LICENSE](LICENSE) (MIT for the team's code; data and libraries keep their own terms).

A desert route that keeps off protected plants. Team TriplePoint, Tatweer Hackathon Edition 2, Track 1 Environment.

This repository holds the published web app. Detours are untested ground: check the terrain before driving.

Data: OpenStreetMap contributors (OpenFreeMap, Valhalla at FOSSGIS, OSRM, Photon); place search also by Esri; EAD habitat layer 147 (2011-2013) via ADSDI; AWS Terrain Tiles; Sentinel-2 cloudless 2025 by EOX (CC BY-NC-SA 4.0, modified Copernicus Sentinel data); GBIF; trails by DCT Abu Dhabi. Libraries: MapLibre GL JS, three.js, proj4js, qrcode-generator (Kazuhiko Arase, MIT). Font: Inter.

## Added on 18 Dec 2026 (features.js, sw.js)

- **Share with your group**: the Share button on a route now opens a QR code and a link. The route is stored inside the link (after `#r=`), so nothing is uploaded. Long routes are smoothed until the link fits in a readable QR code, and the sheet states how much. The phone that opens the link checks the route against the habitat map again. The GPX file is still available from the same sheet.
- **Field reports**: the flag button saves a report with a type (damaged plants, new tyre track, litter, animal, hazard), an optional photo and note, and the GPS position (or the map centre if there is no GPS). Reports stay on the phone (IndexedDB), appear as dots on the map, and export as one GeoJSON file with the photos included.
- **Trip report**: shows the share of the drive within 60 m of the planned route, and running totals for all real trips (previews are not counted).
- **Language first, then Arabic voice guidance**: on first use the app asks for English or Arabic, and the tap plays a short spoken greeting (this also unlocks speech on iPhones). All spoken warnings and road turn instructions are in the chosen language; the road router only gives English instructions, so Arabic turns are built from the turn type and road name. If the phone has no Arabic voice, Athar speaks English and says so once.
- **Is the plant map still right?** The habitat map dates from 2011–13. For every mapped plant area a route crosses in the Asab area, the route card says whether it is still greener than the sand around it (Sentinel-2, February–April of the last two years, updated monthly). On 18 Dec 2026, 949 of 959 Asab patches passed, and all 18 crossed by the Asab to Hameem drive. It points to plant cover; it does not prove it.
- **Detour terrain check**: the slope along each suggested detour is measured from 30 m elevation data and compared with the stretch of the original route it replaces. Detours with clearly more steep ground are labelled and not added by "Use all"; the leader can still accept them one by one after looking. 30 m data misses small dunes, so this lowers the risk but does not replace a look at the ground.
- **Ground checklist**: once detours are accepted, the leader ticks four checks before driving (looked at each detour on the satellite map; no sabkha; no fences, farms, camps or private land; recovery gear and a second car). Start reminds the leader if it is incomplete.
- **Lead or follow**: after the intro, the driver chooses "I'm leading" (plan the route) or "I'm following" (scan the leader's QR code where the browser supports it, paste the link, or open a GPX file). A button next to the language switch changes it later. Opening a shared link skips the question.
- **Convoy impact**: the route card multiplies km on protected plants by the number of cars in the convoy (adjustable), with and without Athar's detours. It assumes every car follows the same line, so it estimates exposure, not damage.
- **Offline use**: a service worker keeps the app files and the plant maps on the phone, and saves map tiles once they have been seen. Routing and place search still need a signal; drawing a route and checking it against the plant map work without one. An amber dot next to the name shows when the phone is offline. The app can also be added to the home screen.

## Satellite flags (features 9 and 10)

`monitor/run_monitor.py` compares Sentinel-2 images over the years in Google Earth Engine and writes `monitor_data.json`: habitat patches whose greenness is clearly falling or rising compared with nearby patches, and (switched off) possible new vehicle tracks inside habitat. The track search was checked on 18 Dec 2026 against 2026 Airbus imagery: its flags followed dune ripples and sabkha texture, not tracks, because 10 m images are too coarse here, so it no longer runs unless `TRACKS=1` is set. The app shows the vegetation flags under a satellite button when the file exists. Each flag is a place to check on the ground, not confirmed damage.

The workflow `.github/workflows/satellite-flags.yml` runs it on the 5th of every month (and on demand from the Actions tab) and commits the new file. The years are taken from the date, so nothing needs editing over time. It needs a repository secret `EE_KEY` holding the JSON key of a Google Cloud service account in the Earth Engine project, with the roles "Earth Engine Resource Writer" (needed to run calculations) and "Service Usage Consumer".
