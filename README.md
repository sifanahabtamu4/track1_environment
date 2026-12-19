# Athar

**Keeps off-road convoys in Al Dhafra off protected desert plants.** Team TriplePoint, Tatweer Hackathon Edition 2, Track 1: Environment.

- **Project page (app, report, Drive folder):** https://sifanahabtamu4.github.io/track1_environment/home/
- **Live app:** https://sifanahabtamu4.github.io/track1_environment/ (phone or laptop, no sign-in)
- **Try it in 2 minutes:** [DEMO.md](DEMO.md)
- **Latest update (18 Dec 2026):** [UPDATE_18_DEC.md](UPDATE_18_DEC.md): clear way out of protected areas, detour offered on the driver's own route, steadier voice warnings
- **Demo video:** _link to be added_
- **Licence:** [LICENSE](LICENSE) (MIT for the team's code; data and libraries keep their own terms)

## The problem

Off-road driving is a major weekend and festival activity in Al Dhafra, and convoys often drive straight across Critical Habitat: the desert shrubland mapped by the Environment Agency – Abu Dhabi (EAD layer 147, 13,829 areas, about 7,130 km² across the emirate). Vehicle tracks crush shrubs and compact the soil, and fines only come after the damage. Drivers have no tool that shows them, before and during a trip, where the protected plants are and how to go round them.

Why it matters now:

- **Many visitors in the desert:** Liwa International Festival 2026 ran for 23 days in Al Dhafra and welcomed more than 700,000 visitors ([Abu Dhabi Media Office](https://www.mediaoffice.abudhabi/en/arts-culture/liwa-international-festival-2026-liwa-2026-highlights-al-dhafra-region-as-leading-winter-tourism-destination-in-abu-dhabi/)); the next edition runs from 11 December 2026 to 2 January 2027.
- **Tracks damage desert plants and soil:** in a Saudi desert meadow (Raudhat Khuraim), vehicle tracks had 60.7% bare ground and 38% higher soil bulk density than undisturbed vegetation ([study on PubMed](https://www.pubmed.gov/31516348/)).
- **The damage is hard to undo:** about Al Barqa, a sensitive site in Al Dhafra, EAD states that "any damage caused by vehicles or encroachments cannot be repaired or rehabilitated" ([Gulf Today, October 2026](https://www.gulftoday.ae/news/2026/10/09/company-fined-dhs150000-for-damaging-natural-habitat-in-abu-dhabi)).

## Who it is for

- **Convoy leaders** (clubs, friends, tour guides) who plan a route that 10–20 cars will follow.
- **Followers**, who get the leader's route by QR code and the same warnings.
- **Environmental bodies** such as EAD, who could use field reports and satellite flags to see where pressure is.

## What it does

1. **Check a route** (draw it, pick an official DCT trail, type a destination or open a GPX file) against EAD Critical Habitat (official map).
2. **Suggest short detours** around plant areas; the leader accepts or rejects each one. Detours never enter areas the leader marks as no-entry, and each detour is checked for slope against the stretch it replaces.
3. **Share** the final route with the convoy by QR code or link.
4. **Warn while driving** with sound, vibration and voice (English or Arabic) before plants and no-entry areas; works without signal after the first visit.
5. **Measure and monitor:** trip report, convoy impact, photo field reports, and a monthly satellite check of whether the 2011–13 plant map still holds.

## What exists, and what is new in Athar

Apps already show protected areas or trail status: Desert Maps, an offline desert navigator for the Gulf, added protected-area boundaries ([App Store](https://apps.apple.com/lc/app/desert-maps-navigator-offline/id6741031623)); the Ministry of Climate Change and Environment's GeoEnvAE app maps protected areas across the UAE ([App Store](https://apps.apple.com/iq/app/geoenvae/id1291292693)); and onX Offroad shows which trails are open or closed in the USA ([App Store](https://apps.apple.com/us/app/-/id1475112177)). These show where areas are. We found no tool that checks a driver's **own route** against EAD's Critical Habitat map, measures the distance on protected plants, suggests the **smallest detours** for the leader to accept one by one, and passes the checked route to the **whole convoy** by QR code with warnings in Arabic or English.

## Measured result on a real recorded drive (Asab to Hameem)

| | Original route | With Athar's detours |
|---|---|---|
| Distance on protected habitat | 7.16 km | 0.90 km (−87%) |
| Route length | 106.1 km | 108.8 km (+2.5%) |

With all 11 suggested detours accepted. Re-checked in the final app on 18 Dec 2026: the same figures (7.16 km → 0.90 km; 2.68 km longer). Detours that look steeper than the stretch of route they replace are not added by "Use all", so the leader checks them first.

Second real route: DCT Abu Dhabi's official Hameem Loop (54.9 km) crosses no mapped protected plants, and Athar marks it safe with no detours, so it does not raise warnings on a route that avoids the habitat.

For a 10-car convoy following the same line this is about 63 vehicle-km kept off protected plants on one trip (an exposure estimate, not measured damage). Satellite check (Sentinel-2, Feb–Apr 2025–26): all 18 plant areas this drive crosses are still greener than the sand around them, and 949 of 959 in the Asab area.

## How real people tested it, and what we changed (changes since Milestone 3)

Four people outside the team tested the live app on 15 Dec 2026 (2 students, 1 driver, 1 role not given; all in Dubai, so a simulation using real Al Dhafra data). All four would use Athar before an off-road trip; ease of use was 3, 3, 4 and 3 out of 5.

| What testers told us | What we changed after Milestone 3 |
|---|---|
| Drawing routes is hard (2 of 4) | One-finger drawing, a list of official DCT trails, "type a place" routing on real roads, and GPX/KML upload |
| Colours alone are confusing (1 mixed up red and blue) | Text labels on the map ("Protected plants", "No entry") and hatched patterns, so the map does not rely on colour alone |
| Comparing the original and suggested route is unclear | Each detour listed with before → after metres, chosen one by one; the route card shows the result in plain numbers |
| Make it suit inexperienced users and people of determination | Spoken warnings, Arabic language and voice, language choice on first use, large buttons, a simple "I'm leading / I'm following" start |
| A drawn line passes straight through a road (driver) | Routes cross major roads at a roundabout or junction, as a car would |
| Offline use was asked for | Works without signal after the first visit; the plant check and warnings run on the phone |
| 2 only found their location dot after help | Location and recenter buttons |

New since Milestone 3 as well: convoy sharing by QR code, field reports with photos, trip report and convoy impact, satellite monitoring of the plant map, detour terrain check and a ground checklist for the leader. Details are below.

## Who runs it, what it costs, who benefits

- **Today:** a static web app on GitHub Pages; no server, no accounts, no personal data collected. Running cost: AED 0. It uses free public services (OpenStreetMap routing and maps, EAD's public map service, Sentinel-2 imagery, AWS elevation tiles) and Google Earth Engine under its free non-commercial licence.
- **To run it for real:** an owner such as EAD, DCT Abu Dhabi or an off-road club would host it, keep the habitat data current with EAD, and use paid or self-hosted routing and map tiles for heavy use (the free public services have usage limits). Field reports would need a central database run by that owner.
- **Who benefits:** protected shrubland (fewer vehicle-km on plants), convoy leaders (a route plan and warnings in one place), and EAD (field reports and satellite flags showing where pressure is).

## Limits we state openly

- One measured real drive so far; the 87% is calculated from the habitat map, not measured on the ground.
- The habitat map is from 2011–13; the satellite check points to plant cover but is not a ground survey, and covers the Asab area only.
- Detours are checked for slope with 30 m elevation data, which misses small dunes; sabkha, fences and private land rely on the leader's checklist and a look at the satellite map.
- Automatic detection of new vehicle tracks from free 10 m satellite images was tested and turned off (it picked up dune ripples).
- Testers so far were in Dubai, not Al Dhafra.

## Data and credits

OpenStreetMap contributors (OpenFreeMap, Valhalla at FOSSGIS, OSRM, Photon); place search also by Esri; EAD Critical Habitat layer 147 (2011–2013) via ADSDI; AWS Terrain Tiles; Sentinel-2 cloudless 2025 by EOX (CC BY-NC-SA 4.0, modified Copernicus Sentinel data); Sentinel-2 surface reflectance via Google Earth Engine; GBIF; trails by DCT Abu Dhabi. Libraries: MapLibre GL JS, three.js, proj4js, qrcode-generator (Kazuhiko Arase, MIT). Font: Inter.

## About the commit history

The app was built by the team: the first commits (japistud12-cmyk) are Japi's published app, the later ones are Saron's. Two commits titled "Update satellite flags" are made by the team's own GitHub Action (`.github/workflows/satellite-flags.yml`, set up by Saron), which saves the monthly satellite results; they show as "athar-satellite-bot". Sifana Habtamu's commits move the Milestone 3 app into `milestone3/`, bring the final app into this repository with its full history, and add the first-use guide and fixes. Commits authored "Claude" (14–15 Dec, Milestone 3) were made with an AI coding assistant (Claude Code) operated by Sifana Habtamu, and reviewed and merged by her through pull requests #1 to #5.

## Feature details: added on 18 Dec 2026 (features.js, sw.js)

- **Warnings inside a protected or no-entry area (fixed 18 Dec, evening)**: a team test showed the voice stuttering and no way out in the preview. Causes: the preview runs on a fast simulated clock, so the pauses between repeated warnings were seconds long and each urgent warning cut off the one before; the preview car also kept driving the planned line through the area. Now speech is paced on the real clock (no repeats within a few seconds, a hint never interrupts, an urgent warning waits for the one being spoken), alert sounds play at most once every 2.5 seconds, the voice says "You are in a no-entry area" (not "protected plants") with "Follow the blue dashes out", there is no "0 metres ahead" warning at the edge, the preview car follows the way out and rejoins the route where it is clear, and the end-of-trip message says when a no-entry area was crossed.
- **Driving your own route**: if the driver keeps the original route (or rejects a detour), Athar shows that crossing's detour as blue dashes about 45 m before the area in Test field (about 500 m in Al Dhafra) and says "Plants ahead. Take the dashed detour" once. If the car still goes in, the shortest way out and the way back to the route are drawn as wide blue dashes, the banner gives the distance to the edge, and on a real drive the way out is redrawn from the car's position every few seconds. The guidance never says "Stay on the blue line" when that line goes through the area.
- **Names on hover (laptop)**: resting the mouse on any icon button shows its name in English or Arabic; keyboard focus shows it too.
- **Share route always in reach**: a Share button in the right-hand column whenever a route is on the map. If detours are still waiting for a decision, it asks the leader to choose them first, so followers only get the approved route.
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

## Satellite monitoring (monitor/)

`monitor/run_monitor.py` compares Sentinel-2 images over the years in Google Earth Engine and writes `monitor_data.json`: habitat patches whose greenness is clearly falling or rising compared with nearby patches, and (switched off) possible new vehicle tracks inside habitat. The track search was checked on 18 Dec 2026 against 2026 Airbus imagery: its flags followed dune ripples and sabkha texture, not tracks, because 10 m images are too coarse here, so it no longer runs unless `TRACKS=1` is set. The app shows the vegetation flags under a satellite button when the file exists. Each flag is a place to check on the ground, not confirmed damage.

The workflow `.github/workflows/satellite-flags.yml` runs it on the 5th of every month (and on demand from the Actions tab) and commits the new file. The years are taken from the date, so nothing needs editing over time. It needs a repository secret `EE_KEY` holding the JSON key of a Google Cloud service account in the Earth Engine project, with the roles "Earth Engine Resource Writer" (needed to run calculations) and "Service Usage Consumer".
