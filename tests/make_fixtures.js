// Generate the made-up test fixtures in tests/cases/ (no real routes; habitat shapes are invented).
// Run: node make_fixtures.js   (overwrites tests/cases/*)
'use strict';
const fs = require('fs');
const path = require('path');
const { Athar } = require('./lib/load');

const OUT = path.join(__dirname, 'cases');
fs.mkdirSync(OUT, { recursive: true });

// Made-up origin in open desert inside the Asab demo area (UTM 40N metres).
const O = Athar.geo.toUTM([54.300, 23.050]);
const ll = (x, y) => { const p = Athar.geo.toLonLat([O[0] + x, O[1] + y]); return [+p[0].toFixed(7), +p[1].toFixed(7)]; };
const rect = (x0, y0, x1, y1) => [[ll(x0, y0), ll(x1, y0), ll(x1, y1), ll(x0, y1), ll(x0, y0)]];
const fc = (features, name) => ({ type: 'FeatureCollection', name, features });
const poly = (rings, props) => ({ type: 'Feature', properties: props || {}, geometry: { type: 'Polygon', coordinates: rings } });
const line = (coords, props) => ({ type: 'Feature', properties: props || {}, geometry: { type: 'LineString', coordinates: coords } });
const gpx = (parts, name) => Athar.geo.toGPX(parts.map((pts) => pts.map(([x, y]) => { const p = ll(x, y); return { lon: p[0], lat: p[1] }; })), name, 'Made-up test route (not a real drive).');
// write a file only if its content changed (GPX metadata timestamps ignored), so re-running leaves unchanged fixtures alone
const sameIgnoringTime = (a, b) => a.replace(/<time>[^<]*<\/time>/g, '') === b.replace(/<time>[^<]*<\/time>/g, '');
const writeIfChanged = (file, text) => { if (fs.existsSync(file) && sameIgnoringTime(fs.readFileSync(file, 'utf8'), text)) return; fs.writeFileSync(file, text); };
const write = (name, data) => writeIfChanged(path.join(OUT, name), typeof data === 'string' ? data : JSON.stringify(data, null, 1));

// --- Existing tracks (check 3b): 1 km habitat square, track enters from the west and turns north in the middle,
//     route runs 5 m north of the track and carries straight on east.
write('tracks_habitat_square.geojson', fc([poly(rect(0, 0, 1000, 1000), { name: 'made-up habitat square' })], 'made-up habitat'));
write('tracks_track.geojson', fc([line([ll(-1500, 500), ll(500, 500), ll(500, 1600)], { name: 'made-up existing track', layer: 'track' })], 'made-up existing tracks'));
write('tracks_route.gpx', gpx([[[-1500, 505], [2500, 505]]], 'Made-up route beside a track'));

// --- Check 5(a): square on a straight route -> detour goes around it, 0 m inside.
write('c5a_square_habitat.geojson', fc([poly(rect(0, -200, 400, 200))], 'check 5a'));
write('c5a_route.gpx', gpx([[[-2000, 0], [2400, 0]]], 'Check 5a straight route'));

// --- Check 5(b): destination surrounded by habitat -> shortest crossing plus a warning.
//     A solid habitat block 800 m across; the route ends at its centre.
write('c5b_surrounded_habitat.geojson', fc([poly(rect(-400, -400, 400, 400))], 'check 5b'));
write('c5b_route.gpx', gpx([[[-2000, 1700], [0, 0]]], 'Check 5b route ending inside habitat'));

// --- Check 5(c): gaps between two habitat blocks; the route goes straight through the gap.
//     Blocks extend 3 km either side (beyond the 1 km corridor), so the only cheap way is the gap.
for (const w of [10, 20, 30, 40, 60]) {
  write(`c5c_gap${w}_habitat.geojson`, fc([poly(rect(-3000, -100, -w / 2, 100)), poly(rect(w / 2, -100, 3000, 100))], `check 5c gap ${w} m`));
}
write('c5c_route.gpx', gpx([[[0, -1500], [0, 1500]]], 'Check 5c route through the gap'));
// variant with the route offset 300 m from the gap, so the detour has to choose the gap
write('c5c_route_offset.gpx', gpx([[[300, -1500], [300, 1500]]], 'Check 5c route 300 m from the gap'));

