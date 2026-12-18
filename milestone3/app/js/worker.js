/* Athar Web Worker: runs the route engine and live-mode logic off the main thread (BUILD_SPEC.md section 3). */
'use strict';
importScripts('https://cdn.jsdelivr.net/npm/proj4@2.23.0/dist/proj4.js', 'geo.js', 'engine.js', 'live.js');
const A = self.Athar;

let asabHabitat = null;   // EAD habitat (Asab demo area), polySet
let coverage = null;      // area the habitat data covers, polySet
let ctx = null;           // {settings, habitat, nogo, trackSegs}
let mode = 'dhafra';
let result = null;        // last analysis (UTM)
let session = null;       // live session

const ll = (pts) => pts.map((xy) => { const p = A.geo.toLonLat(xy); return [+p[0].toFixed(7), +p[1].toFixed(7)]; });
const utm = (pts) => pts.map((p) => A.geo.toUTM(p));
const linesOf = (features) => {
  const out = [];
  for (const f of features || []) {
    const g = f && f.geometry;
    if (!g) continue;
    if (g.type === 'LineString') out.push(utm(g.coordinates));
    else if (g.type === 'MultiLineString') g.coordinates.forEach((c) => out.push(utm(c)));
  }
  return out.filter((l) => l.length >= 2);
};

function serialiseAnalysis(res, partsUTM) {
  const g = A.geo;
  const parts = res.parts.map((p) => {
    const cum = g.cumulative(p.pts);
    const piece = (iv) => ll(g.substring(p.pts, cum, iv[0], iv[1]));
    return {
      length: p.length, total: p.split.total, on: p.split.onLen, off: p.split.offLen, withinNear: p.withinNear, nearDist: p.nearDist,
      startsInside: p.startsInside, endsInside: p.endsInside, outsideCoverage: p.outsideCoverage || 0,
      redOff: p.split.off.map(piece), redOn: p.split.on.map(piece), nogo: (p.nogo || []).map(piece),
    };
  });
  const m = A.engine.measure(partsUTM, ctx);
  return {
    parts,
    totals: {
      length: m.length, total: m.total, on: m.on, off: m.off, patches: m.patches,
      withinNear: parts.reduce((a, p) => a + p.withinNear, 0), nearDist: res.parts.length ? res.parts[0].nearDist : 200,
      outsideCoverage: parts.reduce((a, p) => a + p.outsideCoverage, 0),
      startsOrEndsInside: parts.some((p) => p.startsInside || p.endsInside),
      nogoEntered: parts.reduce((a, p) => a + p.nogo.length, 0) > 0,
      tracksLoaded: !!(ctx.trackSegs && ctx.trackSegs.length),
    },
    spacing: g.spacingStats(partsUTM),
    stretches: res.stretches.map((s) => ({
      id: s.id, part: s.part, start: s.start, end: s.end, status: s.status, reason: s.reason,
      insideBefore: s.insideBefore, insideAfter: s.insideAfter, insideBeforeTotal: s.insideBeforeTotal, insideAfterTotal: s.insideAfterTotal,
      nogoBefore: s.nogoBefore, planBefore: s.planBefore, planAfter: s.planAfter, clearanceBefore: s.clearanceBefore, clearanceAfter: s.clearanceAfter, extra: s.extra, sectionLength: s.sectionLength, detourLength: s.detourLength,
      sectionLL: ll(s.section), detourLL: s.detour ? ll(s.detour) : null, usedRaw: !!s.usedRaw,
    })),
  };
}

function serialiseEvent(ev) {
  const out = Object.assign({}, ev);
  for (const k of ['wayOut', 'backToRoute', 'returnPath']) if (ev[k]) out[k] = ll(ev[k]);
  return out;
}

const handlers = {
  async loadHabitat(m) {
    const res = await fetch(m.url);
    if (!res.ok) throw new Error(`Could not load habitat data (${res.status})`);
    const data = await res.json();
    asabHabitat = A.geo.polySetFromFeatures(data.features);
    const b = data.bbox_wgs84;
    if (b) coverage = A.geo.polySetFromFeatures([{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] } }]);
    return { count: asabHabitat.polys.length, bbox: b || null };
  },
  setLayers(m) {
    mode = m.mode;
    const settings = Object.assign({}, A.engine.SETTINGS[mode === 'walking' ? 'walking' : 'dhafra'], m.overrides || {});
    ctx = {
      settings,
      habitat: mode === 'walking' ? A.geo.polySetFromFeatures(m.testAreas || []) : asabHabitat,
      nogo: A.geo.polySetFromFeatures(m.nogo || []),
      trackSegs: A.geo.segmentsOf(linesOf(m.tracks)),
      coverage: mode === 'walking' ? null : coverage,
    };
    result = null;
    return { settings };
  },
  analyse(m) {
    if (!ctx || !ctx.habitat) throw new Error('Habitat data is not loaded yet.');
    const parts = m.parts.map(utm);
    result = A.engine.analyse(parts, ctx);
    result.partsUTM = parts;
    return serialiseAnalysis(result, parts);
  },
  revise(m) {
    if (!result) throw new Error('Check the route first.');
    const parts = A.engine.revise(result, new Set(m.accepted));
    const after = A.engine.measure(parts, ctx);
    return { parts: parts.map(ll), after };
  },
  liveStart(m) {
    session = new A.live.LiveSession({ ctx, routeParts: m.parts ? m.parts.map(utm) : null });
    return { ok: true, settings: ctx.settings };
  },
  fix(m) {
    if (!session) throw new Error('No trip running.');
    const xy = A.geo.toUTM([m.lon, m.lat]);
    return { events: session.fix({ x: xy[0], y: xy[1], accuracy: m.accuracy, t: m.t, lon: m.lon, lat: m.lat }).map(serialiseEvent) };
  },
  liveStop() {
    if (!session) return { summary: null };
    const s = session.summary();
    session = null;
    return { summary: s };
  },
};

self.onmessage = async (e) => {
  const m = e.data;
  try {
    const out = await handlers[m.type](m);
    self.postMessage({ id: m.id, ok: true, data: out });
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
