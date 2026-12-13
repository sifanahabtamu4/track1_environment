// Check 2 (and input for check 3): run the browser engine on a route with the Al Dhafra settings,
// optionally compare stretch by stretch with a reference dump from tests/reference/dump_reference.py,
// and write the revised route as GPX.
//
// Usage: node check2_engine_match.js ROUTE.gpx [--habitat FILE_OR_FOLDER] [--ref REF.json] [--out REVISED.gpx]
//                                         [--tracks TRACKS.geojson] [--nogo NOGO.geojson]
'use strict';
const { Athar, REPO, readJSON, loadRoute, loadHabitat, polySetFromFile, linesFromFile, writeGPX } = require('./lib/load');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const routeFile = args[0];
if (!routeFile) { console.error('Usage: node check2_engine_match.js ROUTE.gpx [--habitat X] [--ref REF.json] [--out OUT.gpx]'); process.exit(2); }

const t0 = Date.now();
const habitat = loadHabitat(opt('--habitat') || path.join(REPO, 'data', 'asab_habitat.geojson'));
const route = loadRoute(routeFile);
const ctx = {
  settings: Athar.engine.SETTINGS.dhafra,
  habitat,
  nogo: opt('--nogo') ? polySetFromFile(opt('--nogo')) : null,
  trackSegs: opt('--tracks') ? Athar.geo.segmentsOf(linesFromFile(opt('--tracks'))) : null,
};
const res = Athar.engine.analyse(route.parts, ctx);
const accepted = new Set(res.stretches.filter((s) => s.status === 'suggested').map((s) => s.id));
const revised = Athar.engine.revise(res, accepted);
const before = Athar.engine.measure(route.parts, ctx), after = Athar.engine.measure(revised, ctx);
const ms = Date.now() - t0;

const ref = opt('--ref') ? readJSON(opt('--ref')) : null;
const r1 = (v) => (v / 1000).toFixed(2);
let identical = 0;
res.stretches.forEach((s, i) => {
  const line = { stretch: s.id, starts_at_km: +r1(s.start), status: s.status, inside_before_m: +s.insideBefore.toFixed(1),
    inside_after_m: s.insideAfter !== undefined ? +s.insideAfter.toFixed(1) : null, extra_m: s.extra !== undefined ? +s.extra.toFixed(1) : null };
  if (ref && ref.stretches[i]) {
    const R = ref.stretches[i];
    const myBounds = Athar.engine.geosBufferBounds(s.section, ctx.settings.corridor);
    line.ref_after_m = R.inside_after !== undefined ? +R.inside_after.toFixed(1) : null;
    line.ref_extra_m = R.detour_length !== undefined ? +(R.detour_length - R.section_length).toFixed(1) : null;
    line.bounds_maxdiff_m = +Math.max(...myBounds.map((v, k) => Math.abs(v - R.bounds[k]))).toExponential(2);
    const g = s.grid;
    line.grid_same = g ? (g.rows === R.grid_shape[0] && g.cols === R.grid_shape[1]) : null;
    if (s.detour && R.detour) {
      const same = s.detour.length === R.detour.length && s.detour.every((p, k) => Math.hypot(p[0] - R.detour[k][0], p[1] - R.detour[k][1]) < 1e-6);
      line.detour_identical = same;
      if (same) identical++;
    }
  }
  console.log(JSON.stringify(line));
});
console.log(JSON.stringify({
  stretches: res.stretches.length,
  suggested: accepted.size,
  length_before_km: +(before.length / 1000).toFixed(1), inside_before_km: +r1(before.total),
  on_track_before_km: +r1(before.on), off_track_before_km: +r1(before.off),
  length_after_km: +(after.length / 1000).toFixed(1), inside_after_km: +r1(after.total),
  off_track_after_km: +r1(after.off),
  length_after_m: +after.length.toFixed(1), inside_after_m: +after.total.toFixed(1),
  detours_identical_to_reference: ref ? `${identical}/${res.stretches.length}` : undefined,
  runtime_ms: ms,
}));
// check 3b(vi): point spacing and the sparse GPS warning (median over 50 m, Update 3)
const sp = Athar.geo.spacingStats(route.parts);
console.log(JSON.stringify({ points: route.parts.reduce((a, p) => a + p.length, 0), spacing_median_m: +sp.median.toFixed(1), spacing_p90_m: +sp.p90.toFixed(1), spacing_max_m: +sp.max.toFixed(1), sparse_warning: sp.median > 50 }));
if (opt('--out')) { writeGPX(opt('--out'), revised, 'Revised route (Athar browser engine)'); console.log('wrote', opt('--out')); }
