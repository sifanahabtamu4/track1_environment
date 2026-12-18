/* Athar live mode logic (BUILD_SPEC.md section 7). Pure logic: fed one GPS fix at a time (real or replayed),
 * returns events. Time comes from the fixes (simulated time in replay), never from the wall clock.
 * Depends on Athar.geo and Athar.engine. Works in UTM zone 40N metres.
 */
(function (root) {
  'use strict';
  const Athar = root.Athar = root.Athar || {};
  const G = () => Athar.geo, E = () => Athar.engine;

  class LiveSession {
    /**
     * opts: {ctx: {settings, habitat, nogo, trackSegs}, routeParts: [UTM polylines] | null (free roaming),
     *        warnRepeatS (default 30 Al Dhafra / 15 walking)}
     */
    constructor(opts) {
      this.ctx = opts.ctx;
      this.S = opts.ctx.settings;
      const g = G();
      this.route = opts.routeParts && opts.routeParts.length ? opts.routeParts.map((pts) => ({ pts, cum: g.cumulative(pts) })) : null;
      this.routeLength = this.route ? this.route.reduce((a, r) => a + r.cum[r.cum.length - 1], 0) : 0;
      this.warnRepeat = (opts.warnRepeatS || (this.S.cell >= 10 ? 30 : 15)) * 1000;
      this.fixes = [];
      this.good = [];
      this.warnings = 0;
      this.reroutes = 0;
      this.lastWarn = { habitat: -Infinity, nogo: -Infinity };
      this.warnState = { habitat: false, nogo: false };
      this.offSince = null;
      this.lastReroute = -Infinity;
      this.insideState = { habitat: false, nogo: false };
      this.insideRun = { habitat: 0, nogo: 0 };   // consecutive fixes inside (settings.insideConfirm, default 1)
      this.towardRun = { habitat: 0, nogo: 0 };   // consecutive fixes heading toward (settings.warnConfirm, default 1)
      this.lastInsideAlert = -Infinity;
      this.progress = { part: 0, along: 0 };
      this.arrived = false;
    }

    heading() {
      // direction from the last few good fixes: the most recent earlier fix at least minMove away
      const minMove = this.S.cell >= 10 ? 40 : 8, n = this.good.length;
      if (n < 2) return null;
      const cur = this.good[n - 1];
      for (let i = n - 2; i >= Math.max(0, n - 15); i--) {
        const p = this.good[i], d = Math.hypot(cur.x - p.x, cur.y - p.y);
        if (d >= minMove) return [(cur.x - p.x) / d, (cur.y - p.y) / d];
      }
      return null;
    }

    /** Within warning distance of a polygon set and heading toward it (rays at 0 and +-20 degrees). */
    headingToward(x, y, set, h) {
      if (!set || !set.polys.length || !h) return false;
      const W = this.S.warnDist, g = G();
      const near = g.distanceToPolys(x, y, set, W);
      if (!(near.dist <= W) || near.inside !== null) return false;
      for (const deg of [0, 20, -20]) {
        const a = deg * Math.PI / 180, dx = h[0] * Math.cos(a) - h[1] * Math.sin(a), dy = h[0] * Math.sin(a) + h[1] * Math.cos(a);
        if (g.lineEntersPolys([[x, y], [x + dx * W, y + dy * W]], set)) return true;
      }
      return false;
    }

    /** Distance-only warning (walking mode, Update 4): within the warning distance of the set, not inside it. */
    withinWarn(x, y, set) {
      if (!set || !set.polys.length) return false;
      const near = G().distanceToPolys(x, y, set, this.S.warnDist);
      return near.inside === null && near.dist <= this.S.warnDist;
    }

    nearestOnRoute(x, y) {
      let best = { dist: Infinity, part: 0, along: 0 };
      if (!this.route) return best;
      this.route.forEach((r, i) => {
        const n = G().nearestOnLine(x, y, r.pts, r.cum);
        if (n.dist < best.dist) best = { dist: n.dist, part: i, along: n.along };
      });
      return best;
    }

    /** Route ahead of the current progress: [part polyline from progress, window metres long]. */
    routeAhead(windowM) {
      const r = this.route[this.progress.part], g = G();
      const L = r.cum[r.cum.length - 1];
      return g.substring(r.pts, r.cum, this.progress.along, Math.min(L, this.progress.along + windowM));
    }

    /** A* from a point to a goal mask on a grid around line(s). */
    pathTo(x, y, corridorLine, extraLines, goalFn) {
      const E_ = E(), S = this.S;
      const grid = E_.buildGrid(corridorLine, this.ctx, extraLines);
      const [r, c] = E_.cellOf(grid, [x, y], S.cell);
      if (r < 0 || r >= grid.rows || c < 0 || c >= grid.cols) return null;
      const start = r * grid.cols + c;
      if (!(grid.cost[start] < Infinity)) grid.cost[start] = S.habitatCost; // allow leaving a blocked start cell
      // Starting inside a no-go area: its cells may be crossed, at a very high cost, so the path leaves by the
      // shortest way and then keeps out. Otherwise no-go cells stay blocked.
      if (grid.ng[start]) for (let i = 0; i < grid.cost.length; i++) if (grid.ng[i] && grid.cor[i]) grid.cost[i] = S.habitatCost * 100;
      const goal = new Uint8Array(grid.rows * grid.cols);
      goalFn(grid, goal);
      goal[start] = 0;
      let any = false;
      for (let i = 0; i < goal.length; i++) if (goal[i] && grid.cost[i] < Infinity) { any = true; break; }
      if (!any) return null;
      const path = E_.astar(grid.cost, grid.rows, grid.cols, start, goal, 400000);
      if (!path) return null;
      const pts = [[x, y]];
      for (let k = 1; k < path.length; k++) { const rr = Math.floor(path[k] / grid.cols), cc = path[k] % grid.cols; pts.push([grid.xs[cc], grid.ys[rr]]); }
      return E_.tpSimplify(pts, S.cell);
    }

    returnPath(x, y) {
      const S = this.S, g = G();
      const ahead = this.routeAhead(S.corridor * 3);
      const near = g.nearestOnLine(x, y, ahead, g.cumulative(ahead));
      const target = g.pointAt(ahead, g.cumulative(ahead), near.along);
      return this.pathTo(x, y, ahead, [[[x, y], target]], (grid, goal) => {
        E().rasterNearSegments(goal, grid.xs, grid.ys, g.segmentsOf([ahead]), S.cell * 0.75);
      });
    }

    wayOut(x, y) {
      const S = this.S;
      return this.pathTo(x, y, [[x, y], [x, y]], null, (grid, goal) => {
        for (let i = 0; i < goal.length; i++) if (!grid.hab[i] && !grid.ng[i]) goal[i] = 1;
      });
    }

    /** fix: {x, y, accuracy (m), t (ms), lon, lat}. Returns a list of events. */
    fix(f) {
      const S = this.S, g = G(), ev = [];
      this.fixes.push(f);
      const weak = !(f.accuracy <= S.accuracyLimit);
      if (weak) ev.push({ type: 'weak', accuracy: f.accuracy });
      else this.good.push(f);
      const h = weak ? null : this.heading();

      // inside habitat / no-go: urgent alert + shortest way out (then back to route)
      const inHab = g.distanceToPolys(f.x, f.y, this.ctx.habitat, 0).inside !== null;
      const inNogo = this.ctx.nogo ? g.distanceToPolys(f.x, f.y, this.ctx.nogo, 0).inside !== null : false;
      for (const [key, inside] of [['habitat', inHab], ['nogo', inNogo]]) {
        this.insideRun[key] = inside ? this.insideRun[key] + 1 : 0;
        const confirmed = this.insideRun[key] >= (S.insideConfirm || 1);
        if (confirmed && (!this.insideState[key] || f.t - this.lastInsideAlert >= this.warnRepeat)) {
          const onTrack = key === 'habitat' && this.ctx.trackSegs && this.ctx.trackSegs.length &&
            g.nearSegmentsIntervals([[f.x, f.y], [f.x + 0.01, f.y]], this.ctx.trackSegs, S.trackHalfWidth).length > 0;
          const e = { type: 'inside', target: key, onTrack };
          // On entering, the way out is always computed (urgent; it outranks the reroute cooldown).
          // Repeat alerts while still inside respect the cooldown.
          if (!this.insideState[key] || f.t - this.lastReroute >= S.cooldown * 1000) {
            e.wayOut = this.wayOut(f.x, f.y);
            if (e.wayOut && this.route) {
              const exit = e.wayOut[e.wayOut.length - 1];
              const saved = this.progress;
              e.backToRoute = this.returnPath(exit[0], exit[1]);
              this.progress = saved;
            }
            this.lastReroute = f.t; this.reroutes++;
          }
          this.lastInsideAlert = f.t;
          ev.push(e);
        }
        this.insideState[key] = confirmed;
      }

      // within warning distance and heading toward habitat or a no-go area.
      // Not while correctly following a route that itself stays clear: on the route, heading along it, and the
      // route ahead does not enter the area within the warning distance (detours hug area edges by design).
      const nearR = this.route && !weak ? this.nearestOnRoute(f.x, f.y) : null;
      const following = (set) => {
        if (!nearR || !h || nearR.dist > S.offRouteDist) return false;
        const r = this.route[nearR.part];
        const a = g.pointAt(r.pts, r.cum, Math.max(0, nearR.along - 1)), b = g.pointAt(r.pts, r.cum, nearR.along + 1);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!L || (h[0] * (b[0] - a[0]) + h[1] * (b[1] - a[1])) / L < Math.cos(30 * Math.PI / 180)) return false;
        const ahead = g.substring(r.pts, r.cum, nearR.along, nearR.along + S.warnDist);
        return !g.lineEntersPolys(ahead, set);
      };
      if (!inHab && !inNogo) {
        for (const key of ['habitat', 'nogo']) {
          const set = key === 'habitat' ? this.ctx.habitat : this.ctx.nogo;
          // Al Dhafra: within the warning distance AND heading toward it (unless correctly following a clear route).
          // Walking (warnByHeading false): distance only, because heading from 5-10 m GPS error is unreliable on foot.
          const towardNow = S.warnByHeading === false ? this.withinWarn(f.x, f.y, set) : this.headingToward(f.x, f.y, set, h) && !following(set);
          this.towardRun[key] = towardNow ? this.towardRun[key] + 1 : 0;
          const toward = this.towardRun[key] >= (S.warnConfirm || 1);
          if (toward && (!this.warnState[key] || f.t - this.lastWarn[key] >= this.warnRepeat)) {
            this.warnings++; this.lastWarn[key] = f.t;
            ev.push({ type: 'warn', target: key, dist: g.distanceToPolys(f.x, f.y, set, S.warnDist).dist });
          }
          this.warnState[key] = toward;
        }
      }

      if (this.route) {
        const near = this.nearestOnRoute(f.x, f.y);
        if (!weak) {
          if (near.dist <= S.offRouteDist * 2 && (near.part > this.progress.part || (near.part === this.progress.part && near.along > this.progress.along))) {
            this.progress = { part: near.part, along: near.along };
          }
          // off route for at least offRouteTime -> alert + return to route (respecting the cooldown)
          if (near.dist > S.offRouteDist) {
            if (this.offSince === null) this.offSince = f.t;
            if (f.t - this.offSince >= S.offRouteTime * 1000 && f.t - this.lastReroute >= S.cooldown * 1000) {
              this.lastReroute = f.t; this.reroutes++;
              ev.push({ type: 'offroute', dist: near.dist, returnPath: this.returnPath(f.x, f.y) });
            }
          } else {
            if (this.offSince !== null) ev.push({ type: 'backOnRoute' });
            this.offSince = null;
          }
        }
        // arrival
        const last = this.route[this.route.length - 1], end = last.pts[last.pts.length - 1];
        const along = this.route.slice(0, this.progress.part).reduce((a, r) => a + r.cum[r.cum.length - 1], 0) + this.progress.along;
        if (!this.arrived && Math.hypot(f.x - end[0], f.y - end[1]) <= S.arrivalDist && along >= 0.9 * this.routeLength) {
          this.arrived = true;
          ev.push({ type: 'arrived' });
        }
        ev.push({ type: 'status', distToRoute: near.dist, done: along, total: this.routeLength, weak });
      } else {
        ev.push({ type: 'status', weak });
      }
      return ev;
    }

    /** Trip summary (display only; the official figure comes from route_habitat_check.py on the exported GPX). */
    summary() {
      const g = G();
      const pts = this.fixes.map((f) => [f.x, f.y]);
      let dist = 0, inside = 0, nogo = 0;
      if (pts.length >= 2) {
        dist = g.lineLength(pts);
        inside = g.totalLength(g.insideIntervals(pts, this.ctx.habitat).intervals);
        if (this.ctx.nogo && this.ctx.nogo.polys.length) nogo = g.totalLength(g.insideIntervals(pts, this.ctx.nogo).intervals);
      }
      return { fixes: this.fixes.length, distance: dist, insideHabitat: inside, insideNogo: nogo, warnings: this.warnings,
        reroutes: this.reroutes, arrived: this.arrived, spacing: g.spacingStats([pts]) };
    }
  }

  Athar.live = { LiveSession };
  if (typeof module !== 'undefined' && module.exports) module.exports = Athar.live;
})(typeof self !== 'undefined' ? self : globalThis);
