# Athar update, 18 December 2026

Team TriplePoint · Tatweer Hackathon Edition 2 · Track 1: Environment

Live app: https://sifanahabtamu4.github.io/track1_environment/ (add `?guide=1` to see the first-use guide)

This update fixes how Athar behaves when a vehicle gets close to, or goes into, a protected plant area or a no-entry area. It also makes the app easier to use on a laptop and makes route sharing easier to find. Everything below was found in the team's own tests (a screen recording with sound) and checked again after the change.

## Why this update was needed

A recorded preview drive showed four problems:

1. **The voice stuttered.** Near and inside an area, the spoken warning restarted every second or so and was cut off before it finished.
2. **The way out wasn't followed.** The app said "Leave by the shortest way out", but the preview car kept driving the planned line through the area.
3. **Some warnings were wrong.** Inside a no-entry area, the voice spoke about "protected plants". After the car had already left an area, warnings at "0 m" or "1 m" kept appearing. A trip that crossed a no-entry area could still end with "No plants were harmed".
4. **The driver's own route got little help.** If the driver kept their original route instead of Athar's detours, the app said "Stay on the blue line" even when that line went straight through the plants.

## What changed

### Spoken warnings
- Speech is now paced on the real clock. The same sentence isn't repeated within a few seconds, a calm hint never interrupts, and an urgent warning waits for the one being spoken.
- Alert sounds play at most once every 2.5 seconds.
- Each kind of area has its own words, in English and Arabic:
  - no-entry: "You are in a no-entry area";
  - plants: "You are on protected plants".
- "0 metres" warnings at the edge of an area are gone.
- When a trip crossed a no-entry area, the end-of-trip voice message says "This trip crossed a no-entry area".

### Help on the driver's own route
- **Before the area.** If the driver keeps the original route, or rejects a detour, Athar shows that crossing's detour as blue dashes before the area:
  - about 45 m ahead in Test field;
  - about 500 m ahead in Al Dhafra.

  The banner says "Plants ahead · Take the dashed detour" with the distance, and the voice says it once. The choice stays with the driver.
- **Inside the area.** If the vehicle still goes in, the map draws the shortest way out and the way back to the route as wide blue dashes with a white edge. The banner shows the distance to the edge. On a real drive, the way out is redrawn from the vehicle's position every few seconds.
- **No contradictions.** The app no longer says "Stay on the blue line" when that line goes through the area.
- **Preview.** The simulated car follows the driver's own route. It goes into the area, takes the way out and rejoins the route where it's clear, so the full sequence can be seen without driving.

### Easier to use
- **Names on hover (laptop).** Resting the mouse on any icon button shows its name in English or Arabic. Keyboard focus shows it too.
- **Share always in reach.** A Share button sits in the right-hand column whenever a route is on the map. It opens the QR code and link for the convoy. If detours are still waiting for a decision, it asks the leader to choose them first, so followers only receive the approved route.

## How to try it

1. Open the app and choose **Test field**.
2. Pull the field onto the map, then pull two or three **Shrubs** onto it.
3. Tap **Draw** and draw a line that passes through the shrubs. Double-tap to finish.
4. Tap **Start**, choose **Original route**, then **Preview from route start**.
5. Watch and listen as the car approaches each shrub area:
   - "Plants ahead · Take the dashed detour", with the detour shown as dashes;
   - "You are on protected plants · Follow the blue dashes out", with the way out shown as wide dashes;
   - the car leaves the area and continues on the route.

To compare, choose **Athar route** with the detours accepted. The car then stays clear of every area.

## How it was checked

Automated browser tests covered the following:

- **Three shrub areas on a zigzag line, Original route.** Every area gave the same sequence: a warning before it, the way out after entering, back on the route. No spoken instruction was cut off.
- **No-entry area.** The voice said "No entry ahead. Take the dashed detour", then "You are in a no-entry area. Follow the blue dashes out". The end-of-trip voice message said "This trip crossed a no-entry area".
- **Earlier features, still working:**
  - the convoy QR link (138 characters);
  - field reports;
  - the trip report (100% on route);
  - convoy impact on the Asab to Hameem drive;
  - Arabic voice with English fallback;
  - the detour terrain check;
  - the plant-map check (18 of 18 areas on the Asab route).

Phone checks are still to be done: voice volume and timing, and how easy the dashes are to see in sunlight.

## Limits

- In very small areas, such as the shrubs in Test field (about 18 m across), the way out is only a few metres long and shows as a short dash under the car. In larger real areas it's longer and easier to see.
- The arrow on the "Take the dashed detour" banner points ahead, not towards the detour.
- Detours and ways out are suggestions. They are drawn from 30 m elevation data and the EAD habitat map (2011–13), so the driver still checks the ground before leaving a track.

## Files changed

| File | Change |
|---|---|
| `app.js` | Speech pacing, area-specific warnings, detour offer before an area, way out and way back after entering, preview follows the way out |
| `features.js` | Names on hover, Share button in the right-hand column |
| `i18n.js` | New English and Arabic sentences |
| `style.css` | Hover labels, Share button |
| `index.html`, `sw.js` | Version raised so phones load the new files |
| `README.md` | Feature details updated |
