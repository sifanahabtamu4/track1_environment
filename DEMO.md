# Athar: try it in 2 minutes

**Live app:** https://sifanahabtamu4.github.io/track1_environment/ (phone or laptop, no sign-in, no install)
**Demo video and test report:** [Team Drive folder](https://drive.google.com/drive/folders/1RVcE-g2AOxeK4RA_R__iCme9d2dfizes?usp=sharing)

Athar checks an off-road route against the Environment Agency – Abu Dhabi's Critical Habitat map, suggests short detours around protected desert plants, shares the checked route with the convoy, and warns the driver on the way. Team TriplePoint, Tatweer Hackathon Edition 2, Track 1: Environment.

## A. Check an official route (about 1 minute)

| Step | Do this | What to look for |
|---|---|---|
| 1 | Open the app. Choose **English** or **العربية**, then **I'm leading**. | A short guide points at each button. Open it again any time with **?** at the top. |
| 2 | Tap the round mode button (bottom left), choose **Desert**, then pick **Al Remah** from the official DCT trails. | "Checking plants…", then the route with numbered detours and green hatched areas labelled "Protected plants". The card reads **13.7 km → 1.07 km · +1.24 km**. |
| 3 | Tap **Use all**. | A note that **4 steeper detours were not added**, and the card reads **11 / 15 detours used · 8.11 km saved**. |
| 4 | Tap a numbered detour on the map, then **3D** on the right. | Red dashes are the original line through the habitat, blue is Athar's detour, with the metres saved and the extra driving. 3D tilts the map to show the ground. |
| 5 | Pull the route card up and tap **Receipt**. Tap **+** to set the convoy to 10 cars. | **8.11 km kept off habitat (−59%) for 165 m more driving**, a map of the route, before and after for each EAD layer, and **81.1 km of tyre tracks avoided** for 10 cars. |
| 6 | Close the receipt and tap the **Share** button on the right. | A QR code and link. The route is inside the link; nothing is uploaded. Another phone that scans it gets the same route and warnings. |

## B. Hear the warnings anywhere (about 1 minute)

| Step | Do this | What to look for |
|---|---|---|
| 1 | Tap the mode button and choose **Practice**. Tap **+**, pull a **Field** onto the map, then pull two **Plants** onto it. | The coach line at the top says what to do next. |
| 2 | Tap **Draw** and draw one line through the plants. Tap **Keep mine** to keep your own line. | The card says how many metres cross the pretend plants. |
| 3 | Tap **Start**, then **Watch it**. | "Plants ahead. Take the dashed detour" with the detour drawn as dashes; inside the plants, "You are on protected plants. Follow the blue dashes out". Switch to **عربي** at the top for the Arabic voice. |

## More to try

- **Flag** button: report damaged plants, a new track, litter or an animal, with a photo and GPS.
- **Satellite** button: habitat patches whose greenness has changed since 2019 (Sentinel-2, updated monthly).
- **Search box:** type a place, or paste coordinates or a full Google Maps link if the place is not found.
- After the first visit the app works without signal: the habitat check and the warnings run on the phone.

## Measured results

| Route | Habitat crossed | With Athar | Extra driving |
|---|---|---|---|
| Al Remah, official DCT route, 95.1 km | 13.71 km | 5.60 km with the 11 safe detours · 1.07 km if all 15 are passable | +165 m · +1.24 km |
| Asab to Hameem, a real recorded drive, 106.1 km | 7.16 km | 0.90 km with all 11 detours (−87%) | +2.68 km (+2.5%) |
| All four published DCT routes, 411.89 km | 29.42 km | 3.72 km if every detour is passable (−87%) | +5.62 km (+1.4%) |

The Al Remah and Asab figures were re-checked in the live app on 18–19 Dec 2026. DCT's Hameem Loop (54.9 km) crosses no mapped habitat, and Athar marks it safe with no detours. The four-route figures are from the [route bulletin](https://sifanahabtamu4.github.io/track1_environment/audit.html).

## What it does and does not claim

- Figures are the route line measured against EAD's mapped habitat polygons (survey 2011–13), not a count of plants or a measure of damage. Convoy figures assume every car follows the same line.
- Detour slope is checked with 30 m elevation data, which misses small dunes. Sabkha, fences and private land are left to the leader's checklist and a look at the satellite map. Drivers must still judge the ground.
- The monthly satellite check shows that 949 of 959 mapped plant areas in Asab are still greener than the sand around them. It does not confirm plants or damage on the ground.
- Automatic detection of new vehicle tracks from free 10 m satellite images was tested and turned off: its flags followed dune ripples, not tracks.
