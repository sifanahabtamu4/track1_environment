# Off-Road Routes and EAD Critical Habitat in Al Dhafra

**Habitat Route Check · Tatweer Hackathon Edition 2, Track 1: Environment · 10 December 2026**

## Summary

We measured how much of three off-road routes in Al Dhafra runs through Critical Habitat mapped by the Environment Agency – Abu Dhabi (EAD). One route, a 106 km drive from Asab to Hameem recorded in December 2020, crosses **7.2 km of Critical Habitat**, almost all of it in one zone north of Asab. The other two routes, a convoy drive recorded in October 2026 and the official DCT Hameem Loop, barely touch it. These results define where our tool is needed: routes that pass through the vegetated dunes north of Asab. Recent routes through that zone are being collected to confirm the finding.

## Critical Habitat in Abu Dhabi

![EAD Critical Habitat across Abu Dhabi emirate](images/habitat-emirate.png)

EAD's habitat layer 147, "Sand sheets and dunes with shrub or dwarf shrub cover", has Critical Habitat status. We downloaded the full layer: **13,829 areas covering 7,130 km²**.

| Habitat type | Area |
|---|---|
| Sand sheets and dunes with shrub cover | 2,009 km² |
| Sand sheets and dunes with dwarf shrub cover | 5,121 km² |
| **Total** | **7,130 km²** |

About 1,600 km² lies west of longitude 54°E, which covers Madinat Zayed, Liwa and Ghayathi. The densest areas are further east, towards Al Wathba and Al Ain.

## Routes analysed

![Off-road routes and Critical Habitat in Al Dhafra](images/routes-overview.png)

| Route | Source | Length | Inside Critical Habitat | Inside or within 200 m of habitat |
|---|---|---|---|---|
| Convoy drive north of Liwa | Wikiloc, recorded 25 Oct 2026 | 84.8 km | 0.22 km (0.3%) | 0.9 km |
| DCT Hameem Loop (official route) | Department of Culture and Tourism map, published Oct 2021 | 54.9 km | 0 km (0%) | 0 km |
| Asab to Hameem exploration drive | Wikiloc, recorded 25–26 Dec 2020 | 106.1 km | **7.2 km (6.7%)** | 20.5 km |

## Where the crossings occur

![Habitat crossings north of Asab](images/asab-crossing-zone.png)

Red sections show where the Asab to Hameem drive runs through Critical Habitat. Almost all crossings lie between latitude 23.3° and 23.45°N, north of Asab, where the route passes through a dense area of shrub-covered dunes.

| Section of route (latitude) | Distance driven | Inside Critical Habitat |
|---|---|---|
| 23.5°N (start) | 4.6 km | 0.2 km |
| 23.4°N | 25.1 km | 5.1 km |
| 23.3°N | 15.9 km | 1.7 km |
| 23.2°N to Hameem | 60.4 km | 0.1 km |

## Findings

1. Off-road drivers do cross Critical Habitat in Al Dhafra, but crossings are concentrated in specific zones rather than spread across the region.
2. The zone north of Asab is the clearest example: a single route, recorded in 2020, crossed 7.2 km of habitat there.
3. Routes on high, bare dunes, such as the convoy drive north of Liwa and the official Hameem Loop, cross little or no habitat.
4. A route-checking tool is therefore most useful where routes pass through vegetated zones, and can confirm to drivers when a route is already low-impact.

## Method

- **Habitat data:** EAD layer 147 from Abu Dhabi Spatial Data Infrastructure open data, downloaded in full (seven pages of 2,000 areas each).
- **Routes:** GPS tracks (GPX) and a published route line (KML). Route files are not included in this repository; they are linked in Sources.
- **Calculation:** routes and habitat areas were projected to UTM zone 40N, and the length of each route inside habitat areas was measured. The script is in [`analysis/route_habitat_check.py`](../analysis/route_habitat_check.py).

## Limitations

- The habitat layer is based on 2011–2013 satellite imagery.
- GPS tracks show where vehicles drove, not whether they followed an existing track.
- Three routes were analysed; the route with the most habitat crossings was recorded in 2020. A study of 20 or more routes, including recent routes north of Asab, is in progress.
- The crossing zone lies at about 54.4° to 54.5°E. Whether it falls inside Al Dhafra Region has not yet been confirmed against an official boundary file.
- The DCT Hameem Loop is a drawn route line rather than a recorded drive.

## Sources

- Abu Dhabi Spatial Data Infrastructure, EAD habitat layer 147: `https://arcgis.sdi.abudhabi.ae/agspublish/rest/services/OpenData/ADSDI_OpenData/MapServer/147`
- Wikiloc, "Liwa, Ruan lead": https://www.wikiloc.com/offroading-trails/liwa-ruan-lead-293003180
- Wikiloc, "Asab to Hameem, Liwa through desert. 110 km Exploration drive": https://www.wikiloc.com/offroading-trails/asab-to-hameem-liwa-through-desert-110-km-exploration-drive-62870992
- Visit Abu Dhabi, Off-Road Desert Driving routes (DCTAD Route 3, Hameem Loop)
