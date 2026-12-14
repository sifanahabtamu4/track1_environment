# Update 7: map-app redesign (branch, not merged)

Written 14 Dec 2026. **`main` is frozen for Test A: put this on a branch** (`sifana/ui-redesign`) and merge only after Test A, if the team agrees.

## What changed
| Area | Before (Update 6) | Now |
|---|---|---|
| Layout | Map + panel with 5 text tabs | Full-screen map, one sheet (bottom sheet with 3 heights on phones, side panel on desktop), floating controls |
| Planning | Buttons, then Finish after each shape | Tool palette with pictures (Route, Shrubs, No-go, Dunes, Track, Field). Drag a tool onto the map, or tap a tool then tap the map as often as you like. Tap a shape to move, resize, rotate, change shape (rectangle / triangle / circle), duplicate or delete it |
| Test area mode | Draw polygons corner by corner | "Test field": a movable 1.2 × 1.2 km rectangle (A B C D corners) near Academic City; one-tap "Route A → C" and "Zigzag A → C"; drag route points to reshape |
| Results | Text tables | Two route options side by side (Athar vs original) with bubbles on the map, a route strip with the red crossings, detour cards with a picture of each detour |
| Detours | List + review modal | Numbered chips on the map; tap one for a picture, the figures and Accept / Reject; side-by-side review kept |
| Trips | Replay or GPS | "Preview from route start" (simulated, from the route's first point) or "Navigate with my GPS"; status bar at the top like turn-by-turn navigation |
| New layer | – | Impassable dunes (blocked for detours, like no-go) |
| 3D | – | 3D view of the area: dunes, shrubs, ghaf trees, fences, routes |
| Location | – | Locate me button: blue dot, follows you; in Test field mode, "Move test field here" brings the field, shapes and route to you |

## What did not change
`app/js/engine.js`, `live.js`, `geo.js`, `worker.js`: byte-identical to Update 6 (SHA-256 below). All settings, alert rules, guards and wording rules are as before.

## Checks run (14 Dec 2026, headless Chrome 1440 × 900 and 390 × 844)
| Check | Result |
|---|---|
| Protected files identical to `be30658` | Pass (sha256sum -c) |
| Check 2 (Asab, before the redesign, same engine) | 106.1 → 108.8 km, 7.16 → 0.90 km, 11/11 suggested |
| Checks 4–5, check 7 (same engine) | Same as tests/README.md |
| Asab through the new UI | Shows 7.16 km (≈, sparse-GPS note ~158 m), Athar route 0.90 km / 108.8 km; Accept all → 11 accepted, 108,795 m / 898.9 m; export stays locked until the box is ticked |
| Exported GPX re-measured with `analysis/route_habitat_check.py` | 108.8 km, 0.90 km inside |
| Real mouse input | Drag from palette places a shape; tap-tool + 2 taps places 2 no-go areas; resize handle works; taps + double-tap draw a 4-point route; tap a detour chip → Accept records the decision |
| Locate me (simulated position 2.2 km away, desktop and 390 px) | Blue dot shown in the visible part of the map; "Move test field here" puts the field centre on the position (0 m); shapes and route keep their offsets (−60, 0 m and −528, −528 m before and after); route re-checked |
| Phone layout (390 px) | Bottom sheet, scrolling palette, detour popover, start screen and preview checked on screenshots |

**Not checked:** real phones (GPS, sound, vibration, touch dragging on iOS Safari), satellite imagery (only works on the live site), performance on low-end phones with the 3D view open.

## Known limits
- No terrain data: dunes exist only where drawn. A slope check needs elevation data (next step 4 in the overview).
- The 3D view is a sketch: generated dunes, larger-than-life plants and animals.
- The test field's default location is a guess: move it to your site.
