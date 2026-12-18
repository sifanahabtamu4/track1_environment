/* Athar detour engine: a port of analysis/detour_suggest.py (the reference), plus no-go areas
 * (BUILD_SPEC.md section 5.1) and existing tracks (section 5.3).
 * Works in UTM zone 40N metres. Depends on Athar.geo.
 *
 * Fidelity notes (so the browser engine reproduces the Python engine, check 2):
 *  - the grid origin is the bounding box of shapely's section.buffer(CORRIDOR), so the GEOS
 *    round-buffer vertex generation (with its input-line simplifier) is reproduced below;
 *  - cells are habitat / in the corridor when their CENTRE is inside (shapely.contains_xy);
 *  - A* uses the same move order, cost (length x mean of the two cells' costs), heuristic and
 *    tie-break order as heapq on (f, (row, col));
 *  - the path is simplified like shapely's LineString.simplify(CELL) (GEOS topology-preserving
 *    Douglas-Peucker).
 */
(function (root) {
  'use strict';
  const Athar = root.Athar = root.Athar || {};
  const G = () => Athar.geo;

  // BUILD_SPEC.md sections 5.2, 5.3 and 7.2. Evidence settings: do not change without the team.
  const SETTINGS = {
    dhafra: {
      cell: 25, habitatCost: 30, corridor: 1000, maxExtra: 2000, mergeGap: 500, margin: 150, trackHalfWidth: 15,
      warnDist: 500, offRouteDist: 75, offRouteTime: 10, accuracyLimit: 30, cooldown: 15, arrivalDist: 50,
      speedKmh: 40,
    },
    walking: {
      cell: 2, habitatCost: 30, corridor: 60, maxExtra: 150, mergeGap: 30, margin: 10, trackHalfWidth: 2,
      warnDist: 15, offRouteDist: 20, offRouteTime: 5, accuracyLimit: 15, cooldown: 5, arrivalDist: 12, // off-route 20 m / 5 s: Update 5
      speedKmh: 4.5,
      // Update 4 (walking only): detours keep planMargin clear of test areas and no-go areas (planning zones);
      // warnings by distance only (no heading); warning and inside alert each need 3 consecutive readings.
      planMargin: 25, planCost: 3, planZone: true, warnByHeading: false, warnConfirm: 3, insideConfirm: 3,
    },
  };

  // ------------------------------------------------------------ exact orientation (like GEOS DD)
  const SCALE = 2 ** 60;
  function orient(ax, ay, bx, by, cx, cy) {
    const detleft = (ax - cx) * (by - cy), detright = (ay - cy) * (bx - cx), det = detleft - detright;
    const detsum = Math.abs(detleft) + Math.abs(detright);
    if (Math.abs(det) > 1e-15 * detsum + 1e-300) return det > 0 ? 1 : det < 0 ? -1 : 0;
    // exact fallback with integers (UTM coordinates are multiples of 2^-60 here)
    try {
      const A = (v) => BigInt(v * SCALE);
      const X1 = A(bx) - A(ax), Y1 = A(by) - A(ay), X2 = A(cx) - A(ax), Y2 = A(cy) - A(ay);
      const d = X1 * Y2 - Y1 * X2;
      return d > 0n ? 1 : d < 0n ? -1 : 0;
    } catch (e) {
      return det > 0 ? 1 : det < 0 ? -1 : 0;
    }
  }
  const CW = -1, CCW = 1;

  // JTS/GEOS Distance.pointToSegment
  function ptSeg(px, py, ax, ay, bx, by) {
    if (ax === bx && ay === by) return Math.sqrt((px - ax) * (px - ax) + (py - ay) * (py - ay));
    const len2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
    const r = ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / len2;
    if (r <= 0.0) return Math.sqrt((px - ax) * (px - ax) + (py - ay) * (py - ay));
    if (r >= 1.0) return Math.sqrt((px - bx) * (px - bx) + (py - by) * (py - by));
    const s = ((ay - py) * (bx - ax) - (ax - px) * (by - ay)) / len2;
    return Math.abs(s) * Math.sqrt(len2);
  }

  // ------------------------------------------------------------ GEOS buffer bounds
  function removeRepeated(pts) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const l = out[out.length - 1];
      if (pts[i][0] !== l[0] || pts[i][1] !== l[1]) out.push(pts[i]);
    }
    return out;
  }
  // GEOS BufferInputLineSimplifier
  function bufferInputSimplify(pts, signedTol) {
    const tol = Math.abs(signedTol), angleOrientation = signedTol < 0 ? CW : CCW, n = pts.length;
    if (n <= 2) return pts.slice();
    const del = new Uint8Array(n);
    const next = (i) => { let j = i + 1; while (j < n && del[j]) j++; return j; };
    const isShallow = (p0, p1, p2) => ptSeg(p1[0], p1[1], p0[0], p0[1], p2[0], p2[1]) < tol;
    const deletable = (i0, i1, i2) => {
      const p0 = pts[i0], p1 = pts[i1], p2 = pts[i2];
      if (orient(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]) !== angleOrientation) return false;
      if (!isShallow(p0, p1, p2)) return false;
      // isShallowSampled(p0, p1, i0, i2): GEOS passes the middle point as "p2"
      let inc = Math.trunc((i2 - i0) / 10);
      if (inc <= 0) inc = 1;
      for (let i = i0; i < i2; i += inc) if (!isShallow(p0, p1, pts[i])) return false;
      return true;
    };
    let changed;
    do {
      changed = false;
      let index = 1, mid = next(index), last = next(mid);
      while (last < n) {
        let midDeleted = false;
        if (deletable(index, mid, last)) { del[mid] = 1; midDeleted = true; changed = true; }
        index = midDeleted ? last : mid;
        mid = next(index); last = next(mid);
      }
    } while (changed);
    return pts.filter((_, i) => !del[i]);
  }
  /** Bounding box of shapely LineString.buffer(d) (round caps and joins, 16 segments per quadrant). */
  function geosBufferBounds(inPts, d) {
    const pts = removeRepeated(inPts);
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    const add = (x, y) => { if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; };
    if (pts.length < 2) { const p = pts[0]; return [p[0] - d, p[1] - d, p[0] + d, p[1] + d]; }
    const quantum = Math.PI / 2.0 / 16;
    const offset = (p0, p1, sideSign) => {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.sqrt(dx * dx + dy * dy);
      const ux = sideSign * d * dx / len, uy = sideSign * d * dy / len;
      return [[p0[0] - uy, p0[1] + ux], [p1[0] - uy, p1[1] + ux]];
    };
    const fillet = (p, startAngle, endAngle, direction) => {
      const directionFactor = direction === CW ? -1 : 1;
      const totalAngle = Math.abs(startAngle - endAngle);
      const nSegs = Math.trunc(totalAngle / quantum + 0.5);
      if (nSegs < 1) return;
      const angleInc = totalAngle / nSegs;
      for (let i = 0; i < nSegs; i++) {
        const angle = startAngle + directionFactor * i * angleInc;
        add(p[0] + d * Math.cos(angle), p[1] + d * Math.sin(angle));
      }
    };
    const cornerFillet = (p, p0, p1, direction) => {
      let startAngle = Math.atan2(p0[1] - p[1], p0[0] - p[0]);
      const endAngle = Math.atan2(p1[1] - p[1], p1[0] - p[0]);
      if (direction === CW) { if (startAngle <= endAngle) startAngle += 2.0 * Math.PI; }
      else if (startAngle >= endAngle) startAngle -= 2.0 * Math.PI;
      add(p0[0], p0[1]);
      fillet(p, startAngle, endAngle, direction);
      add(p1[0], p1[1]);
    };
    const endCap = (p0, p1) => {
      const offL = offset(p0, p1, 1), offR = offset(p0, p1, -1);
      const angle = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      add(offL[1][0], offL[1][1]);
      fillet(p1, angle + Math.PI / 2.0, angle - Math.PI / 2.0, CW);
      add(offR[1][0], offR[1][1]);
    };
    const side = (simp) => {
      const n = simp.length - 1;
      let s1 = simp[0], s2 = simp[1];
      let off1 = offset(s1, s2, 1);
      add(off1[0][0], off1[0][1]);
      for (let i = 2; i <= n; i++) {
        const s0 = s1; s1 = s2; s2 = simp[i];
        const off0 = offset(s0, s1, 1); off1 = offset(s1, s2, 1);
        if (s1[0] === s2[0] && s1[1] === s2[1]) continue;
        add(off0[1][0], off0[1][1]); add(off1[0][0], off1[0][1]);
        const o = orient(s0[0], s0[1], s1[0], s1[1], s2[0], s2[1]);
        if (o === 0) {
          const back = (s0[0] - s1[0]) * (s2[0] - s1[0]) + (s0[1] - s1[1]) * (s2[1] - s1[1]) > 0;
          if (back) cornerFillet(s1, off0[1], off1[0], CW);
        } else if (o === CW) { // outside turn on the LEFT side
          const sep = Math.hypot(off0[1][0] - off1[0][0], off0[1][1] - off1[0][1]);
          if (sep >= d * 1.0e-3) cornerFillet(s1, off0[1], off1[0], o);
        }
      }
      add(off1[1][0], off1[1][1]);
      endCap(simp[n - 1], simp[n]);
    };
    const tol = d * 0.01;
    side(bufferInputSimplify(pts, tol));
    side(bufferInputSimplify(pts, -tol).slice().reverse());
    return [minx, miny, maxx, maxy];
  }

  // ------------------------------------------------------------ GEOS topology-preserving simplify
  function equals2(a, b) { return a[0] === b[0] && a[1] === b[1]; }
  function invalidIntersection(p1, p2, q1, q2) {
    if ((equals2(p1, q1) && equals2(p2, q2)) || (equals2(p1, q2) && equals2(p2, q1))) return true;
    if (Math.max(p1[0], p2[0]) < Math.min(q1[0], q2[0]) || Math.max(q1[0], q2[0]) < Math.min(p1[0], p2[0]) ||
        Math.max(p1[1], p2[1]) < Math.min(q1[1], q2[1]) || Math.max(q1[1], q2[1]) < Math.min(p1[1], p2[1])) return false;
    const Pq1 = orient(p1[0], p1[1], p2[0], p2[1], q1[0], q1[1]), Pq2 = orient(p1[0], p1[1], p2[0], p2[1], q2[0], q2[1]);
    if ((Pq1 > 0 && Pq2 > 0) || (Pq1 < 0 && Pq2 < 0)) return false;
    const Qp1 = orient(q1[0], q1[1], q2[0], q2[1], p1[0], p1[1]), Qp2 = orient(q1[0], q1[1], q2[0], q2[1], p2[0], p2[1]);
    if ((Qp1 > 0 && Qp2 > 0) || (Qp1 < 0 && Qp2 < 0)) return false;
    if (Pq1 === 0 && Pq2 === 0 && Qp1 === 0 && Qp2 === 0) {
      // collinear: interior intersection unless they only touch at a shared endpoint
      const ax = Math.abs(p2[0] - p1[0]) >= Math.abs(p2[1] - p1[1]) ? 0 : 1;
      const a0 = Math.min(p1[ax], p2[ax]), a1 = Math.max(p1[ax], p2[ax]), b0 = Math.min(q1[ax], q2[ax]), b1 = Math.max(q1[ax], q2[ax]);
      const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
      if (lo > hi) return false;
      if (lo < hi) return true;
      return !(equals2(p1, q1) || equals2(p1, q2) || equals2(p2, q1) || equals2(p2, q2));
    }
    if (Pq1 === 0 || Pq2 === 0 || Qp1 === 0 || Qp2 === 0) {
      if (equals2(p1, q1) || equals2(p1, q2) || equals2(p2, q1) || equals2(p2, q2)) return false;
      return true; // an endpoint lies in the interior of the other segment
    }
    return true; // proper crossing
  }
  /** shapely LineString.simplify(tol) (preserve_topology=True) for one open line.
   * canFlatten(i, j), if given, can veto replacing pts[i..j] by one segment (used only near existing tracks). */
  function tpSimplify(pts, tol, canFlatten) {
    const n = pts.length;
    if (n <= 2) return pts.slice();
    const alive = new Uint8Array(n - 1).fill(1); // input segments i: pts[i]-pts[i+1]
    const output = [];   // flattened segments (output index)
    const result = [];   // result segments in order
    const furthest = (i, j) => {
      let maxDist = -1.0, maxIndex = i;
      for (let k = i + 1; k < j; k++) {
        const dd = ptSeg(pts[k][0], pts[k][1], pts[i][0], pts[i][1], pts[j][0], pts[j][1]);
        if (dd > maxDist) { maxDist = dd; maxIndex = k; }
      }
      return [maxIndex, maxDist];
    };
    const topologyValid = (i, j) => {
      const a = pts[i], b = pts[j];
      for (const s of output) if (invalidIntersection(s[0], s[1], a, b)) return false;
      for (let k = 0; k < n - 1; k++) {
        if (!alive[k] || (k >= i && k < j)) continue;
        if (invalidIntersection(pts[k], pts[k + 1], a, b)) return false;
      }
      return true;
    };
    const section = (i, j) => {
      if (i + 1 === j) { result.push([pts[i], pts[j]]); return; }
      const [fi, dist] = furthest(i, j);
      if (!(dist > tol) && topologyValid(i, j) && (!canFlatten || canFlatten(i, j))) {
        for (let k = i; k < j; k++) alive[k] = 0;
        const seg = [pts[i], pts[j]];
        output.push(seg); result.push(seg);
        return;
      }
      section(i, fi); section(fi, j);
    };
    section(0, n - 1);
    const out = [result[0][0]];
    for (const s of result) out.push(s[1]);
    return out;
  }

  // ------------------------------------------------------------ A* (exact port)
  function makeHeap() {
    const f = [], id = [];
    const less = (i, j) => f[i] < f[j] || (f[i] === f[j] && id[i] < id[j]);
    const swap = (i, j) => { let t = f[i]; f[i] = f[j]; f[j] = t; t = id[i]; id[i] = id[j]; id[j] = t; };
    return {
      size: () => f.length,
      push(fv, iv) {
        f.push(fv); id.push(iv);
        let i = f.length - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (less(i, p)) { swap(i, p); i = p; } else break; }
      },
      pop() {
        const top = [f[0], id[0]];
        const lf = f.pop(), li = id.pop();
        if (f.length) {
          f[0] = lf; id[0] = li;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < f.length && less(l, m)) m = l;
            if (r < f.length && less(r, m)) m = r;
            if (m === i) break;
            swap(i, m); i = m;
          }
        }
        return top;
      },
    };
  }
  const STEPS = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [1, 1, Math.SQRT2]];
  /** A* on a cost grid (Float64Array, Infinity = blocked). goal may be a cell id, or a Uint8Array mask of goal
   * cells (multi-goal: heuristic 0, i.e. Dijkstra). Returns an array of cell ids, or null. */
  function astar(cost, rows, cols, start, goal, maxExpand) {
    const n = rows * cols;
    const best = new Float64Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const multi = typeof goal !== 'number';
    const gr = multi ? 0 : Math.floor(goal / cols), gc = multi ? 0 : goal % cols;
    best[start] = 0.0;
    const heap = makeHeap();
    heap.push(0.0, start);
    let expanded = 0;
    while (heap.size()) {
      const cur = heap.pop()[1];
      if (multi ? goal[cur] : cur === goal) {
        const path = [cur];
        let c = cur;
        while (came[c] !== -1) { c = came[c]; path.push(c); }
        return path.reverse();
      }
      if (maxExpand && ++expanded > maxExpand) return null;
      const r = Math.floor(cur / cols), c = cur - r * cols, bc = best[cur], cc = cost[cur];
      for (let s = 0; s < 8; s++) {
        const nr = r + STEPS[s][0], nc = c + STEPS[s][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc, cn = cost[ni];
        if (!(cn < Infinity)) continue;
        const g = bc + STEPS[s][2] * (cc + cn) / 2;
        if (g < best[ni]) {
          best[ni] = g; came[ni] = cur;
          const h = multi ? 0 : Math.sqrt((gr - nr) * (gr - nr) + (gc - nc) * (gc - nc));
          heap.push(g + h, ni);
        }
      }
    }
    return null;
  }

  // ------------------------------------------------------------ grids
  function pyFloorDiv(v, w) {
    let mod = v % w;
    let div = (v - mod) / w;
    if (mod && ((w < 0) !== (mod < 0))) { mod += w; div -= 1.0; }
    if (!div) return 0;
    let fl = Math.floor(div);
    if (div - fl > 0.5) fl += 1.0;
    return fl;
  }
  function aranges(x0, x1, cell) {
    // numpy: np.arange(x0, x1, cell) + cell / 2
    const n = Math.ceil((x1 - x0) / cell);
    const out = new Float64Array(Math.max(n, 0));
    if (n > 0) out[0] = x0;
    if (n > 1) out[1] = x0 + cell;
    const delta = (x0 + cell) - x0;
    for (let i = 2; i < n; i++) out[i] = x0 + i * delta;
    for (let i = 0; i < n; i++) out[i] += cell / 2;
    return out;
  }
  /** Mark cells whose centre is inside any polygon (even-odd per polygon, OR across polygons). */
  function rasterPolys(mask, xs, ys, polys) {
    const rows = ys.length, cols = xs.length;
    if (!rows || !cols) return;
    const y0 = ys[0], dy = rows > 1 ? ys[1] - ys[0] : 1, x0 = xs[0], dx = cols > 1 ? xs[1] - xs[0] : 1;
    for (const p of polys) {
      const cross = new Map();
      for (const r of p.rings) {
        for (let k = 0, j = r.length - 1; k < r.length; j = k++) {
          const ya = r[j][1], yb = r[k][1];
          if (ya === yb) continue;
          const ymin = Math.min(ya, yb), ymax = Math.max(ya, yb);
          let r0 = Math.max(0, Math.floor((ymin - y0) / dy) - 1), r1 = Math.min(rows - 1, Math.ceil((ymax - y0) / dy) + 1);
          for (let row = r0; row <= r1; row++) {
            const y = ys[row];
            if ((ya > y) !== (yb > y)) {
              const xc = (r[k][0] - r[j][0]) * (y - ya) / (yb - ya) + r[j][0];
              let list = cross.get(row);
              if (!list) { list = []; cross.set(row, list); }
              list.push(xc);
            }
          }
        }
      }
      cross.forEach((list, row) => {
        list.sort((a, b) => a - b);
        for (let q = 0; q + 1 < list.length; q += 2) {
          const xa = list[q], xb = list[q + 1];
          let c0 = Math.max(0, Math.floor((xa - x0) / dx) - 1);
          const c1 = Math.min(cols - 1, Math.ceil((xb - x0) / dx) + 1);
          for (let c = c0; c <= c1; c++) {
            const x = xs[c];
            // inside iff an odd number of crossings lie to the right of x (ray casting, as pointInPoly)
            if (x >= xa && x < xb) mask[row * cols + c] = 1;
          }
        }
      });
    }
  }
  /** Mark cells whose centre is within w of any segment. */
  function rasterNearSegments(mask, xs, ys, segs, w) {
    const rows = ys.length, cols = xs.length;
    if (!rows || !cols) return;
    const y0 = ys[0], dy = rows > 1 ? ys[1] - ys[0] : 1, x0 = xs[0], dx = cols > 1 ? xs[1] - xs[0] : 1;
    const w2 = w * w;
    for (const s of segs) {
      const c0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - w - x0) / dx)), c1 = Math.min(cols - 1, Math.ceil((Math.max(s[0], s[2]) + w - x0) / dx));
      const r0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - w - y0) / dy)), r1 = Math.min(rows - 1, Math.ceil((Math.max(s[1], s[3]) + w - y0) / dy));
      const ex = s[2] - s[0], ey = s[3] - s[1], L2 = ex * ex + ey * ey;
      for (let r = r0; r <= r1; r++) {
        const py = ys[r];
        for (let c = c0; c <= c1; c++) {
          const idx = r * cols + c;
          if (mask[idx]) continue;
          const px = xs[c];
          let t = L2 > 0 ? ((px - s[0]) * ex + (py - s[1]) * ey) / L2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = s[0] + t * ex - px, qy = s[1] + t * ey - py;
          if (qx * qx + qy * qy <= w2) mask[idx] = 1;
        }
      }
    }
  }

  /** Build the cost grid around a polyline (UTM). ctx: {settings, habitat, nogo, trackSegs}.
   * extraCorridorLines: more polylines whose corridor is allowed too (live mode). */
  function buildGrid(linePts, ctx, extraCorridorLines) {
    const S = ctx.settings, cell = S.cell;
    let [bx0, by0, bx1, by1] = geosBufferBounds(linePts, S.corridor);
    for (const l of extraCorridorLines || []) {
      const b = geosBufferBounds(l, S.corridor);
      bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]); bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]);
    }
    const xs = aranges(bx0, bx1, cell), ys = aranges(by0, by1, cell);
    const rows = ys.length, cols = xs.length, n = rows * cols;
    const cost = new Float64Array(n).fill(1);
    const g = G();
    const near = (set) => set ? g.polysNear(set, bx0, by0, bx1, by1) : [];
    // habitat cells cost habitatCost (cell centre inside habitat)
    const hab = new Uint8Array(n);
    rasterPolys(hab, xs, ys, near(ctx.habitat));
    // existing tracks: cells inside the track corridor cost 1 even inside habitat (section 5.3)
    const trk = new Uint8Array(n);
    if (ctx.trackSegs && ctx.trackSegs.length) rasterNearSegments(trk, xs, ys, ctx.trackSegs, S.trackHalfWidth);
    // corridor: cell centre within CORRIDOR of the line(s)
    const cor = new Uint8Array(n);
    rasterNearSegments(cor, xs, ys, g.segmentsOf([linePts].concat(extraCorridorLines || [])), S.corridor);
    // no-go areas: block every cell that touches one (centre inside, or within half a cell diagonal of an edge)
    const ng = new Uint8Array(n);
    const ngPolys = near(ctx.nogo);
    if (ngPolys.length) {
      rasterPolys(ng, xs, ys, ngPolys);
      rasterNearSegments(ng, xs, ys, g.polygonEdges(ngPolys), cell * Math.SQRT1_2);
    }
    // planning margin (Test area mode only, Update 4): open cells within planMargin of a habitat or no-go edge cost like
    // habitat, so detours keep clear of area edges by more than phone GPS error. Measurements still use the real areas.
    let mg = null;
    if (S.planMargin > 0) {
      mg = new Uint8Array(n);
      const hp = near(ctx.habitat);
      if (hp.length) rasterNearSegments(mg, xs, ys, g.polygonEdges(hp), S.planMargin);
      if (ngPolys.length) rasterNearSegments(mg, xs, ys, g.polygonEdges(ngPolys), S.planMargin);
    }
    for (let i = 0; i < n; i++) {
      if (hab[i] && !trk[i]) cost[i] = S.habitatCost;
      else if (mg && mg[i] && !trk[i]) cost[i] = (S.planCost || S.habitatCost);
      if (!cor[i] || ng[i]) cost[i] = Infinity;
    }
    return { x0: bx0, y0: by0, xs, ys, rows, cols, cost, hab, trk, ng, cor };
  }
  function cellOf(grid, p, cell) {
    return [pyFloorDiv(p[1] - grid.y0, cell), pyFloorDiv(p[0] - grid.x0, cell)];
  }

  // ------------------------------------------------------------ measurements
  /** Habitat intervals split into on-track and off-track (section 5.3, rule 4). */
  function habitatSplit(pts, ctx) {
    const g = G();
    const H = g.insideIntervals(pts, ctx.habitat);
    const C = ctx.trackSegs && ctx.trackSegs.length ? g.nearSegmentsIntervals(pts, ctx.trackSegs, ctx.settings.trackHalfWidth) : [];
    const on = g.intersectIntervals(H.intervals, C);
    const off = g.subtractIntervals(H.intervals, C);
    return { H: H.intervals, ids: H.ids, C, on, off, total: g.totalLength(H.intervals), onLen: g.totalLength(on), offLen: g.totalLength(off) };
  }

  // ------------------------------------------------------------ detour for one section
  function detourForSection(section, ctx) {
    const g = G(), S = ctx.settings, cell = S.cell;
    const grid = buildGrid(section, ctx);
    const [sr, sc] = cellOf(grid, section[0], cell), [gr, gc] = cellOf(grid, section[section.length - 1], cell);
    const inGrid = (r, c) => r >= 0 && r < grid.rows && c >= 0 && c < grid.cols;
    if (!inGrid(sr, sc) || !inGrid(gr, gc)) return { ok: false, reason: 'outside grid' };
    const path = astar(grid.cost, grid.rows, grid.cols, sr * grid.cols + sc, gr * grid.cols + gc);
    if (!path) return { ok: false, reason: grid.ng[sr * grid.cols + sc] || grid.ng[gr * grid.cols + gc] ? 'nogo-endpoint' : 'no path' };
    const raw = [section[0]];
    for (let k = 1; k < path.length - 1; k++) {
      const r = Math.floor(path[k] / grid.cols), c = path[k] % grid.cols;
      raw.push([grid.xs[c], grid.ys[r]]);
    }
    raw.push(section[section.length - 1]);
    // Near existing tracks (track corridor cells inside habitat in this grid), the reference simplification can
    // cut the corner off a track-following path and pull the line off the track into habitat (section 5.3).
    // There, a shortcut is only allowed if it adds no off-track habitat (section 5.1 step 6). Elsewhere, and
    // always when no tracks are loaded, the simplification is exactly the reference's.
    let trackHabitat = false;
    for (let i = 0; i < grid.trk.length && !trackHabitat; i++) if (grid.trk[i] && grid.hab[i]) trackHabitat = true;
    const offLen = (p) => habitatSplit(p, ctx).offLen;
    const canFlatten = trackHabitat ? (i, j) => offLen([raw[i], raw[j]]) <= offLen(raw.slice(i, j + 1)) + 0.01 : null;
    let line = tpSimplify(raw, cell, canFlatten);
    let usedRaw = false;
    if (ctx.nogo && ctx.nogo.polys.length && g.lineEntersPolys(line, ctx.nogo)) {
      // the simplified line cut a corner into a no-go area: fall back to the unsimplified grid path
      line = raw; usedRaw = true;
      if (g.lineEntersPolys(line, ctx.nogo)) return { ok: false, reason: 'nogo', path, grid };
    }
    return { ok: true, line, raw, usedRaw, path, grid: { x0: grid.x0, y0: grid.y0, rows: grid.rows, cols: grid.cols } };
  }

  // ------------------------------------------------------------ whole route
  /** Off-track stretches (section 5.1 step 1 with section 5.3 rules 5 and (b)). */
  function stretchesOf(off, on, mergeGap) {
    const merged = [];
    for (const [s, e] of off) {
      const last = merged[merged.length - 1];
      const onBetween = last && on.some((iv) => iv[0] >= last[1] - 1e-9 && iv[1] <= s + 1e-9);
      if (last && s - last[1] < mergeGap && !onBetween) last[1] = Math.max(last[1], e);
      else merged.push([s, e]);
    }
    return merged;
  }

  /**
   * Analyse a route. parts: array of UTM polylines (each part separate, no joining).
   * ctx: {settings, habitat (polySet), nogo (polySet|null), trackSegs ([[ax,ay,bx,by]]|null)}.
   */
  function analyse(parts, ctx) {
    const g = G(), S = ctx.settings;
    const out = { parts: [], stretches: [], totals: null };
    let sid = 0;
    // Planning zones (walking mode, Update 4): with planZone on, the detour engine treats every test area and no-go
    // area as grown by planMargin, so stretches, sections and the keep/reject test all use the grown areas and
    // detours keep that far away. Reported figures (insideBefore/After, totals) still use the real areas.
    const zoned = S.planMargin > 0 && !!S.planZone;
    const zoneOf = (p, set) => {
      if (!set || !set.polys.length) return [];
      const ins = g.insideIntervals(p, set).intervals;
      const edges = g.polygonEdges(g.polysNear(set, ...bboxOf(p, S.planMargin)));
      return g.unionIntervals(ins.concat(edges.length ? g.nearSegmentsIntervals(p, edges, S.planMargin) : []));
    };
    const trackIv = (p) => (ctx.trackSegs && ctx.trackSegs.length ? g.nearSegmentsIntervals(p, ctx.trackSegs, S.trackHalfWidth) : []);
    const planLen = (p) => g.totalLength(g.unionIntervals(g.subtractIntervals(zoneOf(p, ctx.habitat), trackIv(p)).concat(zoneOf(p, ctx.nogo))));
    const clearance = (p) => {
      // closest approach of a line to any test area or no-go area (sampled every cell), capped at 3 x planMargin
      const cum = g.cumulative(p), L = cum[cum.length - 1], cap = 3 * S.planMargin;
      let m = cap;
      for (let d = 0; d <= L + 1e-9; d += S.cell) {
        const q = g.pointAt(p, cum, Math.min(d, L));
        for (const set of [ctx.habitat, ctx.nogo]) {
          if (!set || !set.polys.length) continue;
          const r = g.distanceToPolys(q[0], q[1], set, cap);
          m = Math.min(m, r.inside !== null ? 0 : r.dist);
        }
      }
      return m;
    };
    parts.forEach((pts, pi) => {
      const cum = g.cumulative(pts), L = cum[cum.length - 1];
      const split = habitatSplit(pts, ctx);
      // "within X m": 200 m in Al Dhafra (as route_habitat_check.py); the planning margin in Test area mode (Update 5)
      const nearD = S.planMargin > 0 ? S.planMargin : 200;
      const habEdges = g.polygonEdges(g.polysNear(ctx.habitat, ...bboxOf(pts, nearD)));
      const withinNear = g.unionIntervals(split.H.concat(g.nearSegmentsIntervals(pts, habEdges, nearD)));
      const partRes = { index: pi, length: L, split, withinNear: g.totalLength(withinNear), nearDist: nearD, stretchIds: [] };
      // the route starts or ends inside habitat: no detour can avoid crossing it (check 5b)
      const near0 = g.polysNear(ctx.habitat, pts[0][0], pts[0][1], pts[0][0], pts[0][1]);
      const nearN = g.polysNear(ctx.habitat, pts[pts.length - 1][0], pts[pts.length - 1][1], pts[pts.length - 1][0], pts[pts.length - 1][1]);
      partRes.startsInside = !!g.insideWhich(pts[0][0], pts[0][1], near0);
      partRes.endsInside = !!g.insideWhich(pts[pts.length - 1][0], pts[pts.length - 1][1], nearN);
      // length outside the area the habitat data covers (habitat there is not checked)
      if (ctx.coverage) partRes.outsideCoverage = L - g.totalLength(g.insideIntervals(pts, ctx.coverage).intervals);
      // a route that enters a no-go area also gets a detour around it (stretches = off-track habitat + no-go)
      const NG = ctx.nogo && ctx.nogo.polys.length ? g.insideIntervals(pts, ctx.nogo).intervals : [];
      partRes.nogo = NG;
      const candidates = zoned
        ? g.unionIntervals(g.subtractIntervals(zoneOf(pts, ctx.habitat), split.C).concat(zoneOf(pts, ctx.nogo)))
        : NG.length ? g.unionIntervals(split.off.concat(NG)) : split.off;
      for (const [s, e] of stretchesOf(candidates, split.on, S.mergeGap)) {
        let a = Math.max(0.0, s - S.margin), b = Math.min(L, e + S.margin);
        // section 5.3 rule (c): never start or end a detour on an on-track stretch
        for (const [p, q] of split.on) {
          if (q <= s + 1e-9 && q > a) a = q;
          if (p >= e - 1e-9 && p < b) b = p;
        }
        const section = g.substring(pts, cum, a, b);
        const secSplit = habitatSplit(section, ctx);
        const before = secSplit.offLen;
        const nogoBefore = NG.length ? g.totalLength(g.intersectIntervals(NG, [[a, b]])) : 0;
        const st = {
          id: ++sid, part: pi, start: a, end: b, habitatStart: s, habitatEnd: e,
          section, sectionLength: g.lineLength(section), insideBefore: before, insideBeforeTotal: secSplit.total,
          nogoBefore, status: 'none', reason: null,
        };
        if (zoned) { st.planBefore = planLen(section); st.clearanceBefore = clearance(section); }
        const d = detourForSection(section, ctx);
        if (d.ok) {
          const ds = habitatSplit(d.line, ctx);
          const after = ds.offLen, extra = g.lineLength(d.line) - st.sectionLength;
          st.detour = d.line; st.detourLength = g.lineLength(d.line); st.insideAfter = after; st.insideAfterTotal = ds.total;
          st.extra = extra; st.usedRaw = d.usedRaw; st.grid = d.grid;
          // keep it if it reduces (off-track) habitat, or takes the route out of a no-go area; never over max extra.
          // With planning zones, "reduces" is measured on the grown areas (length within planMargin of an area).
          let reduces = after < before;
          if (zoned) { st.planAfter = planLen(d.line); st.clearanceAfter = clearance(d.line); reduces = st.planAfter < st.planBefore || after < before; }
          if ((reduces || nogoBefore > 0) && extra <= S.maxExtra) st.status = 'suggested';
          else st.reason = extra > S.maxExtra ? 'longer than the maximum extra distance' : 'does not reduce habitat';
        } else {
          st.reason = d.reason === 'nogo' || d.reason === 'nogo-endpoint' ? 'would enter a no-go area' : 'no path within the corridor';
        }
        if (st.status !== 'suggested') st.status = 'none';
        out.stretches.push(st);
        partRes.stretchIds.push(st.id);
      }
      out.parts.push(partRes);
    });
    out.parts.forEach((p, i) => { p.pts = parts[i]; });
    return out;
  }
  function bboxOf(pts, pad) {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const p of pts) { if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0]; if (p[1] < miny) miny = p[1]; if (p[1] > maxy) maxy = p[1]; }
    return [minx - pad, miny - pad, maxx + pad, maxy + pad];
  }

  /** Revised route parts using only the accepted detours (Set of stretch ids). */
  function revise(result, accepted) {
    const g = G();
    return result.parts.map((part) => {
      const pts = part.pts, cum = g.cumulative(pts), L = cum[cum.length - 1];
      const out = [];
      let cursor = 0.0;
      for (const id of part.stretchIds) {
        const st = result.stretches[id - 1];
        if (st.status !== 'suggested' || !accepted.has(id)) continue;
        out.push(...g.substring(pts, cum, cursor, st.start), ...st.detour);
        cursor = st.end;
      }
      out.push(...g.substring(pts, cum, cursor, L));
      return out;
    });
  }

  /** Totals for a set of parts (lengths, habitat total/on/off, within 200 m, patches). */
  function measure(parts, ctx) {
    const g = G();
    let length = 0, total = 0, on = 0, off = 0;
    const ids = new Set();
    for (const pts of parts) {
      length += g.lineLength(pts);
      const s = habitatSplit(pts, ctx);
      total += s.total; on += s.onLen; off += s.offLen;
      s.ids.forEach((x) => ids.add(x));
    }
    return { length, total, on, off, patches: ids.size };
  }

  Athar.engine = {
    SETTINGS, orient, geosBufferBounds, bufferInputSimplify, tpSimplify, astar, buildGrid, cellOf, pyFloorDiv, aranges,
    habitatSplit, detourForSection, stretchesOf, analyse, revise, measure, rasterPolys, rasterNearSegments,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Athar.engine;
})(typeof self !== 'undefined' ? self : globalThis);