// --- Check 5(d): no detour within max extra -> "No safe detour found".
//     A habitat wall 300 m thick, 6 km long, crossed at right angles: no way round within the corridor.
write('c5d_wall_habitat.geojson', fc([poly(rect(-3000, -150, 3000, 150))], 'check 5d'));
write('c5d_route.gpx', gpx([[[0, -1500], [0, 1500]]], 'Check 5d route across a wall'));

// --- No-go test: square habitat with a no-go area blocking the north side of the detour.
write('nogo_habitat.geojson', fc([poly(rect(0, -200, 400, 200))], 'no-go test habitat'));
write('nogo_area.geojson', fc([poly(rect(-300, 150, 700, 1200), { layer: 'nogo' })], 'no-go test area'));
write('nogo_route.gpx', gpx([[[-2000, 0], [2400, 0]]], 'No-go test route'));
write('nogo_both_area.geojson', fc([poly(rect(-300, 150, 700, 1200), { layer: 'nogo' }), poly(rect(-300, -1200, 700, -150), { layer: 'nogo' })], 'no-go areas on both sides'));

console.log('wrote fixtures to', OUT);

// --- Example test areas for Test area mode and the walking desk test (check 7), made-up open ground.
//     Walk from START to END (450 m due east). Three test areas and one no-go area cross the straight line;
//     areas are 25-30 m across with 65 m between neighbours: at least about 60 m, so the 25 m planning zones
//     stay 15 m apart and a route could pass between them (BUILD_SPEC.md section 10).
const W0 = [3000, 3000]; // offset from the fixture origin, metres
const wr = (cx, cy, w, h) => rect(W0[0] + cx - w / 2, W0[1] + cy - h / 2, W0[0] + cx + w / 2, W0[1] + cy + h / 2);
const pt = (x, y, props) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: ll(W0[0] + x, W0[1] + y) } });
const example = fc([
  poly(wr(100, 4, 30, 30), { layer: 'test_area', name: 'Test area A' }),
  poly(wr(195, -4, 30, 30), { layer: 'test_area', name: 'Test area B' }),
  poly(wr(287.5, 3, 25, 25), { layer: 'test_area', name: 'Test area C' }),
  poly(wr(375, -10, 20, 34), { layer: 'nogo', name: 'No-go area' }),
  pt(0, 0, { layer: 'marker', name: 'Start' }),
  pt(450, 0, { layer: 'marker', name: 'End' }),
], 'Athar example test areas (made up)');
example.athar = { kind: 'athar-layers', mode: 'walking', note: 'Made-up example. Test areas are not real habitat.' };
fs.mkdirSync(path.join(__dirname, '..', 'data', 'test_areas'), { recursive: true });
writeIfChanged(path.join(__dirname, '..', 'data', 'test_areas', 'example_test_areas.geojson'), JSON.stringify(example, null, 1));
write('walk_route_straight.gpx', gpx([[[W0[0], W0[1]], [W0[0] + 450, W0[1]]]], 'Straight walk from Start to End'));
console.log('wrote data/test_areas/example_test_areas.geojson');

