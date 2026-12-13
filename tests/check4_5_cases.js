// Checks 4 and 5: run the app's parser and engine on the practice routes and made-up cases.
// Compare with tests/EXPECTED.md (written before running).
// Usage: node check4_5_cases.js
'use strict';
const fs = require('fs');
const path = require('path');
const { Athar, REPO, loadHabitat, polySetFromFile } = require('./lib/load');

const D = Athar.engine.SETTINGS.dhafra;
const km = (m) => +(m / 1000).toFixed(2);
const asab = loadHabitat(path.join(REPO, 'data', 'asab_habitat.geojson'));

function run(file, habitat, extra) {
  let parsed;
  try {
    parsed = Athar.geo.parseRouteText(fs.readFileSync(file, 'utf8'), file);
  } catch (e) {
    return { file: path.basename(file), error: e.message, error_type: e.constructor.name };
  }
  const parts = parsed.parts.map((pts) => pts.map((p) => Athar.geo.toUTM([p.lon, p.lat])));
  const ctx = Object.assign({ settings: D, habitat, nogo: null, trackSegs: null }, extra || {});
  const res = Athar.engine.analyse(parts, ctx);
  const m = Athar.engine.measure(parts, ctx);
  const accepted = new Set(res.stretches.filter((s) => s.status === 'suggested').map((s) => s.id));
  const after = Athar.engine.measure(Athar.engine.revise(res, accepted), ctx);
  const out = {
    file: path.basename(file), format: parsed.format, parts: parts.length,
    length_km: +(m.length / 1000).toFixed(1), inside_km: km(m.total),
    within_200m_km: +(res.parts.reduce((a, p) => a + p.withinNear, 0) / 1000).toFixed(1),
    green_checked: m.total === 0, patches: m.patches,
    ends_inside_habitat: res.parts.some((p) => p.endsInside || p.startsInside),
    stretches: res.stretches.map((s) => ({ status: s.status, reason: s.reason, before_m: Math.round(s.insideBefore),
      after_m: s.insideAfter !== undefined ? Math.round(s.insideAfter) : null, extra_m: s.extra !== undefined ? Math.round(s.extra) : null })),
    inside_after_km: km(after.total),
  };
  if (ctx.nogo) {
    out.detours_enter_nogo = res.stretches.some((s) => s.detour && Athar.geo.lineEntersPolys(s.detour, ctx.nogo));
    out.detour_side = res.stretches.map((s) => s.detour ? (s.detour.reduce((a, p) => a + p[1], 0) / s.detour.length > s.section[0][1] ? 'north' : 'south') : null);
  }
  return out;
}

console.log('== Check 4: practice routes (Al Dhafra mode, data/asab_habitat.geojson)');
for (const f of ['1_crosses_habitat.gpx', '2_clean.gpx', '3_edge_touch.gpx', '4_two_parts.gpx', '5_route.kml', '6_broken.gpx']) {
  console.log(JSON.stringify(run(path.join(__dirname, 'routes', f), asab)));
}
const C = (f) => path.join(__dirname, 'cases', f);
console.log('== Check 5: made-up cases');
console.log('(a)', JSON.stringify(run(C('c5a_route.gpx'), polySetFromFile(C('c5a_square_habitat.geojson')))));
console.log('(b)', JSON.stringify(run(C('c5b_route.gpx'), polySetFromFile(C('c5b_surrounded_habitat.geojson')))));
for (const w of [10, 20, 30, 40, 60]) {
  console.log(`(c) gap ${w} m`, JSON.stringify(run(C('c5c_route_offset.gpx'), polySetFromFile(C(`c5c_gap${w}_habitat.geojson`)))));
}
console.log('(d)', JSON.stringify(run(C('c5d_route.gpx'), polySetFromFile(C('c5d_wall_habitat.geojson')))));
console.log('no-go one side', JSON.stringify(run(C('nogo_route.gpx'), polySetFromFile(C('nogo_habitat.geojson')), { nogo: polySetFromFile(C('nogo_area.geojson')) })));
console.log('no-go both sides', JSON.stringify(run(C('nogo_route.gpx'), polySetFromFile(C('nogo_habitat.geojson')), { nogo: polySetFromFile(C('nogo_both_area.geojson')) })));
