// Check 3b (ii), (iv), (v): existing tracks. Reports total / on-track / off-track habitat km for a route,
// checks that no detour starts or ends on an on-track stretch, and reports off-track km before and after detours.
// Compare the off-track km with check3b_python.py (part iii).
//
// Usage: node check3b_tracks.js ROUTE.gpx --habitat HABITAT --tracks TRACKS.geojson [--mode dhafra|walking] [--width M]
'use strict';
const { Athar, loadRoute, loadHabitat, linesFromFile } = require('./lib/load');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const settings = Object.assign({}, Athar.engine.SETTINGS[opt('--mode') || 'dhafra']);
if (opt('--width')) settings.trackHalfWidth = Number(opt('--width'));

const route = loadRoute(args[0]);
const ctx = { settings, habitat: loadHabitat(opt('--habitat')), nogo: null, trackSegs: Athar.geo.segmentsOf(linesFromFile(opt('--tracks'))) };
const res = Athar.engine.analyse(route.parts, ctx);
const before = Athar.engine.measure(route.parts, ctx);
const accepted = new Set(res.stretches.filter((s) => s.status === 'suggested').map((s) => s.id));
const after = Athar.engine.measure(Athar.engine.revise(res, accepted), ctx);

// (iv) no detour may start or end strictly inside an on-track stretch
const problems = [];
for (const st of res.stretches) {
  const on = res.parts[st.part].split.on;
  for (const [p, q] of on) {
    if (st.start > p + 1e-6 && st.start < q - 1e-6) problems.push(`stretch ${st.id} starts inside on-track [${p.toFixed(1)}, ${q.toFixed(1)}]`);
    if (st.end > p + 1e-6 && st.end < q - 1e-6) problems.push(`stretch ${st.id} ends inside on-track [${p.toFixed(1)}, ${q.toFixed(1)}]`);
  }
}
const km = (m) => +(m / 1000).toFixed(3);
console.log(JSON.stringify({
  track_half_width_m: settings.trackHalfWidth,
  ii_total_km: km(before.total), ii_on_track_km: km(before.on), ii_off_track_km: km(before.off),
  ii_on_plus_off_minus_total_m: +(before.on + before.off - before.total).toFixed(3),
  on_track_sections: res.parts.flatMap((p) => p.split.on.map(([a, b]) => [+a.toFixed(1), +b.toFixed(1)])),
  stretches: res.stretches.map((s) => ({ id: s.id, start_m: +s.start.toFixed(1), end_m: +s.end.toFixed(1), status: s.status, reason: s.reason,
    off_before_m: +s.insideBefore.toFixed(1), off_after_m: s.insideAfter !== undefined ? +s.insideAfter.toFixed(1) : null, extra_m: s.extra !== undefined ? +s.extra.toFixed(1) : null })),
  iv_detours_starting_or_ending_on_track: problems,
  v_off_track_before_km: km(before.off), v_off_track_after_km: km(after.off),
  v_extra_km: km(after.length - before.length),
}, null, 1));