// --- Update 6: made-up cases for the Test area mode guards, the detour-loop fix and the long-detour line.
//     Each pair (layers + route) is loaded on its own in Test area mode. All shapes are invented.
const layersFC = (features, name) => Object.assign(fc(features, name), { athar: { kind: 'athar-layers', mode: 'walking', note: 'Made-up test case. Test areas are not real habitat.' } });
const at = (ox, oy) => ({ r: (x0, y0, x1, y1) => rect(ox + x0, oy + y0, ox + x1, oy + y1), g: (pts, name) => gpx([pts.map(([x, y]) => [ox + x, oy + y])], name) });
{ // loop: tiny area (7.3 x 4.5 m); a 37.7 m route clips it. The end is 4.7 m from the area (inside the 25 m zone), the start 25.3 m.
  // Before the fix (zone cells at 30x, zone-only keep rule): a 105 m detour (2.8 x the stretch); after: 44 m. Guards: end near, small area, short route.
  const c = at(6000, 3000);
  write('u6_loop_layers.geojson', layersFC([poly(c.r(0, 0, 7.3, 4.5), { layer: 'test_area', name: 'Test area B' })], 'Update 6: detour loop (made up)'));
  write('u6_loop_route.gpx', c.g([[-24, -8], [12, 3]], 'Update 6: short route clipping a tiny test area'));
}
{ // ends near: the 450 m route starts 10 m from one 30 x 30 m test area and ends 10 m from another. Only the ends guard
  // ("Start and end are within 25 m"); the loop case above shows the single-end form ("End is within 25 m").
  const c = at(6000, 3500);
  write('u6_ends_near_layers.geojson', layersFC([poly(c.r(-40, -15, -10, 15), { layer: 'test_area', name: 'Test area A' }), poly(c.r(460, -15, 490, 15), { layer: 'test_area', name: 'Test area B' })], 'Update 6: route ends near test areas (made up)'));
  write('u6_ends_near_route.gpx', c.g([[0, 0], [450, 0]], 'Update 6: route starting and ending 10 m from test areas'));
}
{ // small area: a normal 30 x 30 m area and an 8 x 5 m one on a 450 m walk. Only the small-area guard.
  const c = at(6000, 4000);
  write('u6_small_area_layers.geojson', layersFC([poly(c.r(100, -15, 130, 15), { layer: 'test_area', name: 'Test area A' }), poly(c.r(300, -2.5, 308, 2.5), { layer: 'test_area', name: 'Test area B' })], 'Update 6: small test area (made up)'));
  write('u6_small_area_route.gpx', c.g([[0, 0], [450, 0]], 'Update 6: 450 m walk past a small test area'));
}
{ // short route: a 60 m walk, the test area 90 m beyond its end. Only the short-route guard.
  const c = at(6000, 4500);
  write('u6_short_route_layers.geojson', layersFC([poly(c.r(150, -15, 180, 15), { layer: 'test_area', name: 'Test area A' })], 'Update 6: short route (made up)'));
  write('u6_short_route_route.gpx', c.g([[0, 0], [60, 0]], 'Update 6: 60 m walk'));
}
{ // accidental: three normal areas, a 4 km x 0.3 km sliver 2 km away, and a normal area 20 km away.
  const c = at(6000, 5000);
  write('u6_accidental_layers.geojson', layersFC([
    poly(c.r(0, 0, 30, 30), { layer: 'test_area', name: 'Test area A' }), poly(c.r(95, 0, 125, 30), { layer: 'test_area', name: 'Test area B' }),
    poly(c.r(190, 0, 220, 30), { layer: 'test_area', name: 'Test area C' }),
    poly(c.r(-2000, 2000, 2000, 2300), { layer: 'test_area', name: 'Test area D' }), poly(c.r(20000, 0, 20030, 30), { layer: 'test_area', name: 'Test area E' }),
  ], 'Update 6: accidental-looking test areas (made up)'));
}
{ // long detour: a 70 x 6 m no-go wall across a 450 m walk; the detour round it is about 2.1 x the stretch it replaces.
  const c = at(6000, 6000);
  write('u6_long_detour_layers.geojson', layersFC([poly(c.r(220, -35, 226, 35), { layer: 'nogo', name: 'No-go wall' })], 'Update 6: long detour (made up)'));
  write('u6_long_detour_route.gpx', c.g([[0, 0], [450, 0]], 'Update 6: 450 m walk across a no-go wall'));
}
console.log('wrote Update 6 cases');
