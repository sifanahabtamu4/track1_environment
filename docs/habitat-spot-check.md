# Habitat spot-check: are the mapped shrubs still there, and was the route on existing tracks?

**Athar · TriplePoint · Tatweer Hackathon Edition 2, Track 1 · 13 December 2026 (version 2)**

> **Correction to version 1:** version 1 said the four northern crossings "lie on an existing graded track". That was based on points read from a map image (±50 m). Checking the exact GPS file shows this is **only partly true**: one short stretch is clearly on the track, and the largest stretch only partly follows it. The corrected results are below.

## 1. Data and reproduction check
- **Route:** Wikiloc "Asab to Hameem, Liwa through desert. 110 km Exploration drive" (recorded 25–26 Dec 2020). The GPX is not included in the repo.
- **Habitat:** EAD layer 147, all 7 downloaded pages.
- **`analysis/route_habitat_check.py` re-run (numpy 2.5.3, pyproj 3.8.0, shapely 2.2.0):** 13,829 areas, route 106.1 km, **7.16 km inside habitat**. This reproduces the published figure.
- **Crossings:** 31 separate pieces totalling 7.158 km. Grouped with a 500 m merge gap, they form **11 stretches**, matching the 11 in the Athar plan.

## 2. GPS point spacing: an important limitation
- The GPX has **460 points for 106 km**: median spacing 158 m, 90th percentile 468 m, maximum 2.75 km.
- In the largest crossing stretch (S02) the median spacing is **316 m**.
- Between points the route is a straight line, so it cannot follow the bends of a track. Where points are far apart, **"km inside habitat" is an estimate that can be off in either direction.** The same applies to any split into on-track and off-track.

## 3. Imagery
Esri World Imagery Wayback, release 2026-11-18. The image metadata at both ends of the zone gives: **Vantor GeoEye-1, captured 29 January 2025, 0.60 m resolution, positional accuracy within 5 m.**
The release of 16 December 2020 was also used, to check what existed before the drive.

## 4. Results by stretch (exact GPX overlaid on the January 2025 imagery)
| Stretch | Route km | Inside habitat | Existing graded track? | Verdict |
|---|---|---|---|---|
| S01 | 1.76–1.98 | 219 m | **Yes.** The crossing lies on a wide graded track (visible in 2020 and 2025) | **On track** |
| S02 | 8.09–12.90 | 3,081 m | **Partly.** An east-west graded track runs through this zone and the route follows it in places, but elsewhere the route cuts diagonally through shrub patches beside it. GPS points are 316 m apart (median) | **Mixed; can't be split reliably** |
| S03–S10 | 13.5–32.6 | 3,725 m | **No track seen.** Checked by overlay at S10 (1,673 m, the second-largest stretch) and at the version 1 points for S03–S09 | **Off track** |
| S11 | 105.56–105.70 | 133 m | Not checked | Unknown |
| **Total** | | **7,158 m** | | |

**Summary:**
- **About 0.2 km on a graded track** (S01).
- **About 3.1 km in a stretch that partly follows a graded track** (S02).
- **About 3.7 km clearly off-track** (S03–S10).
- **0.13 km not checked** (S11).

## 5. Are the shrubs still there? (version 1 method)
At 15 crossing points read from the team's map (±50 m), in the January 2025 imagery: shrubs **present at 11, sparse at 3, unclear at 1; none clearly bare.**
The overlay views of S02 and S10 with the exact GPX also show shrubs along the route. The 2011–2013 habitat map still matches reality in this zone.

## 6. What this means
1. **The 7.16 km figure is right for the data, but it isn't all new damage.** At least about 3.7 km was clearly off-track driving through shrubland. That's the harm Athar targets, and it's the cleanest example to present.
2. **Existing tracks matter.** S01 is a mapped "habitat" crossing that is really a graded track. A detour there would create new ground.
3. **Sparse GPS files limit any on-track/off-track split.** Athar should warn when a route's points are far apart.

## 7. Limitations
- On-track and off-track were judged by eye from overlays, not measured against a traced track layer.
- Shrub presence is from one image date (January 2025), judged by eye.
- Individual tyre tracks can't be reliably seen at 0.60 m resolution.
- S11 was not checked. S04–S09 were checked only at the version 1 points (±50 m).

## Sources
Esri World Imagery Wayback (livingatlas.arcgis.com/wayback), releases 2026-11-18 and 2020-12-16. Imagery © Vantor (GeoEye-1), Esri. Habitat data: Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline Habitat Mapping project, via ADSDI layer 147.
