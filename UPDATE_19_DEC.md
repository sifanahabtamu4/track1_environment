# Athar update, 19 December 2026

Team TriplePoint · Tatweer Hackathon Edition 2 · Track 1: Environment

This update adds four things to the app and publishes a bulletin on the official Abu Dhabi desert routes. Everything that was already here (guide, convoy counter, sharing, live checks) is kept.

## 1. More EAD habitat types

Routes were checked against one EAD layer (sand sheets and dunes with shrubs). They are now checked against:

- **Avoided, with detours:** shrubland (ADSDI 147), ghaf tree cover (ADSDI 148), burqas and mesas (ADSDI 132).
- **Measured and reported only:** wadis and mountain slopes, gravel plains, lithified dunes (EAD Enviroportal Critical_Habitats) and the 19 EAD protected areas (ADSDI 127).

If a layer fails to load, it is marked as not loaded. It is not counted as zero.

## 2. Route receipt

*Later on 19 Dec the receipt was redesigned for drivers (status banner, map of the route, colour cards, habitat photos, convoy counter). The figures it shows are the same; see the README.*

A **Receipt** button on the route card opens a page with:

- distance on mapped critical habitat before and after the leader's choices, and the extra driving;
- a table per layer, with the number of separate mapped areas crossed;
- detours accepted and rejected;
- vehicle-km for a convoy (cars × km in single file; it counts passes, not area);
- a method note. It can be printed or saved as a PDF.

## 3. Unsurveyed-detour note

Each detour card now says the detour is not a known track and should be accepted only if the ground looks drivable.

## 4. Single-track guard

While driving inside mapped habitat with good GPS (accuracy 20 m or better), a car more than 15 m off the leader's line gets a spoken and on-screen warning: "Stay in the leader's track". It repeats at most every 30 seconds.

## Route bulletin

`audit.html` measures the four DCT routes that have a published line against the layers above, then accepts every suggested detour and measures again (checked 18 December 2026).

| Route | Critical habitat crossed | After all detours | Extra driving |
|---|---|---|---|
| Al Remah | 13.71 km (7.56 km ghaf tree cover) | 1.07 km | +1.24 km |
| Al Wagan to White Sands | 10.37 km | 1.95 km | +2.87 km |
| Liwa Crossing | 5.34 km | 0.70 km | +1.51 km |
| Hameem Loop | 0 | 0 | 0 |
| **Total, 411.89 km** | **29.42 km** | **3.72 km (−87%)** | **+5.62 km (1.4%)** |

- Hameem Loop's published line has 25 points and measures 54.87 km. DCT describes the route as 70–80 km.
- Umm Al Oush and Al Khazna have no published line: their map links open the Hameem Loop map.

Figures are modelled overlap between the route line and mapped polygons (EAD survey 2011–13), sampled every 10 m. They are not a count of plants and not a measure of damage.
