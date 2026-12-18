/* Athar road crossings (browser main thread and Node tests).
 *
 * Rule: the route is driven by car. A car cannot drive straight across a dual carriageway or a major road
 * at any spot it likes, so a drawn line over such a road is not a real route. Where a route crosses a
 * major road, Athar replaces the straight crossing with what a driver would do:
 *   join the road on the near side, follow it (keeping one-way rules), turn at the nearest roundabout or
 *   junction (going all the way round a roundabout), come back on the far side, and leave the road where
 *   the route carries on.
 * Crossing under a bridge or over a tunnel is allowed as it is (that is a real underpass).
 * Small roads and sand tracks can be crossed directly.
 *
 * Road data: OpenStreetMap, fetched live from the Overpass API for the area around the route.
 * If it cannot be loaded, nothing is changed and the app says the roads were not checked.
 * Geometry is planar UTM 40N metres via Athar.geo, like the rest of the app.
 */
(function (root) {
  'use strict';
  const Athar = root.Athar = root.Athar || {};

  // roads a car may not cross at any point: these must be crossed at a roundabout or junction
  const MAJOR = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;
  // roads downloaded: the major ones plus local roads a driver can use to turn round
  const FETCH = '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$';
  const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  const GROUP_GAP = 400;   // m along the route: crossings closer than this are one crossing (both carriageways, slip roads)
  const MAX_EXTRA = 15000; // m: a legal crossing that adds more than this is not suggested; the crossing is flagged instead
  const EPS = 0.5;         // m: touching a road at a route point is not a crossing

  // ------------------------------------------------------------------ data
  function overpassQuery(b) { // b = [south, west, north, east]
    return `[out:json][timeout:25];way["highway"~"${FETCH}"](${b.map((v) => v.toFixed(5)).join(',')});out body;>;out skel qt;`;
  }
  async function fetchRoads(bbox, opts) {
    opts = opts || {};
    const body = 'data=' + encodeURIComponent(overpassQuery(bbox));
    let last = null;
    for (const url of opts.endpoints || ENDPOINTS) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), opts.timeout || 20000);
      try {
        const r = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
        if (!r.ok) throw new Error('road service replied ' + r.status);
        const j = await r.json();
        if (!j || !Array.isArray(j.elements)) throw new Error('road service sent no road data');
        return j;
      } catch (e) { last = e; } finally { clearTimeout(t); }
    }
    throw last || new Error('no road service');
  }

  // ------------------------------------------------------------------ graph
  function onewayOf(tags) {
    const o = tags.oneway;
    if (o === 'yes' || o === 'true' || o === '1') return 1;
    if (o === '-1' || o === 'reverse') return -1;
    if (o === 'no' || o === 'false' || o === '0') return 0;
    if (tags.junction === 'roundabout' || tags.junction === 'circular' || tags.highway === 'motorway') return 1; // OSM defaults
    return 0;
  }
  const yes = (v) => v !== undefined && v !== 'no';
  function buildNet(osm, geo) {
    const xy = new Map(), ll = new Map();
    for (const e of osm.elements) if (e.type === 'node') { xy.set(e.id, geo.toUTM([e.lon, e.lat])); ll.set(e.id, [e.lon, e.lat]); }
    const ways = [];
    for (const e of osm.elements) {
      if (e.type !== 'way' || !e.tags || !e.nodes) continue;
      const ids = e.nodes.filter((id) => xy.has(id));
      if (ids.length < 2) continue;
      ways.push({ id: e.id, tags: e.tags, ids, ow: onewayOf(e.tags), major: MAJOR.test(e.tags.highway || ''),
        raised: yes(e.tags.bridge) || yes(e.tags.tunnel), ring: e.tags.junction === 'roundabout' || e.tags.junction === 'circular' });
    }
    const adj = new Map(), nbr = new Map(), ringOf = new Map();
    const add = (a, b) => { const d = Math.hypot(xy.get(b)[0] - xy.get(a)[0], xy.get(b)[1] - xy.get(a)[1]); (adj.get(a) || adj.set(a, []).get(a)).push([b, d]); };
    const link = (a, b) => { (nbr.get(a) || nbr.set(a, new Set()).get(a)).add(b); (nbr.get(b) || nbr.set(b, new Set()).get(b)).add(a); };
    for (const w of ways) {
      for (let i = 0; i + 1 < w.ids.length; i++) {
        const a = w.ids[i], b = w.ids[i + 1];
        if (a === b) continue;
        if (w.ow >= 0) add(a, b);
        if (w.ow <= 0) add(b, a);
        link(a, b);
        if (w.ring) { ringOf.set(a, w); ringOf.set(b, w); }
      }
    }
    // a junction is a node where a driver can choose between 3 or more directions
    const isJunction = (id) => (nbr.get(id) || new Set()).size >= 3;
    return { xy, ll, ways, adj, isJunction, ringOf };
  }

  // ------------------------------------------------------------------ shortest paths (Dijkstra with a binary heap)
  function dijkstra(adjOf, src, limit) {
    const dist = new Map([[src, 0]]), prev = new Map(), heap = [[0, src]];
    const up = (i) => { while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const down = (i) => { for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } };
    while (heap.length) {
      const [d, u] = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; down(0); }
      if (d > dist.get(u) || d > limit) continue;
      for (const [v, w] of adjOf(u) || []) {
        const nd = d + w;
        if (nd < (dist.has(v) ? dist.get(v) : Infinity)) { dist.set(v, nd); prev.set(v, u); heap.push([nd, v]); up(heap.length - 1); }
      }
    }
    return { dist, prev };
  }
  const pathTo = (prev, src, dst) => { const p = [dst]; while (p[0] !== src) { const u = prev.get(p[0]); if (u === undefined) return null; p.unshift(u); } return p; };

  // ------------------------------------------------------------------ crossings
  function segX(p, q, a, b) { // proper crossing of route segment p-q with road segment a-b; returns {t,u} or null
    const rx = q[0] - p[0], ry = q[1] - p[1], sx = b[0] - a[0], sy = b[1] - a[1];
    const L = Math.hypot(rx, ry), S = Math.hypot(sx, sy);
    if (!L || !S) return null;
    // the two route points must lie clearly on opposite sides of the road line; points on the road (a route already
    // following it) and stretches running along it are not crossings
    const dp = (sx * (p[1] - a[1]) - sy * (p[0] - a[0])) / S, dq = (sx * (q[1] - a[1]) - sy * (q[0] - a[0])) / S;
    if (dp * dq >= 0 || Math.abs(dp) < 0.05 || Math.abs(dq) < 0.05) return null;
    const den = rx * sy - ry * sx;
    const t = ((a[0] - p[0]) * sy - (a[1] - p[1]) * sx) / den, u = ((a[0] - p[0]) * ry - (a[1] - p[1]) * rx) / den;
    if (t * L <= EPS || (1 - t) * L <= EPS || u < 0 || u > 1) return null;
    return { t, u };
  }

  /**
   * Make every crossing of a major road legal for a car.
   * parts: [[ [lon,lat], ... ], ...]; times: same shape (or null).
   * Returns { parts, times, fixes:[{at:[lon,lat], cut:[[lon,lat],[lon,lat]], via, road, addedM}], unresolved:[{at, road, reason}] }.
   */
  function fixCrossings(parts, times, osm, geo, opts) {
    opts = opts || {};
    const maxExtra = opts.maxExtra || MAX_EXTRA;
    const net = buildNet(osm, geo);
    // grid index of major road segments a car cannot cross on the surface
    const CELL = 300, grid = new Map(), segs = [];
    for (const w of net.ways) {
      if (!w.major || w.raised) continue;
      for (let i = 0; i + 1 < w.ids.length; i++) {
        const a = net.xy.get(w.ids[i]), b = net.xy.get(w.ids[i + 1]), k = segs.length;
        segs.push({ w, i, a, b });
        for (let gx = Math.floor(Math.min(a[0], b[0]) / CELL); gx <= Math.floor(Math.max(a[0], b[0]) / CELL); gx++)
          for (let gy = Math.floor(Math.min(a[1], b[1]) / CELL); gy <= Math.floor(Math.max(a[1], b[1]) / CELL); gy++)
            (grid.get(gx + ',' + gy) || grid.set(gx + ',' + gy, []).get(gx + ',' + gy)).push(k);
      }
    }
    const nameOf = (w) => w.tags.name || w.tags['name:en'] || w.tags.ref || (w.tags.highway || 'road').replace('_link', ' slip road').replace(/^\w/, (c) => c.toUpperCase()) + ' road';
    const fixes = [], unresolved = [], outParts = [], outTimes = [];
    let vid = 0;
    parts.forEach((pts, pi) => {
      const tm = (times && times[pi]) || pts.map(() => null);
      const U = pts.map((p) => geo.toUTM(p));
      const cum = [0]; for (let i = 1; i < U.length; i++) cum.push(cum[i - 1] + Math.hypot(U[i][0] - U[i - 1][0], U[i][1] - U[i - 1][1]));
      // 1) every crossing along this part
      const xs = [];
      for (let k = 0; k + 1 < U.length; k++) {
        const p = U[k], q = U[k + 1], seen = new Set();
        for (let gx = Math.floor(Math.min(p[0], q[0]) / CELL); gx <= Math.floor(Math.max(p[0], q[0]) / CELL); gx++)
          for (let gy = Math.floor(Math.min(p[1], q[1]) / CELL); gy <= Math.floor(Math.max(p[1], q[1]) / CELL); gy++)
            for (const si of grid.get(gx + ',' + gy) || []) {
              if (seen.has(si)) continue; seen.add(si);
              const s = segs[si], r = segX(p, q, s.a, s.b);
              if (!r) continue;
              const X = [p[0] + (q[0] - p[0]) * r.t, p[1] + (q[1] - p[1]) * r.t], at = cum[k] + r.t * (cum[k + 1] - cum[k]);
              if (xs.some((o) => o.s.w === s.w && Math.abs(o.at - at) < EPS)) continue; // the same crossing seen on two road segments
              xs.push({ k, t: r.t, at, X, s });
            }
      }
      xs.sort((a, b) => a.at - b.at);
      // 2) group crossings that belong together (two carriageways, slip roads)
      const groups = [];
      for (const x of xs) { const g = groups[groups.length - 1]; if (g && x.at - g[g.length - 1].at < GROUP_GAP) g.push(x); else groups.push([x]); }
      // 3) replace each group, last first so earlier indices stay valid
      let P = pts.map((p, i) => ({ ll: p, t: tm[i] }));
      for (let gi = groups.length - 1; gi >= 0; gi--) {
        const g = groups[gi], first = g[0], lastX = g[g.length - 1];
        // temporary nodes where the route meets the road, spliced into the road graph
        const extra = new Map();
        const splice = (x) => {
          const id = 'v' + (++vid), w = x.s.w, a = w.ids[x.s.i], b = w.ids[x.s.i + 1];
          net.xy.set(id, x.X); net.ll.set(id, geo.toLonLat(x.X));
          const da = Math.hypot(x.X[0] - net.xy.get(a)[0], x.X[1] - net.xy.get(a)[1]), db = Math.hypot(x.X[0] - net.xy.get(b)[0], x.X[1] - net.xy.get(b)[1]);
          const e = (u, v, d) => (extra.get(u) || extra.set(u, []).get(u)).push([v, d]);
          if (w.ow >= 0) { e(a, id, da); e(id, b, db); }
          if (w.ow <= 0) { e(b, id, db); e(id, a, da); }
          return id;
        };
        const vin = splice(first), vout = first === lastX ? vin : splice(lastX);
        const adjF = (u) => (net.adj.get(u) || []).concat(extra.get(u) || []);
        const rev = new Map();
        const allNodes = new Set([...net.adj.keys(), ...extra.keys()]);
        for (const u of allNodes) for (const [v, d] of adjF(u)) (rev.get(v) || rev.set(v, []).get(v)).push([u, d]);
        const straight = lastX.at - first.at, limit = straight + maxExtra;
        // does the route change sides of a two-way road here? Then the car has to turn round at a junction.
        const cnt = new Map(); g.forEach((x) => cnt.set(x.s.w, (cnt.get(x.s.w) || 0) + 1));
        const needTurn = [...cnt.entries()].some(([w, n]) => w.ow === 0 && n % 2 === 1);
        const F = dijkstra(adjF, vin, limit), B = dijkstra((u) => rev.get(u), vout, limit);
        let best = null;
        if (!needTurn && F.dist.has(vout)) best = { d: F.dist.get(vout), via: null };
        else for (const [n, d1] of F.dist) {
          if (typeof n === 'string' || !net.isJunction(n) || !B.dist.has(n)) continue;
          const d = d1 + B.dist.get(n);
          if (!best || d < best.d) best = { d, via: n };
        }
        const road = nameOf(first.s.w);
        if (!best || best.d - straight > maxExtra) {
          unresolved.push({ at: geo.toLonLat(first.X), road, reason: `no roundabout or junction within ${+(maxExtra / 1000).toFixed(1)} km extra driving` });
          continue;
        }
        let ids = best.via === null ? pathTo(F.prev, vin, vout) : pathTo(F.prev, vin, best.via).concat(pathTo(B.prev, vout, best.via).reverse().slice(1));
        if (!ids) { unresolved.push({ at: geo.toLonLat(first.X), road, reason: 'no road path found' }); continue; }
        // a U-turn at a roundabout goes all the way round it
        let viaKind = 'junction';
        for (let i = 1; i + 1 < ids.length; i++) {
          const ring = net.ringOf.get(ids[i]);
          if (ring) viaKind = 'roundabout';
          if (ring && ids[i - 1] === ids[i + 1]) {
            const r = ring.ids[0] === ring.ids[ring.ids.length - 1] ? ring.ids.slice(0, -1) : ring.ids.slice();
            const ordered = ring.ow < 0 ? r.slice().reverse() : r, j = ordered.indexOf(ids[i]);
            if (j >= 0) { const loop = ordered.slice(j + 1).concat(ordered.slice(0, j)); ids = ids.slice(0, i + 1).concat(loop, [ids[i]], ids.slice(i + 1)); i += loop.length + 1; }
          }
        }
        if (best.via === null && !ids.some((n, i) => i > 0 && i < ids.length - 1 && typeof n !== 'string' && net.isJunction(n))) viaKind = 'road';
        const roadPts = ids.map((n) => ({ ll: net.ll.get(n), t: null }));
        const lenRoad = ids.reduce((s, n, i) => i ? s + Math.hypot(net.xy.get(n)[0] - net.xy.get(ids[i - 1])[0], net.xy.get(n)[1] - net.xy.get(ids[i - 1])[1]) : 0, 0);
        P = P.slice(0, first.k + 1).concat(roadPts, P.slice(lastX.k + 1));
        // the straight crossing as drawn, 30 m either side, to show on the map where a car can't go
        const back = (x, sign) => { const p = U[x.k], q = U[x.k + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = Math.min(30, sign < 0 ? x.t * L : (1 - x.t) * L);
          return geo.toLonLat([x.X[0] + sign * (q[0] - p[0]) / L * d, x.X[1] + sign * (q[1] - p[1]) / L * d]); };
        const cut = [back(first, -1)].concat(g.map((x) => geo.toLonLat(x.X)), [back(lastX, 1)]);
        fixes.push({ at: net.ll.get(vin), cut, via: viaKind, road, addedM: Math.round(lenRoad - straight), part: pi });
      }
      outParts.push(P.map((o) => [+o.ll[0].toFixed(7), +o.ll[1].toFixed(7)]));
      outTimes.push(P.map((o) => o.t));
    });
    fixes.reverse();
    return { parts: outParts, times: outTimes, fixes, unresolved, roads: net.ways.filter((w) => w.major).length };
  }

  Athar.roads = { fetchRoads, fixCrossings, overpassQuery, MAJOR, GROUP_GAP, MAX_EXTRA };
  if (typeof module !== 'undefined' && module.exports) module.exports = Athar.roads;
})(typeof self !== 'undefined' ? self : this);
