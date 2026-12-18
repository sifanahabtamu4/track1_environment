// Check 7: walking settings, desk test. Replays a made-up walk through live mode with random GPS error of 5-10 m.
// Expect: no false off-route alerts while following the route, and a warning when the walk heads into an area.
// Usage: node check7_walking_desk.js [runs per model, default 20] [--margin M] [--inside-confirm N] [--warn-confirm N]
//   The three options try candidate fixes for false alarms (off by default = the current walking settings).
'use strict';
const path = require('path');
const { Athar, REPO, readJSON, loadRoute } = require('./lib/load');

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? Number(argv[i + 1]) : undefined; };
const RUNS = argv[0] && !argv[0].startsWith('--') ? Number(argv[0]) : 20;
const S = Object.assign({}, Athar.engine.SETTINGS.walking);
if (opt('--margin') !== undefined) S.planMargin = opt('--margin');
if (opt('--inside-confirm') !== undefined) S.insideConfirm = opt('--inside-confirm');
if (opt('--warn-confirm') !== undefined) S.warnConfirm = opt('--warn-confirm');
if (opt('--plan-zone') !== undefined) S.planZone = !!opt('--plan-zone');
if (opt('--warn-dist') !== undefined) S.warnDist = opt('--warn-dist');
if (opt('--warn-heading') !== undefined) S.warnByHeading = !!opt('--warn-heading');
if (opt('--arrival') !== undefined) S.arrivalDist = opt('--arrival');
if (opt('--start-margin') !== undefined) S.margin = opt('--start-margin');
if (opt('--merge-gap') !== undefined) S.mergeGap = opt('--merge-gap');
if (opt('--offroute-dist') !== undefined) S.offRouteDist = opt('--offroute-dist');
if (opt('--offroute-time') !== undefined) S.offRouteTime = opt('--offroute-time');
const layers = readJSON(path.join(REPO, 'data', 'test_areas', 'example_test_areas.geojson'));
const byLayer = (l) => layers.features.filter((f) => f.properties.layer === l);
const ctx = {
  settings: S,
  habitat: Athar.geo.polySetFromFeatures(byLayer('test_area')),
  nogo: Athar.geo.polySetFromFeatures(byLayer('nogo')),
  trackSegs: null,
};
const route = loadRoute(path.join(__dirname, 'cases', 'walk_route_straight.gpx')).parts;
const plan = Athar.engine.analyse(route, ctx);
const accepted = new Set(plan.stretches.filter((s) => s.status === 'suggested').map((s) => s.id));
const revised = Athar.engine.revise(plan, accepted);
const mBefore = Athar.engine.measure(route, ctx), mAfter = Athar.engine.measure(revised, ctx);

// deterministic random numbers
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
function errorModel(kind, r) {
  if (kind === 'independent') return () => { const m = 5 + 5 * r(), a = 2 * Math.PI * r(); return [m * Math.cos(a), m * Math.sin(a)]; };
  let m = 5 + 5 * r(), a = 2 * Math.PI * r(); // correlated: slowly drifting offset, magnitude kept in 5..10 m
  return () => { a += 0.15 * gauss(r); m = Math.min(10, Math.max(5, m + 0.3 * gauss(r))); return [m * Math.cos(a), m * Math.sin(a)]; };
}
function walk(pts, speed, untilAlong) {
  const cum = Athar.geo.cumulative(pts), L = Math.min(untilAlong === undefined ? Infinity : untilAlong, cum[cum.length - 1]);
  const out = [];
  for (let d = 0; d <= L; d += speed) out.push(Athar.geo.pointAt(pts, cum, d));
  return out;
}
function simulate(positions, kind, seed, wobble) {
  const r = mulberry32(seed), err = errorModel(kind, r);
  const s = new Athar.live.LiveSession({ ctx, routeParts: revised });
  const events = [];
  let wob = 0;
  positions.forEach((p, i) => {
    const e = err();
    wob = wobble ? Math.max(-wobble, Math.min(wobble, wob + 0.5 * gauss(r))) : 0;
    for (const ev of s.fix({ x: p[0] + e[0], y: p[1] + e[1] + wob, accuracy: 8, t: i * 1000 })) {
      if (ev.type !== 'status') events.push(Object.assign({ t: i }, ev));
    }
  });
  return { events, summary: s.summary() };
}

