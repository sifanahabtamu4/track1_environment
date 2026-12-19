# Athar أثر

**Athar keeps off-road convoys in Al Dhafra off protected desert plants.** It checks a route against the Environment Agency – Abu Dhabi (EAD) Critical Habitat map, suggests short detours, shares the checked route with the whole convoy, and warns the driver by voice on the way.

Team TriplePoint · Tatweer Hackathon Edition 2 · Track 1: Environment

| | |
|---|---|
| **Guide for the judges** | [JUDGES.md](JUDGES.md): the MVP working, data flow, how to run it, what is new, what is real and what is simulated |
| **Live app** | https://sifanahabtamu4.github.io/track1_environment/ (phone or laptop, no sign-in, no install) |
| **Field test video** | [Play](https://sifanahabtamu4.github.io/track1_environment/media/athar-field-demo.mp4) (live GPS on a tablet, 2:41) |
| **Desktop demo video** | [Play](https://sifanahabtamu4.github.io/track1_environment/media/athar-desktop-demo.mp4) (the app on a laptop, 4:50) |
| **Test report (PDF)** | [Athar_Milestone3_Report.pdf](https://github.com/sifanahabtamu4/track1_environment/blob/main/home/Athar_Milestone3_Report.pdf) |
| **Demo video and test report** | [Team Drive folder](https://drive.google.com/drive/folders/1t_Bb_9oACx5I83kj6wXQYM_Q46CyXnyX?usp=sharing) |
| **Try it in 2 minutes** | [DEMO.md](DEMO.md) |
| **Route bulletin** | [Four official DCT routes measured against EAD habitat](https://sifanahabtamu4.github.io/track1_environment/audit.html) |
| **Page for judges** | [judges.html](https://sifanahabtamu4.github.io/track1_environment/judges.html) |
| **Project page** | [home/](https://sifanahabtamu4.github.io/track1_environment/home/) |
| **Milestone 3 version** | [milestone3/](milestone3/) |

<p>
<img src="img/readme/route-check.webp" width="19%" alt="Route checked against EAD habitat, 13.7 km on habitat">
<img src="img/readme/detour.webp" width="19%" alt="One detour: red is the old line through ghaf trees, blue is Athar's detour">
<img src="img/readme/receipt.webp" width="19%" alt="Route receipt: 8.11 km kept off habitat">
<img src="img/readme/share.webp" width="19%" alt="QR code to share the route with the convoy">
<img src="img/readme/warning.webp" width="19%" alt="Spoken warning: You are on protected plants, follow the blue dashes out">
</p>

<a href="https://sifanahabtamu4.github.io/track1_environment/media/athar-field-demo.mp4"><img src="media/athar-field-demo.jpg" width="270" alt="Field test video: a team member walks toward shrubs and a no-entry area with Athar on a tablet; play button"></a>

**Field test with live GPS (2 min 41 s):** a team member walks with Athar on a tablet toward shrubs and a no-entry area drawn in Practice mode. Athar warns before the area, shows the detour, and draws the way out after he walks in. [Play the video](https://sifanahabtamu4.github.io/track1_environment/media/athar-field-demo.mp4) (opens in the browser) · [file in the repository](media/athar-field-demo.mp4)

<a href="https://sifanahabtamu4.github.io/track1_environment/media/athar-desktop-demo.mp4"><img src="media/athar-desktop-demo.jpg" width="424" alt="Desktop demo video: Athar on a laptop; play button"></a>

**The app on a laptop (4 min 50 s):** a screen recording of the live app, from the start screen to checking a route, choosing detours and driving it. [Play the video](https://sifanahabtamu4.github.io/track1_environment/media/athar-desktop-demo.mp4) (opens in the browser) · [file in the repository](media/athar-desktop-demo.mp4)

## Results at a glance

| Route | Habitat crossed | With Athar | Extra driving |
|---|---|---|---|
| **Al Remah**, official DCT route, 95.1 km (live app, 19 Dec 2026) | 13.71 km | **5.60 km** with the 11 detours "Use all" adds (−59%) · 1.07 km if all 15 are passable (−92%) | +165 m · +1.24 km |
| **Asab to Hameem**, a real recorded drive, 106.1 km | 7.16 km | **0.90 km** with all 11 detours (−87%) | +2.68 km (+2.5%) |
| **All four published DCT routes**, 411.89 km ([bulletin](https://sifanahabtamu4.github.io/track1_environment/audit.html)) | 29.42 km | **3.72 km** if every detour is passable (−87%) | +5.62 km (+1.4%) |

Figures are the route line measured against EAD's mapped habitat polygons. They are not a count of plants or a measure of damage.

## Where each judging criterion is answered

| Criterion | Section |
|---|---|
| Working MVP (30) | [What Athar does](#what-athar-does) · [Try it](#try-it-in-2-minutes) · [Results](#results-at-a-glance) · [video](https://drive.google.com/drive/folders/1t_Bb_9oACx5I83kj6wXQYM_Q46CyXnyX?usp=sharing) |
| Problem and fit (20) | [The problem](#the-problem) · [Who it is for](#who-it-is-for) |
| Evidence from real users (20) | [Tested with real people](#tested-with-real-people-and-what-we-changed) |
| Novelty (15) | [What exists and what is new](#what-exists-and-what-is-new) |
| Feasibility and impact (15) | [Who runs it, cost and impact](#who-runs-it-what-it-costs-who-benefits) · [Limits](#limits-we-state-openly) |
| Changes since Milestone 3 | [Changes since Milestone 3](#changes-since-milestone-3) |

## The problem

Off-road driving is a major weekend and festival activity in Al Dhafra. Convoys often drive straight across **Critical Habitat**: the desert shrubland that EAD has mapped as **13,829 areas covering about 7,100 km²** across the emirate (EAD layer 147 via ADSDI, count checked on EAD's live service on 19 Dec 2026). Tyre tracks crush shrubs and compact the soil, and fines only come after the damage. Drivers have no tool that shows them, before and during a trip, where the protected plants are and how to go round them.

- **Many people drive there.** Liwa International Festival 2026 ran for 23 days in Al Dhafra and welcomed more than 700,000 visitors ([Abu Dhabi Media Office](https://www.mediaoffice.abudhabi/en/arts-culture/liwa-international-festival-2026-liwa-2026-highlights-al-dhafra-region-as-leading-winter-tourism-destination-in-abu-dhabi/)). The next edition runs from 11 December 2026 to 2 January 2027.
- **Tracks damage desert plants and soil.** In a Saudi desert meadow (Raudhat Khuraim), vehicle tracks had 60.7% bare ground and 38% higher soil bulk density than undisturbed vegetation ([study on PubMed](https://www.pubmed.gov/31516348/)).
- **The damage is hard to undo.** About Al Barqa, a sensitive site in Al Dhafra, EAD says that "any damage caused by vehicles or encroachments cannot be repaired or rehabilitated" ([Gulf Today, October 2026](https://www.gulftoday.ae/news/2026/10/09/company-fined-dhs150000-for-damaging-natural-habitat-in-abu-dhabi)).

**Track fit:** Track 1 (Environment), in Al Dhafra, protecting habitat that EAD has already mapped, using EAD's own data.

## Who it is for

- **Convoy leaders** (clubs, friends, tour guides) who plan a route that 10–20 cars will follow.
- **Followers**, who get the leader's checked route by QR code and hear the same warnings.
- **Environmental bodies** such as EAD, who could use field reports and satellite flags to see where pressure is.

## What Athar does

1. **Check a route.** Pick an official DCT trail, draw a route with one finger, type a destination, or open a GPX or KML file. Athar measures it live against EAD's habitat layers: shrubland, ghaf tree cover and burqas (avoided with detours), plus wadis, gravel plains, lithified dunes and protected areas (measured and reported).
2. **Suggest short detours.** Each detour shows the metres it saves and the extra driving. The leader accepts or rejects each one. Detours that look clearly steeper than the stretch they replace (30 m elevation data) are not added automatically, and every detour is marked as "not a known track".
3. **Show the result on a receipt.** Habitat crossed before and after, a map of the route, each habitat layer, the number of detours used, and the tyre tracks kept off habitat for the whole convoy (the leader sets the number of cars). It can be printed or saved as a PDF.
4. **Share with the convoy.** A QR code or link carries the approved route inside the link itself; nothing is uploaded. The follower's phone checks the route again.
5. **Warn while driving.** Sound, vibration and voice in English or Arabic before plants and no-entry areas. If the driver keeps their own line, Athar shows the dashed detour before the area; if they still go in, it draws the shortest way out and back to the route.
6. **Report and monitor.** Field reports with photo and GPS, a trip report, and a satellite check in Google Earth Engine of whether the mapped plant areas are still green: on 18 Dec 2026, 949 of 959 plant areas in the Asab area were still greener than the sand around them.

It works without signal after the first visit: the habitat check and the warnings run on the phone. Interface and voice are in English and Arabic. Full details: [FEATURES.md](FEATURES.md).

## Try it in 2 minutes

1. Open the [live app](https://sifanahabtamu4.github.io/track1_environment/), choose **English** or **العربية**, then **I'm leading**. A short guide points at each button (open it again with **?**).
2. Tap the mode button, choose **Desert**, and pick **Al Remah**. Athar checks it against EAD habitat and suggests detours.
3. Tap **Use all**, then open the route card and tap **Receipt**. Use **+** to set the number of cars.
4. Tap **Share** for the convoy QR code.
5. To hear the warnings anywhere, choose **Practice**, pull a **Field** and two **Plants** onto the map, draw a line through them, then tap **Start** and **Watch it**.

Step-by-step version with what to look for: [DEMO.md](DEMO.md).

## Tested with real people, and what we changed

Four people outside the team tested the live app on 15 Dec 2026: 2 students, 1 driver and 1 who did not give a role. The form recorded roles only, not names. All four were in Dubai, so they used real Al Dhafra data in a simulation. All four said they would use Athar before an off-road trip; ease of use was 3, 3, 4 and 3 out of 5. The full test report is in this repository ([PDF](https://github.com/sifanahabtamu4/track1_environment/blob/main/home/Athar_Milestone3_Report.pdf)), and the videos from both milestones are in the [team Drive folder](https://drive.google.com/drive/folders/1t_Bb_9oACx5I83kj6wXQYM_Q46CyXnyX?usp=sharing).

| What testers told us | What we changed |
|---|---|
| Drawing routes is hard (2 of 4) | One-finger drawing, a list of official DCT trails, "type a place" routing on real roads, and GPX/KML upload |
| Colours alone are confusing (1 mixed up red and blue) | Text labels on the map ("Protected plants", "No entry") and hatched patterns, so the map does not rely on colour alone |
| Comparing the original and suggested route is unclear | Each detour listed with before → after metres, chosen one by one; a receipt that shows the result first |
| Make it suit inexperienced users and people of determination | Spoken warnings, Arabic language and voice, a first-use guide, large buttons, a simple "I'm leading / I'm following" start |
| A drawn line passes straight through a road (driver) | Routes cross major roads at a roundabout or junction, as a car would |
| Offline use was asked for | Works without signal after the first visit |
| 2 only found their location dot after help | Location and recenter buttons |

Our own team tests also led to changes on 18–19 Dec: a recorded preview drive showed the voice stuttering and no clear way out of an area, which we fixed ([UPDATE_18_DEC.md](UPDATE_18_DEC.md)).

## What exists, and what is new

| | Athar | Ventrax Navra (UAE) | Desert Maps (Gulf) | GeoEnvAE (MOCCAE) | Komoot / Outdooractive | onX Offroad (USA) |
|---|---|---|---|---|---|---|
| Off-road navigation, convoys, offline maps | Convoy sharing, offline check | Yes | Offline maps | — | Hiking and cycling | Yes |
| Shows protected areas | EAD habitat patches | Not listed | Protected-area boundaries | Protected areas | Protected areas (Europe) | Open or closed trails |
| Checks **your route** against EAD Critical Habitat | **Yes** | Not found | Not found | Not found | — | — |
| Suggests detours and shows what each one costs | **Yes** | Not found | Not found | Not found | Warns only | Not found |
| Measures habitat crossed before and after, per convoy | **Yes** | Not found | Not found | Not found | Not found | Not found |
| Gives the whole convoy the checked route | **Yes** (QR code) | Shares GPX routes | Not found | — | — | Not found |

"Not found" means we found no such feature in the app's own store page or website (checked 18–19 Dec 2026). Sources: [Navra](https://navra.ae/best-offroad-app-uae), [Desert Maps](https://apps.apple.com/lc/app/desert-maps-navigator-offline/id6741031623), [GeoEnvAE](https://apps.apple.com/iq/app/geoenvae/id1291292693), [onX Offroad](https://apps.apple.com/us/app/-/id1475112177).

**What is new in Athar:** existing apps show where protected areas are or help you navigate. Athar works on the driver's own planned route: it measures how much of it crosses EAD's mapped habitat, proposes the smallest detours for the leader to accept one by one, shows the benefit for the whole convoy, and passes the checked route to every car. Athar does not replace a navigation app: a route planned elsewhere can be checked in Athar (GPX in) and taken back (GPX out).

## Who runs it, what it costs, who benefits

- **Today:** a static web app on GitHub Pages. No server, no accounts, no personal data collected. Running cost: **AED 0**. It uses free public services (OpenStreetMap maps and routing, EAD's public map service, Sentinel-2 imagery, AWS elevation tiles) and Google Earth Engine under its free non-commercial licence.
- **To run it for real:** an owner such as EAD, DCT Abu Dhabi or an off-road club would host it, keep the habitat data current with EAD, and use paid or self-hosted routing and map tiles for heavy use (the free public services have usage limits). Field reports would need a central database run by that owner.
- **Who benefits:** protected shrubland and ghaf trees (fewer vehicle-km on them), convoy leaders (route check, detours, sharing and warnings in one app), and EAD (field reports and satellite flags showing where pressure is).
- **Scale of impact:** on Al Remah, a 10-car convoy using the 11 safe detours keeps about 81 km of tyre tracks off mapped habitat on one trip (cars × km saved; an exposure estimate, not measured damage).

## Limits we state openly

- Results are calculated from EAD's habitat map, not measured on the ground. One drive was recorded for real; the four DCT routes come from their published lines.
- The habitat map is from 2011–13. The satellite check points to plant cover but is not a ground survey, and covers the Asab area only.
- Detours are checked for slope with 30 m elevation data, which misses small dunes. Sabkha, fences and private land rely on the leader's checklist and a look at the satellite map. Detours are not surveyed tracks.
- Automatic detection of new vehicle tracks from free 10 m satellite images was tested and turned off: it picked up dune ripples, not tracks.
- Testers so far were in Dubai, not Al Dhafra.

## Changes since Milestone 3

- **First-use guide:** swipe cards that point at the real buttons, for leaders and followers, in English and Arabic, with read-aloud.
- **More EAD habitat layers:** ghaf tree cover and burqas are now avoided too; wadis, gravel plains, lithified dunes and protected areas are measured and reported.
- **Official DCT trails** to pick from, and a **route bulletin** for the four published routes ([audit.html](audit.html)).
- **Route receipt** redesigned so drivers can read it at a glance: result first, map, colour cards, habitat check, convoy counter.
- **Warnings reworked:** steady speech, area-specific words, the dashed detour before an area and the shortest way out after entering ([UPDATE_18_DEC.md](UPDATE_18_DEC.md)).
- **Convoy sharing** by QR code, **field reports** with photos, **trip report**, **detour terrain check**, **ground checklist**, **Arabic voice**, and **offline use** ([FEATURES.md](FEATURES.md)).
- **Search** accepts pasted coordinates or a full Google Maps link when a place is not in the map databases.
- Detailed notes: [UPDATE_18_DEC.md](UPDATE_18_DEC.md), [UPDATE_19_DEC.md](UPDATE_19_DEC.md).

## Repository map

| Path | What it is |
|---|---|
| `index.html`, `app.js`, `style.css`, `i18n.js` | The app: map, route card, receipt, warnings, English and Arabic text |
| `engine.js`, `geo.js`, `live.js` | Route check, detour search and the live warnings |
| `services.js`, `roads.js` | EAD habitat layers, routing, place search, elevation |
| `features.js`, `guide.js`, `sw.js` | Sharing, field reports, trip report, first-use guide, offline cache |
| `circuits.js`, `audit.html` | Official DCT trails and the route bulletin |
| `asab_exact.js`, `habitat_overview.js` | Offline copies of the habitat map (exact for Asab, simplified for the emirate) |
| `monitor/`, `.github/workflows/` | Satellite check in Google Earth Engine: ran on 18 Dec 2026 (the two "Update satellite flags" commits) and is set to run monthly once the Earth Engine key is added as a repository secret |
| `milestone3/` | The Milestone 3 version and its evidence |
| `JUDGES.md` | Proof for the judges in one file |
| `media/` | Field test and desktop demo videos, with preview images |
| `home/`, `judges.html` | Project page and page for judges |

## Data, credits and licence

OpenStreetMap contributors (OpenFreeMap, Valhalla at FOSSGIS, OSRM, Photon); place search also by Esri; EAD Critical Habitat layers (2011–13) and protected areas via ADSDI and EAD Enviroportal; AWS Terrain Tiles; Sentinel-2 cloudless 2025 by EOX (CC BY-NC-SA 4.0, modified Copernicus Sentinel data); Sentinel-2 surface reflectance via Google Earth Engine; GBIF; trails by DCT Abu Dhabi. Libraries: MapLibre GL JS, three.js, proj4js, qrcode-generator (Kazuhiko Arase, MIT). Font: Inter. The team's code is under the [MIT licence](LICENSE); data and libraries keep their own terms.

## Team and commit history

Sifana Habtamu Eshetu · Saron Tesfaye Araya · Amanuel Mulugeta Endale · Japi Gezachew Wolde

All commits come from the team. The first commits (japistud12-cmyk) are Japi's published app; many later ones are Saron's. Two commits titled "Update satellite flags" are made by the team's own GitHub Action (`.github/workflows/satellite-flags.yml`, set up by Saron) and show as "athar-satellite-bot". Sifana Habtamu's commits move the Milestone 3 app into `milestone3/`, bring the final app into this repository with its full history, and add the guide, the receipt redesign and fixes. Commits authored "Claude" (14–15 Dec, Milestone 3) were made with an AI coding assistant (Claude Code) operated by Sifana Habtamu, and reviewed and merged by her through pull requests #1 to #5.
