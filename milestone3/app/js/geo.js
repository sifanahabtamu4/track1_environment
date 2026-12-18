/* Athar shared geometry (browser main thread, Web Worker and Node tests).
 * All measurements are planar, in UTM zone 40N metres (EPSG:32640), like analysis/route_habitat_check.py.
 * Coordinates: [lon, lat] for WGS84 input/output, [x, y] for UTM.
 */
(function (root) {
  'use strict';
  const Athar = root.Athar = root.Athar || {};

  // ---------------------------------------------------------------- projection
  const UTM40N = '+proj=utm +zone=40 +datum=WGS84 +units=m +no_defs';
  let _proj = null;
  function projector() {
    if (!_proj) {
      const p4 = root.proj4;
      if (!p4) throw new Error('proj4 is not loaded');
      _proj = p4('EPSG:4326', UTM40N);
    }
    return _proj;
  }
  function toUTM(ll) { return projector().forward([ll[0], ll[1]]); }
  function toLonLat(xy) { return projector().inverse([xy[0], xy[1]]); }

  // ---------------------------------------------------------------- errors
  class RouteFileError extends Error {}

  // ---------------------------------------------------------------- route files
  const NS = '(?:[\\w.-]+:)?';
  function attr(attrs, name) {
    const m = new RegExp('\\b' + name + '\\s*=\\s*["\']([^"\']*)["\']').exec(attrs);
    return m ? m[1] : null;
  }
  function parseNumberPair(lonS, latS) {
    const lon = Number(lonS), lat = Number(latS);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return [lon, lat];
  }

  /** Parse a GPX or KML text. Returns {format, name, parts:[[{lon,lat,time?}...]]}.
   * Each GPX track segment or route, and each KML LineString, is one part (gaps are not driven). */
  function parseRouteText(text, filename) {
    filename = filename || '';
    if (typeof text !== 'string' || !text.trim()) throw new RouteFileError('The file is empty.');
    const lower = filename.toLowerCase();
    let format = lower.endsWith('.kml') ? 'kml' : lower.endsWith('.gpx') ? 'gpx' : null;
    if (!format) {
      if (/<\s*(?:[\w.-]+:)?kml\b/i.test(text)) format = 'kml';
      else if (/<\s*(?:[\w.-]+:)?gpx\b/i.test(text)) format = 'gpx';
      else throw new RouteFileError('Unsupported file. Choose a GPX file (.gpx) or a KML file (.kml).');
    }
    const parts = [];
    let name = null;
    if (format === 'gpx') {
      if (!/<\s*(?:[\w.-]+:)?gpx\b/i.test(text)) throw new RouteFileError('This is not a GPX file: no <gpx> element found.');
      const nm = /<(?:[\w.-]+:)?name>([^<]*)<\/(?:[\w.-]+:)?name>/i.exec(text);
      if (nm) name = nm[1].trim();
      const blockRe = new RegExp('<' + NS + '(trkseg|rte)\\b[^>]*>([\\s\\S]*?)<\\/' + NS + '\\1\\s*>', 'gi');
      let b;
      while ((b = blockRe.exec(text))) {
        const ptRe = new RegExp('<' + NS + '(trkpt|rtept)\\b([^>]*?)(\\/>|>([\\s\\S]*?)<\\/' + NS + '\\1\\s*>)', 'gi');
        const pts = [];
        let m;
        while ((m = ptRe.exec(b[2]))) {
          const pair = parseNumberPair(attr(m[2], 'lon'), attr(m[2], 'lat'));
          if (!pair) continue;
          const p = { lon: pair[0], lat: pair[1] };
          if (m[4]) {
            const t = /<(?:[\w.-]+:)?time>([^<]+)<\//i.exec(m[4]);
            if (t) { const ms = Date.parse(t[1].trim()); if (Number.isFinite(ms)) p.time = ms; }
          }
          pts.push(p);
        }
        if (pts.length >= 2) parts.push(pts);
      }
    } else {
      if (!/<\s*(?:[\w.-]+:)?kml\b/i.test(text)) throw new RouteFileError('This is not a KML file: no <kml> element found.');
      const nm = /<(?:[\w.-]+:)?name>([^<]*)<\/(?:[\w.-]+:)?name>/i.exec(text);
      if (nm) name = nm[1].trim();
      const lsRe = new RegExp('<' + NS + 'LineString\\b[^>]*>([\\s\\S]*?)<\\/' + NS + 'LineString\\s*>', 'gi');
      let b;
      while ((b = lsRe.exec(text))) {
        const c = new RegExp('<' + NS + 'coordinates[^>]*>([\\s\\S]*?)<\\/' + NS + 'coordinates\\s*>', 'i').exec(b[1]);
        if (!c) continue;
        const pts = [];
        for (const tok of c[1].trim().split(/\s+/)) {
          const f = tok.split(',');
          if (f.length < 2) continue;
          const pair = parseNumberPair(f[0], f[1]);
          if (pair) pts.push({ lon: pair[0], lat: pair[1] });
        }
        if (pts.length >= 2) parts.push(pts);
      }
    }
    if (!parts.length) {
      const cut = format === 'gpx' ? !/<\/\s*(?:[\w.-]+:)?gpx\s*>/i.test(text) : !/<\/\s*(?:[\w.-]+:)?kml\s*>/i.test(text);
      throw new RouteFileError('No route found in this file. Expected a GPX track or route, or a KML line, with at least two points.' +
        (cut ? ' The file looks damaged or cut short.' : ''));
    }
    for (const part of parts) for (const p of part) {
      if (p.lon < 45 || p.lon > 63 || p.lat < 15 || p.lat > 32) {
        throw new RouteFileError('This route is outside the area Athar supports (the UAE, measured in UTM zone 40N).');
      }
    }
    return { format, name, parts };
  }

  // ---------------------------------------------------------------- polylines (UTM)
  function cumulative(pts) {
    const cum = new Float64Array(pts.length);
    for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return cum;
  }
  function lineLength(pts) {
    let s = 0;
    for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return s;
  }
  function pointAt(pts, cum, d) {
    if (d <= 0) return pts[0].slice();
    const n = pts.length;
    if (d >= cum[n - 1]) return pts[n - 1].slice();
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const seg = cum[hi] - cum[lo];
    const t = seg > 0 ? (d - cum[lo]) / seg : 0;
    return [pts[lo][0] + t * (pts[hi][0] - pts[lo][0]), pts[lo][1] + t * (pts[hi][1] - pts[lo][1])];
  }
  /** Part of a polyline between distances a and b (like shapely.ops.substring for a <= b). */
  function substring(pts, cum, a, b) {
    const n = pts.length, L = cum[n - 1];
    a = Math.max(0, Math.min(L, a)); b = Math.max(0, Math.min(L, b));
    const out = [pointAt(pts, cum, a)];
    for (let i = 0; i < n; i++) if (cum[i] > a && cum[i] < b) out.push(pts[i].slice());
    out.push(pointAt(pts, cum, b));
    return out;
  }

  /** Spacing between consecutive points of each part (metres): median and 90th percentile
   * (numpy default linear interpolation). */
  function spacingStats(partsUTM) {
    const d = [];
    for (const pts of partsUTM) for (let i = 1; i < pts.length; i++) d.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    if (!d.length) return { n: 0, median: 0, p90: 0, max: 0 };
    d.sort((x, y) => x - y);
    const q = (p) => { const h = (d.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h); return d[lo] + (h - lo) * (d[hi] - d[lo]); };
    return { n: d.length, median: q(0.5), p90: q(0.9), max: d[d.length - 1] };
  }

  // ---------------------------------------------------------------- polygon sets (UTM)
  /** Build an indexed set of polygons from GeoJSON features (Polygon / MultiPolygon, WGS84). */
  function polySetFromFeatures(features, opts) {
    opts = opts || {};
    const polys = [];
    (features || []).forEach((f, fi) => {
      const g = f && f.geometry;
      if (!g) return;
      const list = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const rings of list) {
        const pr = [];
        let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
        for (const ring of rings) {
          const r = [];
          for (const c of ring) {
            const xy = opts.utm ? c : toUTM(c);
            r.push(xy);
            if (xy[0] < minx) minx = xy[0]; if (xy[0] > maxx) maxx = xy[0];
            if (xy[1] < miny) miny = xy[1]; if (xy[1] > maxy) maxy = xy[1];
          }
          if (r.length >= 3) pr.push(r);
        }
        if (pr.length) polys.push({ id: f.id !== undefined ? f.id : fi, rings: pr, bbox: [minx, miny, maxx, maxy] });
      }
    });
    return { polys };
  }
  function polysNear(set, minx, miny, maxx, maxy) {
    const out = [];
    for (const p of set.polys) {
      const b = p.bbox;
      if (b[0] <= maxx && b[2] >= minx && b[1] <= maxy && b[3] >= miny) out.push(p);
    }
    return out;
  }
  function pointInPoly(x, y, poly) {
    let inside = false;
    for (const r of poly.rings) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const yi = r[i][1], yj = r[j][1];
        if ((yi > y) !== (yj > y)) {
          const xc = (r[j][0] - r[i][0]) * (y - yi) / (yj - yi) + r[i][0];
          if (x < xc) inside = !inside;
        }
      }
    }
    return inside;
  }
  function insideWhich(x, y, polys) {
    for (const p of polys) {
      const b = p.bbox;
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (pointInPoly(x, y, p)) return p;
    }
    return null;
  }

  // Parameter t on segment AB where it meets segment CD (pushes 0..2 values into out).
  function segParams(ax, ay, bx, by, cx, cy, dx, dy, out) {
    const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
    const den = rx * sy - ry * sx;
    const qx = cx - ax, qy = cy - ay;
    if (den === 0) {
      if (qx * ry - qy * rx !== 0) return; // parallel, not collinear
      const rr = rx * rx + ry * ry;
      if (rr === 0) return;
      const t0 = (qx * rx + qy * ry) / rr, t1 = ((dx - ax) * rx + (dy - ay) * ry) / rr;
      if (t0 >= 0 && t0 <= 1) out.push(t0);
      if (t1 >= 0 && t1 <= 1) out.push(t1);
      return;
    }
    const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push(t);
  }

  /** Intervals [start, end] (distance along the polyline) that lie inside the union of the polygons.
   * Each interval carries the id of the polygon its midpoint is in (for counting patches). */
  function insideIntervals(pts, set) {
    const out = [];
    let cum = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      const L = Math.hypot(bx - ax, by - ay);
      if (L === 0) continue;
      const cand = polysNear(set, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by));
      if (cand.length) {
        const ts = [0, 1];
        for (const p of cand) for (const r of p.rings) {
          for (let k = 0, j = r.length - 1; k < r.length; j = k++) segParams(ax, ay, bx, by, r[j][0], r[j][1], r[k][0], r[k][1], ts);
        }
        ts.sort((x, y) => x - y);
        for (let k = 0; k + 1 < ts.length; k++) {
          const t0 = ts[k], t1 = ts[k + 1];
          if (t1 - t0 <= 1e-12) continue;
          const tm = (t0 + t1) / 2;
          const hit = insideWhich(ax + tm * (bx - ax), ay + tm * (by - ay), cand);
          if (hit) {
            const s = cum + t0 * L, e = cum + t1 * L;
            const last = out[out.length - 1];
            if (last && Math.abs(last[0][1] - s) < 1e-6) { last[0][1] = e; last[1].add(hit.id); }
            else out.push([[s, e], new Set([hit.id])]);
          }
        }
      }
      cum += L;
    }
    return { intervals: out.map((o) => o[0]), ids: out.reduce((acc, o) => { o[1].forEach((x) => acc.add(x)); return acc; }, new Set()) };
  }

  /** t-interval of segment A + t(B - A), t in [0,1], within distance w of segment CD (a convex stadium). */
  function stadiumT(ax, ay, bx, by, cx, cy, dx, dy, w) {
    const ex = bx - ax, ey = by - ay;
    let lo = Infinity, hi = -Infinity;
    const disk = (px, py) => {
      const a = ex * ex + ey * ey, b = 2 * (ex * (ax - px) + ey * (ay - py)), c = (ax - px) ** 2 + (ay - py) ** 2 - w * w;
      if (a === 0) { if (c <= 0) { lo = Math.min(lo, 0); hi = Math.max(hi, 1); } return; }
      const disc = b * b - 4 * a * c;
      if (disc < 0) return;
      const s = Math.sqrt(disc);
      lo = Math.min(lo, (-b - s) / (2 * a)); hi = Math.max(hi, (-b + s) / (2 * a));
    };
    disk(cx, cy); disk(dx, dy);
    const sx = dx - cx, sy = dy - cy, SL = Math.hypot(sx, sy);
    if (SL > 0) {
      const ux = sx / SL, uy = sy / SL, nx = -uy, ny = ux;
      // u(t) = u0 + t*du in [0, SL]; v(t) = v0 + t*dv in [-w, w]
      const u0 = (ax - cx) * ux + (ay - cy) * uy, du = ex * ux + ey * uy;
      const v0 = (ax - cx) * nx + (ay - cy) * ny, dv = ex * nx + ey * ny;
      let rlo = -Infinity, rhi = Infinity;
      const lin = (c0, dc, min, max) => {
        if (dc === 0) { if (c0 < min || c0 > max) { rlo = Infinity; rhi = -Infinity; } return; }
        let t1 = (min - c0) / dc, t2 = (max - c0) / dc;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        rlo = Math.max(rlo, t1); rhi = Math.min(rhi, t2);
      };
      lin(u0, du, 0, SL); lin(v0, dv, -w, w);
      if (rlo <= rhi) { lo = Math.min(lo, rlo); hi = Math.max(hi, rhi); }
    }
    lo = Math.max(lo, 0); hi = Math.min(hi, 1);
    return lo <= hi ? [lo, hi] : null;
  }

  /** Intervals of the polyline within distance w of any of the given segments [[ax,ay,bx,by],...]. */
  function nearSegmentsIntervals(pts, segs, w) {
    const raw = [];
    let cum = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      const L = Math.hypot(bx - ax, by - ay);
      if (L === 0) continue;
      const minx = Math.min(ax, bx) - w, maxx = Math.max(ax, bx) + w, miny = Math.min(ay, by) - w, maxy = Math.max(ay, by) + w;
      for (const s of segs) {
        if (Math.max(s[0], s[2]) < minx || Math.min(s[0], s[2]) > maxx || Math.max(s[1], s[3]) < miny || Math.min(s[1], s[3]) > maxy) continue;
        const r = stadiumT(ax, ay, bx, by, s[0], s[1], s[2], s[3], w);
        if (r && r[1] > r[0]) raw.push([cum + r[0] * L, cum + r[1] * L]);
      }
      cum += L;
    }
    return unionIntervals(raw);
  }

  /** Segments of a set of polylines (UTM) for corridor tests. */
  function segmentsOf(lines) {
    const segs = [];
    for (const pts of lines) for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    return segs;
  }
  function polygonEdges(polys) {
    const segs = [];
    for (const p of polys) for (const r of p.rings) for (let k = 0, j = r.length - 1; k < r.length; j = k++) segs.push([r[j][0], r[j][1], r[k][0], r[k][1]]);
    return segs;
  }

  // ---------------------------------------------------------------- interval algebra
  function unionIntervals(list) {
    const s = list.filter((x) => x[1] > x[0]).map((x) => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const iv of s) {
      const last = out[out.length - 1];
      if (last && iv[0] <= last[1] + 1e-9) last[1] = Math.max(last[1], iv[1]);
      else out.push(iv);
    }
    return out;
  }
  function intersectIntervals(A, B) {
    const out = [];
    let i = 0, j = 0;
    while (i < A.length && j < B.length) {
      const s = Math.max(A[i][0], B[j][0]), e = Math.min(A[i][1], B[j][1]);
      if (e > s) out.push([s, e]);
      if (A[i][1] < B[j][1]) i++; else j++;
    }
    return out;
  }
  function subtractIntervals(A, B) {
    const out = [];
    for (const a of A) {
      let s = a[0];
      for (const b of B) {
        if (b[1] <= s || b[0] >= a[1]) continue;
        if (b[0] > s) out.push([s, b[0]]);
        s = Math.max(s, b[1]);
        if (s >= a[1]) break;
      }
      if (s < a[1]) out.push([s, a[1]]);
    }
    return out.filter((x) => x[1] - x[0] > 1e-9);
  }
  function totalLength(ivs) { let s = 0; for (const iv of ivs) s += iv[1] - iv[0]; return s; }

  // ---------------------------------------------------------------- distance helpers
  function pointSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  /** Distance from a point to a polyline, and the along-distance of the nearest point. */
  function nearestOnLine(px, py, pts, cum) {
    let best = Infinity, along = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d < best) { best = d; along = cum[i] + t * Math.sqrt(L2); }
    }
    return { dist: best, along };
  }
  /** Distance from a point to the nearest polygon boundary within maxD (Infinity if none),
   * plus whether the point is inside one of the polygons. */
  function distanceToPolys(px, py, set, maxD) {
    const cand = polysNear(set, px - maxD, py - maxD, px + maxD, py + maxD);
    let best = Infinity, nearest = null;
    for (const p of cand) for (const r of p.rings) for (let k = 0, j = r.length - 1; k < r.length; j = k++) {
      const d = pointSegDist(px, py, r[j][0], r[j][1], r[k][0], r[k][1]);
      if (d < best) { best = d; nearest = p; }
    }
    const inside = insideWhich(px, py, cand);
    return { dist: best, inside: inside ? inside.id : null, nearest: nearest ? nearest.id : null };
  }
  // ---- shape size and spacing (Update 6 test-area guards). Rings are [[x, y], ...] in metres.
  /** Convex hull of points (monotone chain), counter-clockwise, without repeating the first point. */
  function convexHull(points) {
    const p = points.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  /** Narrowest width of a ring: the smallest distance between two parallel lines enclosing it (rotating calipers). */
  function minWidth(ring) {
    const h = convexHull(ring);
    if (h.length < 3) return 0;
    let best = Infinity;
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!L) continue;
      let m = 0;
      for (const q of h) m = Math.max(m, Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / L);
      best = Math.min(best, m);
    }
    return best;
  }
  /** Largest distance between two points of a ring. */
  function diameter(ring) {
    let m = 0;
    for (let i = 0; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) m = Math.max(m, Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]));
    return m;
  }
  /** Shortest distance between two rings; 0 if they touch, cross or one is inside the other. */
  function ringDistance(A, B) {
    const inRing = (x, y, r) => pointInPoly(x, y, { rings: [r] });
    if (A.some((q) => inRing(q[0], q[1], B)) || B.some((q) => inRing(q[0], q[1], A))) return 0;
    const hits = [];
    for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j + 1 < B.length; j++) {
      segParams(A[i][0], A[i][1], A[i + 1][0], A[i + 1][1], B[j][0], B[j][1], B[j + 1][0], B[j + 1][1], hits);
      if (hits.length) return 0;
    }
    let m = Infinity;
    const vs = (P, Q) => { for (const q of P) for (let j = 0; j + 1 < Q.length; j++) m = Math.min(m, pointSegDist(q[0], q[1], Q[j][0], Q[j][1], Q[j + 1][0], Q[j + 1][1])); };
    vs(A, B); vs(B, A);
    return m;
  }

  /** True if the polyline enters any polygon (crosses an edge or has a vertex inside). */
  function lineEntersPolys(pts, set) {
    if (!set || !set.polys.length) return false;
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      const cand = polysNear(set, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by));
      if (!cand.length) continue;
      const ts = [0, 1];
      for (const p of cand) for (const r of p.rings) for (let k = 0, j = r.length - 1; k < r.length; j = k++) segParams(ax, ay, bx, by, r[j][0], r[j][1], r[k][0], r[k][1], ts);
      ts.sort((x, y) => x - y);
      for (let k = 0; k + 1 < ts.length; k++) {
        if (ts[k + 1] - ts[k] <= 1e-12) continue;
        const tm = (ts[k] + ts[k + 1]) / 2;
        if (insideWhich(ax + tm * (bx - ax), ay + tm * (by - ay), cand)) return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- GPX output
  function xmlEscape(s) { return String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c])); }
  /** parts: [[{lon, lat, time?}...]]. Each part becomes one track segment. */
  function toGPX(parts, name, desc) {
    const segs = parts.map((pts) => '    <trkseg>\n' + pts.map((p) => {
      const t = p.time ? `<time>${new Date(p.time).toISOString()}</time>` : '';
      return `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${t}</trkpt>`;
    }).join('\n') + '\n    </trkseg>').join('\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="Athar" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      `  <metadata><name>${xmlEscape(name)}</name><desc>${xmlEscape(desc || '')}</desc><time>${new Date().toISOString()}</time></metadata>\n` +
      `  <trk><name>${xmlEscape(name)}</name>\n${segs}\n  </trk>\n</gpx>\n`;
  }

  Athar.geo = {
    UTM40N, toUTM, toLonLat, RouteFileError, parseRouteText,
    cumulative, lineLength, pointAt, substring, spacingStats,
    polySetFromFeatures, polysNear, pointInPoly, insideWhich, insideIntervals,
    stadiumT, nearSegmentsIntervals, segmentsOf, polygonEdges,
    unionIntervals, intersectIntervals, subtractIntervals, totalLength,
    pointSegDist, nearestOnLine, distanceToPolys, lineEntersPolys, toGPX, xmlEscape,
    convexHull, minWidth, diameter, ringDistance,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Athar.geo;
})(typeof self !== 'undefined' ? self : globalThis);