const speed = S.speedKmh / 3.6; // 1.25 m/s
const follow = walk(revised[0], speed);
const report = {
  plan: {
    straight_route_m: +mBefore.length.toFixed(1), inside_test_areas_before_m: +mBefore.total.toFixed(1),
    stretches: plan.stretches.map((s) => ({ id: s.id, status: s.status, before_m: +s.insideBefore.toFixed(1), after_m: s.insideAfter !== undefined ? +s.insideAfter.toFixed(1) : null,
      nogo_before_m: +s.nogoBefore.toFixed(1), extra_m: s.extra !== undefined ? +s.extra.toFixed(1) : null })),
    revised_route_m: +mAfter.length.toFixed(1), inside_test_areas_after_m: +mAfter.total.toFixed(1),
    revised_enters_nogo: Athar.geo.lineEntersPolys(revised[0], ctx.nogo),
    revised_closest_to_area_m: (() => { const p = revised[0], c = Athar.geo.cumulative(p); let m = Infinity; for (let d = 0; d <= c[c.length - 1]; d += 0.25) { const q = Athar.geo.pointAt(p, c, d); for (const set of [ctx.habitat, ctx.nogo]) { const r = Athar.geo.distanceToPolys(q[0], q[1], set, 100); m = Math.min(m, r.inside !== null ? 0 : r.dist); } } return +m.toFixed(1); })(),
  },
  settings_tried: { planMargin: S.planMargin || 0, planZone: !!S.planZone, warnDist: S.warnDist, warnByHeading: S.warnByHeading !== false,
    insideConfirm: S.insideConfirm || 1, warnConfirm: S.warnConfirm || 1, arrivalDist: S.arrivalDist, margin: S.margin, mergeGap: S.mergeGap,
    offRouteDist: S.offRouteDist, offRouteTime: S.offRouteTime },
  follow_route: {},
  head_into_area: {},
};
// walker wobble: a sideways offset that wanders within ±wobble metres, on top of the drifting GPS error (Update 5 adds 3 m)
for (const [kind, wobble] of [['correlated', 0], ['independent', 0], ['correlated', 1.5], ['correlated', 3]]) {
  const key = `${kind}${wobble ? `+walker_wobble_${wobble}m` : ''}`;
  let off = 0, warn = 0, inside = 0, runsWithOff = 0, runsWithInside = 0, arrived = 0, runsWithWarn = 0;
  for (let k = 0; k < RUNS; k++) {
    const { events } = simulate(follow, kind, 1000 + k, wobble);
    const o = events.filter((e) => e.type === 'offroute').length;
    off += o; if (o) runsWithOff++;
    warn += events.filter((e) => e.type === 'warn').length;
    const ins = events.filter((e) => e.type === 'inside').length;
    inside += ins; if (ins) runsWithInside++;
    if (events.some((e) => e.type === 'warn')) runsWithWarn++;
    if (events.some((e) => e.type === 'arrived')) arrived++;
  }
  report.follow_route[key] = { runs: RUNS, offroute_alerts: off, runs_with_offroute: runsWithOff, warnings: warn, warnings_per_walk: +(warn / RUNS).toFixed(2), runs_with_warning: runsWithWarn, inside_alerts: inside, runs_with_inside_alert: runsWithInside, runs_arrived: arrived };
}

// Around halfway (at the point of the middle third farthest from any area), walk straight toward the nearest
// test area and into it.
const cum = Athar.geo.cumulative(revised[0]);
const Ltot = cum[cum.length - 1];
let half = Ltot / 2, bestD = -1;
for (let d = Ltot / 3; d <= 2 * Ltot / 3; d += 1) {
  const p = Athar.geo.pointAt(revised[0], cum, d), dd = Athar.geo.distanceToPolys(p[0], p[1], ctx.habitat, 100).dist;
  if (dd > bestD) { bestD = dd; half = d; }
}
const first = walk(revised[0], speed, half);
const here = first[first.length - 1];
const centres = ctx.habitat.polys.map((p) => { const r = p.rings[0].slice(0, -1); return [r.reduce((a, q) => a + q[0], 0) / r.length, r.reduce((a, q) => a + q[1], 0) / r.length]; });
const target = centres.sort((a, b) => Math.hypot(a[0] - here[0], a[1] - here[1]) - Math.hypot(b[0] - here[0], b[1] - here[1]))[0];
const toward = walk([here, target], speed).slice(1);
const positions = first.concat(toward);
const turnT = first.length - 1;
const enterT = positions.findIndex((p, i) => i > turnT && Athar.geo.distanceToPolys(p[0], p[1], ctx.habitat, 0).inside !== null);
for (const kind of ['correlated', 'independent']) {
  const rows = [];
  for (let k = 0; k < RUNS; k++) {
    const { events } = simulate(positions, kind, 5000 + k, 0);
    const w = events.find((e) => e.type === 'warn' && e.t >= turnT);
    const o = events.find((e) => e.type === 'offroute' && e.t >= turnT);
    const ins = events.find((e) => e.type === 'inside' && e.t >= turnT);
    rows.push({ warn_s_after_turn: w ? w.t - turnT : null, warn_s_before_entering: w ? enterT - w.t : null,
      true_dist_at_warning_m: w ? +Athar.geo.distanceToPolys(positions[w.t][0], positions[w.t][1], ctx.habitat, 100).dist.toFixed(1) : null,
      offroute_s_after_turn: o ? o.t - turnT : null, return_path: o ? !!o.returnPath : null, inside_alert: !!ins, way_out: ins ? !!ins.wayOut : null });
  }
  const warned = rows.filter((r) => r.warn_s_after_turn !== null);
  report.head_into_area[kind] = {
    runs: RUNS, true_distance_at_turn_m: +Athar.geo.distanceToPolys(here[0], here[1], ctx.habitat, 200).dist.toFixed(1), seconds_from_turn_to_entering: enterT - turnT,
    runs_with_warning_before_entering: rows.filter((r) => r.warn_s_before_entering > 0).length,
    median_warning_s_before_entering: warned.length ? warned.map((r) => r.warn_s_before_entering).sort((a, b) => a - b)[Math.floor(warned.length / 2)] : null,
    runs_with_offroute_alert: rows.filter((r) => r.offroute_s_after_turn !== null).length,
    runs_with_inside_alert: rows.filter((r) => r.inside_alert).length,
    runs_with_inside_alert_and_way_out: rows.filter((r) => r.inside_alert && r.way_out).length,
    example: rows[0],
  };
}
console.log(JSON.stringify(report, null, 1));
