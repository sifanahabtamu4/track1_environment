/* Athar 3D view: a small diorama of the area on the map (dune terrain, shrubs, ghaf trees, Arabian oryx, houbara,
 * fences, routes). Every model is built in code with generated textures (fur, feathers, bark, sand ripples), so the
 * app needs no model files. It is a sketch: animals and plants are drawn larger than life so they can be seen. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const A = (window.Athar = window.Athar || {});
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------ seeded random
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------ generated textures
function canvasTex(w, h, draw, repeat, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  t.anisotropy = 4;
  return t;
}
function noiseFill(g, w, h, base, amp, seed, size = 1) {
  const r = rng(seed), img = g.createImageData(w, h);
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    const n = (r() - 0.5) * amp;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      const i = ((y + dy) * w + x + dx) * 4;
      img.data[i] = base[0] + n; img.data[i + 1] = base[1] + n * 0.92; img.data[i + 2] = base[2] + n * 0.8; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}
const TEX = {};
function textures() {
  if (TEX.ready) return TEX;
  // sand: fine grains + soft wind ripples
  TEX.sand = canvasTex(512, 512, (g, w, h) => {
    noiseFill(g, w, h, [226, 196, 150], 26, 7);
    g.globalAlpha = 0.18;
    for (let y = 0; y < h; y += 7) { g.strokeStyle = y % 14 ? '#b88d57' : '#f2dcb4'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 37 + y / 23) * 3 + Math.sin(x / 11) * 0.8); g.stroke(); }
    g.globalAlpha = 1;
  }, 1);
  TEX.ripN = canvasTex(256, 256, (g, w, h) => { // normal map of ripples (x slope encoded in red)
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ph = (y + Math.sin(x / 19) * 5 + Math.sin(x / 7) * 1.2) / 8 * Math.PI * 2, d = Math.cos(ph) * 0.55;
      const i = (y * w + x) * 4; img.data[i] = 128; img.data[i + 1] = 128 + d * 110; img.data[i + 2] = 230; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, 1, false);
  TEX.fur = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, [238, 234, 224], 18, 3);
    const r = rng(11); g.lineWidth = 1;
    for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, l = 3 + r() * 5; g.strokeStyle = r() < 0.5 ? 'rgba(160,150,135,.35)' : 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.3, y + l); g.stroke(); }
  }, 3);
  TEX.feather = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, [236, 228, 214], 22, 5);
    const r = rng(17);
    for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h; g.fillStyle = r() < 0.7 ? 'rgba(90,70,50,.42)' : 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(x, y, 1 + r() * 2.2, 0.6 + r() * 1.2, r() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(80,55,30,.35)'; for (let y = 0; y < h; y += 9) { g.beginPath(); for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / 5 + y) * 1.5); g.stroke(); }
  }, 2);
  TEX.bark = canvasTex(128, 256, (g, w, h) => {
    noiseFill(g, w, h, [150, 136, 118], 34, 9);
    const r = rng(23); g.strokeStyle = 'rgba(40,30,22,.6)';
    for (let i = 0; i < 60; i++) { g.lineWidth = 1 + r() * 2; const x = r() * w; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < h; y += 12) g.lineTo(x + (r() - 0.5) * 6, y); g.stroke(); }
  }, 1);
  TEX.leaf = canvasTex(128, 128, (g, w, h) => { // a sprig of small leaflets with alpha
    g.clearRect(0, 0, w, h); g.strokeStyle = '#5f6b3c'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke();
    for (let i = 0; i < 9; i++) { const y = 14 + i * 12; for (const s of [-1, 1]) { g.fillStyle = i % 2 ? '#7d8a52' : '#93a064'; g.beginPath(); g.ellipse(w / 2 + s * 15, y, 13, 5, s * 0.5, 0, 7); g.fill(); } }
  }, 0);
  TEX.sign = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8323a'; g.lineWidth = 16; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.stroke(); g.beginPath(); g.moveTo(32, 32); g.lineTo(96, 96); g.stroke(); });
  TEX.ready = true;
  return TEX;
}

// ------------------------------------------------------------ geometry helpers
function colorize(geo, fn) { // per-vertex colour from world-space position (after the geometry is placed)
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
function prep(geo) { // keep only attributes every part has, so parts merge
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
function tubeAlong(points, r0, r1, seg = 12, rad = 8, ridge = 0) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  // taper: scale each ring around its centre
  const p = g.attributes.position, per = rad + 1;
  for (let s = 0; s <= seg; s++) {
    const t = s / seg, c = curve.getPointAt(t);
    let r = r0 + (r1 - r0) * t;
    if (ridge) r *= 1 + ridge * Math.max(0, Math.sin(t * 70)) * Math.max(0, 1 - t * 1.7);
    for (let k = 0; k < per; k++) { const i = s * per + k; p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r); }
  }
  g.computeVertexNormals();
  return g;
}
function blob(sx, sy, sz, x, y, z, ws = 32, hs = 20) { const g = new THREE.SphereGeometry(1, ws, hs); g.scale(sx, sy, sz); g.translate(x, y, z); return g; }
function limb(a, b, r0, r1, rad = 12) { // cylinder from point a to point b
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), rad, 3);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(va.x, va.y, va.z);
  return g;
}

// ------------------------------------------------------------ models (metres, real proportions; +x is forward)
const MODELS = {};
// a smooth body swept along a spine: elliptical sections with height ry and half-width rz; colour by (t, angle)
function loft(spine, radii, seg, rad, colorFn) {
  const curve = new THREE.CatmullRomCurve3(spine.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  const n = spine.length - 1, pos = [], col = [], uv = [], idx = [], Z = new THREE.Vector3(0, 0, 1), c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, C = curve.getPoint(t), T = curve.getTangent(t), N = new THREE.Vector3().crossVectors(Z, T).normalize();
    const k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k, e = f * f * (3 - 2 * f);
    const ry = radii[k][0] + (radii[k + 1][0] - radii[k][0]) * e, rz = radii[k][1] + (radii[k + 1][1] - radii[k][1]) * e;
    const dy = (radii[k][2] || 0) + (((radii[k + 1][2]) || 0) - (radii[k][2] || 0)) * e;
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(C.x + N.x * (ry * ca + dy), C.y + N.y * (ry * ca + dy), C.z + rz * sa);
      colorFn(c, t, a, C.x + N.x * ry * ca, C.y + N.y * ry * ca, rz * sa); col.push(c.r, c.g, c.b);
      uv.push(j / rad * 2, t * 6);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g.toNonIndexed();
}
function withColor(geo, rgb) { const g = prep(geo); return colorize(g, (c) => c.setRGB(...rgb)); }
function oryx() { // Arabian oryx: white coat, dark brown legs, black face markings, long straight ringed horns
  if (MODELS.oryx) return MODELS.oryx;
  const T = textures();
  const W = [0.95, 0.93, 0.88], D = [0.12, 0.1, 0.09], BR = [0.3, 0.23, 0.17];
  const body = loft(
    [[-0.86, 1.0, 0], [-0.62, 1.0, 0], [-0.25, 0.97, 0], [0.18, 0.99, 0], [0.48, 1.05, 0], [0.66, 1.2, 0], [0.8, 1.4, 0], [0.94, 1.5, 0], [1.08, 1.44, 0], [1.2, 1.34, 0], [1.27, 1.29, 0]],
    [[0.02, 0.02], [0.27, 0.22, -0.04], [0.31, 0.26, -0.07], [0.33, 0.26, -0.06], [0.3, 0.21, -0.04], [0.17, 0.13], [0.13, 0.1], [0.115, 0.1], [0.095, 0.08], [0.07, 0.058], [0.03, 0.03]],
    120, 40, (c, t, a) => {
      c.setRGB(...W);
      const up = Math.cos(a), side = Math.abs(Math.sin(a));
      if (t > 0.6 && t < 0.66 && side > 0.5) c.setRGB(0.55, 0.47, 0.4); // a fawn shading where the neck meets the head
      if (t > 0.68) { // face: black forehead blaze down the nose, black band from the eye to the jaw, dark muzzle
        if (up > 0.8 && t > 0.74 && t < 0.93) c.setRGB(...D);
        if (side > 0.7 && t > 0.76 && t < 0.86 && up > -0.35 && up < 0.5) c.setRGB(...D);
        if (t > 0.94) c.setRGB(...D);
      }
      if (t > 0.18 && t < 0.5 && up < -0.7) c.setRGB(0.88, 0.85, 0.8); // belly
    });
  const parts = [body];
  // legs: thick upper, slim cannon bone, joints; dark brown with white socks above the hooves
  const leg = (hip, knee, foot, r0, r1, r2) => [limb(hip, knee, r0, r1, 16), blob(r1 * 1.05, r1 * 1.1, r1 * 1.05, ...knee, 12, 8), limb(knee, foot, r1 * 0.78, r2, 12)];
  const legsG = [];
  for (const s of [1, -1]) {
    legsG.push(...leg([0.38, 1.0, s * 0.09], [0.43, 0.47, s * 0.11], [0.43, 0.06, s * 0.12], 0.085, 0.05, 0.032));
    legsG.push(...leg([-0.56, 1.0, s * 0.1], [-0.7, 0.46, s * 0.12], [-0.62, 0.06, s * 0.13], 0.12, 0.052, 0.032));
  }
  parts.push(colorize(mergeGeometries(legsG.map(prep)), (c, x, y) => (y < 0.16 ? c.setRGB(0.92, 0.9, 0.86) : y < 0.72 ? c.setRGB(...BR) : c.setRGB(0.8, 0.76, 0.7))));
  const hoof = []; for (const [x, z] of [[0.44, 0.12], [0.44, -0.12], [-0.61, 0.13], [-0.61, -0.13]]) { const h = new THREE.CylinderGeometry(0.03, 0.042, 0.07, 10); h.translate(x, 0.035, z); hoof.push(h); }
  parts.push(withColor(mergeGeometries(hoof.map(prep)), D));
  // ears: long lance shapes, white inside rim
  for (const s of [1, -1]) { const e = new THREE.SphereGeometry(1, 14, 10); e.scale(0.035, 0.09, 0.016); e.rotateX(s * 1.05); e.rotateZ(0.35); e.translate(0.92, 1.58, s * 0.1); parts.push(withColor(e, [0.9, 0.87, 0.82])); }
  // eyes
  for (const s of [1, -1]) { const e = new THREE.SphereGeometry(0.018, 10, 8); e.translate(1.03, 1.49, s * 0.082); parts.push(withColor(e, [0.04, 0.03, 0.03])); }
  // tail: thin, ending in a black tuft
  parts.push(withColor(tubeAlong([new THREE.Vector3(-0.84, 1.02, 0), new THREE.Vector3(-0.92, 0.86, 0), new THREE.Vector3(-0.93, 0.62, 0)], 0.03, 0.016, 10, 8), W));
  const tuft = new THREE.ConeGeometry(0.045, 0.24, 12); tuft.rotateZ(Math.PI); tuft.translate(-0.935, 0.5, 0); parts.push(withColor(tuft, D));
  // horns: nearly straight, swept back, ringed at the base
  for (const s of [1, -1]) parts.push(withColor(tubeAlong([new THREE.Vector3(0.93, 1.6, s * 0.04), new THREE.Vector3(0.78, 1.98, s * 0.065), new THREE.Vector3(0.6, 2.32, s * 0.08)], 0.026, 0.004, 48, 10, 0.22), [0.1, 0.09, 0.085]));
  const g = mergeGeometries(parts.map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k); return q; }));
  MODELS.oryx = { geo: g, mat: new THREE.MeshStandardMaterial({ map: T.fur, vertexColors: true, roughness: 0.9 }), height: 2.3 };
  return MODELS.oryx;
}
function houbara() { // houbara bustard: sandy vermiculated back, white belly, black-and-white neck plumes, white crest
  if (MODELS.houbara) return MODELS.houbara;
  const T = textures();
  const body = loft(
    [[-0.5, 0.64, 0], [-0.32, 0.6, 0], [-0.06, 0.52, 0], [0.16, 0.55, 0], [0.26, 0.7, 0], [0.29, 0.84, 0], [0.33, 0.91, 0], [0.4, 0.9, 0], [0.45, 0.885, 0]],
    [[0.01, 0.01], [0.1, 0.12], [0.19, 0.17, -0.02], [0.16, 0.14], [0.075, 0.07], [0.05, 0.05], [0.05, 0.045], [0.022, 0.02], [0.006, 0.006]],
    90, 32, (c, t, a) => {
      const up = Math.cos(a), side = Math.abs(Math.sin(a));
      c.setRGB(0.84, 0.7, 0.48);
      if (up < -0.25 && t > 0.15 && t < 0.62) c.setRGB(0.96, 0.95, 0.91); // white belly and breast
      if (t > 0.5 && t < 0.72 && side > 0.55) c.setRGB(...(Math.floor((t - 0.5) * 70) % 2 ? [0.06, 0.06, 0.06] : [0.97, 0.97, 0.95])); // neck plumes
      if (t > 0.5 && t < 0.72 && up < -0.6) c.setRGB(0.93, 0.92, 0.88);
      if (t > 0.72 && t < 0.86) c.setRGB(...(up > 0.3 ? [0.62, 0.55, 0.45] : [0.88, 0.84, 0.76])); // grey-buff head
      if (t > 0.86) c.setRGB(0.42, 0.4, 0.38); // beak
      if (t < 0.12) c.setRGB(0.55, 0.45, 0.32); // tail tip
    });
  const parts = [body];
  for (const s of [1, -1]) { const e = new THREE.SphereGeometry(0.011, 8, 6); e.translate(0.355, 0.915, s * 0.04); parts.push(withColor(e, [0.95, 0.8, 0.2])); }
  for (let i = 0; i < 6; i++) { const p = new THREE.CylinderGeometry(0.004, 0.007, 0.08, 5); p.rotateZ(1.2 - i * 0.12); p.translate(0.3 - i * 0.015, 0.96, (i - 2.5) * 0.007); parts.push(withColor(p, i % 2 ? [0.1, 0.1, 0.1] : [0.97, 0.97, 0.97])); }
  const fan = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); fan.scale(0.2, 0.04, 0.13); fan.rotateZ(0.35); fan.translate(-0.42, 0.62, 0);
  parts.push(colorize(prep(fan), (c, x) => (x < -0.55 ? c.setRGB(0.25, 0.2, 0.15) : c.setRGB(0.78, 0.64, 0.44))));
  const legs = [];
  for (const s of [1, -1]) { legs.push(limb([0.0, 0.42, s * 0.06], [0.03, 0.22, s * 0.065], 0.02, 0.013, 8), limb([0.03, 0.22, s * 0.065], [0.02, 0.02, s * 0.07], 0.013, 0.011, 8)); for (const d of [-0.5, 0, 0.5]) { const f = limb([0.02, 0.012, s * 0.07], [0.02 + 0.06 * Math.cos(d), 0.008, s * 0.07 + 0.06 * Math.sin(d)], 0.008, 0.005, 5); legs.push(f); } }
  parts.push(withColor(mergeGeometries(legs.map(prep)), [0.74, 0.7, 0.5]));
  const g = mergeGeometries(parts);
  MODELS.houbara = { geo: g, mat: new THREE.MeshStandardMaterial({ map: T.feather, vertexColors: true, roughness: 0.95 }), height: 1.0 };
  return MODELS.houbara;
}
function shrub(detail, seed) { // rimth (Haloxylon salicornicum): a dome of jointed grey-green stems on a woody base
  const key = 'shrub' + detail + '_' + seed;
  if (MODELS[key]) return MODELS[key];
  const r = rng(seed), parts = [];
  const n = detail === 2 ? 70 : detail === 1 ? 26 : 9;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, out = 0.25 + r() * 0.6, up = 0.4 + r() * 0.55;
    const p0 = new THREE.Vector3(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05);
    const p1 = new THREE.Vector3(Math.cos(a) * out * 0.45, up * 0.55, Math.sin(a) * out * 0.45);
    const p2 = new THREE.Vector3(Math.cos(a + (r() - 0.5) * 0.5) * out, up, Math.sin(a + (r() - 0.5) * 0.5) * out);
    parts.push(tubeAlong([p0, p1, p2], detail === 2 ? 0.022 : 0.03, 0.008, detail === 2 ? 10 : 5, detail === 2 ? 6 : 4));
    if (detail >= 1) { // jointed succulent tips
      const tips = detail === 2 ? 11 : 4;
      for (let k = 0; k < tips; k++) {
        const t = 0.55 + k * (0.45 / tips), q = new THREE.Vector3().lerpVectors(p1, p2, (t - 0.55) / 0.45);
        const b = new THREE.CylinderGeometry(0.009, 0.012, 0.075, 5); b.rotateZ((r() - 0.5) * 1.4); b.rotateX((r() - 0.5) * 1.4); b.translate(q.x, q.y + 0.03, q.z); parts.push(b);
      }
    }
  }
  if (detail === 0) { for (let i = 0; i < 5; i++) { const b = new THREE.IcosahedronGeometry(0.28 + r() * 0.16, 1); const a = r() * 7; b.translate(Math.cos(a) * 0.22, 0.42 + r() * 0.2, Math.sin(a) * 0.22); parts.push(b); } }
  const g = mergeGeometries(parts.map(prep));
  colorize(g, (c, x, y) => { const t = Math.min(1, y / 0.8); c.setRGB(0.4 + 0.1 * (1 - t), 0.44 + 0.16 * t, 0.33 + 0.04 * t); if (y < 0.12) c.setRGB(0.4, 0.32, 0.24); });
  MODELS[key] = { geo: g, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: detail === 0 }), height: 1 };
  return MODELS[key];
}
function ghaf() { // ghaf (Prosopis cineraria): grey fissured trunk, wide crown of drooping fine-leaved branches
  if (MODELS.ghaf) return MODELS.ghaf;
  const T = textures(), r = rng(41), wood = [], leaves = [];
  const branch = (p, dir, len, rad, depth) => {
    const end = p.clone().add(dir.clone().multiplyScalar(len));
    const mid = p.clone().lerp(end, 0.5).add(new THREE.Vector3((r() - 0.5) * len * 0.25, 0, (r() - 0.5) * len * 0.25));
    wood.push(tubeAlong([p, mid, end], rad, rad * 0.62, 6, 7));
    if (depth === 0 || rad < 0.03) {
      for (let i = 0; i < 7; i++) { // drooping leaf sprigs
        const q = new THREE.PlaneGeometry(0.9, 1.1); q.translate(0, -0.45, 0);
        q.rotateX(0.35 + r() * 0.5); q.rotateY(r() * Math.PI * 2);
        q.translate(end.x + (r() - 0.5) * 0.9, end.y + (r() - 0.3) * 0.5, end.z + (r() - 0.5) * 0.9); leaves.push(q);
      }
      return;
    }
    const kids = depth > 2 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const a = r() * Math.PI * 2, d = dir.clone().add(new THREE.Vector3(Math.cos(a) * 0.8, 0.1 - depth * 0.05, Math.sin(a) * 0.8)).normalize();
      branch(end, d, len * (0.62 + r() * 0.15), rad * 0.62, depth - 1);
    }
  };
  wood.push(tubeAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.1, 1.2, 0.05), new THREE.Vector3(0.05, 2.3, 0)], 0.26, 0.17, 8, 10));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + r(); branch(new THREE.Vector3(0.05, 2.2, 0), new THREE.Vector3(Math.cos(a), 0.75, Math.sin(a)).normalize(), 1.6, 0.13, 3); }
  const w = mergeGeometries(wood.map(prep)), l = mergeGeometries(leaves.map(prep));
  MODELS.ghaf = { geo: w, mat: new THREE.MeshStandardMaterial({ map: T.bark, color: 0xffffff, roughness: 1 }), geo2: l,
    mat2: new THREE.MeshStandardMaterial({ map: T.leaf, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, color: 0xe6edd2 }), height: 6 };
  return MODELS.ghaf;
}
function vehicle() { // a 4x4 in the app's route blue
  if (MODELS.car) return MODELS.car;
  const body = new THREE.BoxGeometry(4.6, 1.0, 1.9); body.translate(0, 0.95, 0);
  const cab = new THREE.BoxGeometry(2.7, 0.8, 1.75); cab.translate(-0.35, 1.85, 0);
  const g1 = mergeGeometries([prep(body), prep(cab)]);
  colorize(g1, (c, x, y) => (y > 1.5 && y < 2.15 && x > -1.6 ? c.setRGB(0.15, 0.2, 0.28) : c.setRGB(0.1, 0.45, 0.91)));
  const wheels = [];
  for (const [x, z] of [[1.5, 0.95], [1.5, -0.95], [-1.5, 0.95], [-1.5, -0.95]]) { const w = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 16); w.rotateX(Math.PI / 2); w.translate(x, 0.45, z); wheels.push(w); }
  const g2 = mergeGeometries(wheels.map(prep)); colorize(g2, (c) => c.setRGB(0.08, 0.08, 0.08));
  MODELS.car = { geo: mergeGeometries([g1, g2]), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 }) };
  return MODELS.car;
}
function fencePost() {
  if (MODELS.post) return MODELS.post;
  const p = new THREE.CylinderGeometry(0.05, 0.06, 1.3, 8); p.translate(0, 0.65, 0);
  MODELS.post = { geo: p, mat: new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 1 }) };
  return MODELS.post;
}

// ------------------------------------------------------------ terrain
function duneHeight(wx, wz, amp) { // crescent-ish ridges from a few rotated waves, sharpened at the crest
  let h = 0;
  const w = [[0.011, 0.6, 1], [0.017, 1.9, 0.55], [0.006, -0.4, 0.8], [0.031, 1.1, 0.18]];
  for (const [k, a, s] of w) { const v = Math.sin((wx * Math.cos(a) + wz * Math.sin(a)) * k + Math.sin(wz * k * 0.7) * 1.3); h += s * Math.pow(1 - Math.abs(v), 2.2); }
  return h * amp;
}
function inRing(x, z, ring) { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }
function edgeDist(x, z, ring) { let d = Infinity; for (let i = 0; i < ring.length - 1; i++) { const [ax, az] = ring[i], [bx, bz] = ring[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return d; }
function ringArea(ring) { let a = 0; for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]; return Math.abs(a) / 2; }

// ------------------------------------------------------------ the view
const V = { renderer: null, scene: null, camera: null, controls: null, el: null, root: null, running: false, spec: null, project: null, height: null, car: null, raf: 0, sig: '' };

function build(spec) {
  const T = textures();
  const lat0 = spec.center[1], lon0 = spec.center[0], kx = Math.cos(lat0 * Math.PI / 180) * 111320, kz = 110540;
  const P = (ll) => [(ll[0] - lon0) * kx, -(ll[1] - lat0) * kz];
  V.project = P;
  const H = spec.half, S = Math.max(1, spec.mode === 'walking' ? H / 42 : H / 80); // object scale: larger than life so they read at this distance
  const amp = spec.mode === 'walking' ? H * 0.012 : H * 0.03;
  const ox = lon0 * kx, oz = -lat0 * kz; // world offset so the dune pattern stays put when the view moves
  const dunes = spec.dunes.map((r) => r.map(P)), habitat = spec.habitat.map((h) => ({ kind: h.kind, ring: h.ring.map(P) }));
  const duneInfo = dunes.map((r) => ({ r, peak: Math.min(H * 0.18, Math.sqrt(ringArea(r)) * 0.5) }));
  const height = (x, z) => {
    let h = duneHeight(x + ox, z + oz, amp);
    for (const d of duneInfo) if (inRing(x, z, d.r)) { const e = edgeDist(x, z, d.r); h += d.peak * smooth(0, d.peak * 1.6, e); }
    return h;
  };
  V.height = height;
  const root = new THREE.Group();
  // ground: painted overlay (habitat, no-go, dunes, routes) on sand, with a ripple normal map
  const N = 150, geo = new THREE.PlaneGeometry(H * 2, H * 2, N, N); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048;
  const g = cv.getContext('2d'), px = (p) => [(p[0] + H) / (2 * H) * 2048, (p[1] + H) / (2 * H) * 2048];
  const pat = g.createPattern(T.sand.image, 'repeat'); g.fillStyle = pat; g.save(); g.scale(0.5, 0.5); g.fillRect(0, 0, 4096, 4096); g.restore();
  const shade = g.createRadialGradient(1024, 1024, 200, 1024, 1024, 1500); shade.addColorStop(0, 'rgba(255,240,210,0)'); shade.addColorStop(1, 'rgba(150,110,60,.25)'); g.fillStyle = shade; g.fillRect(0, 0, 2048, 2048);
  const poly = (ring, fill, stroke, lw, dash) => { g.beginPath(); ring.forEach((p, i) => { const q = px(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = lw || 3; g.stroke(); g.setLineDash([]); } };
  const path = (pts, stroke, lw, dash) => { g.beginPath(); pts.forEach((p, i) => { const q = px(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
  habitat.forEach((h) => poly(h.ring, 'rgba(226,140,20,.5)', spec.mode === 'walking' ? 'rgba(160,80,10,.9)' : 'rgba(160,80,10,.5)', 4, spec.mode === 'walking' ? [18, 12] : null));
  const hatch = document.createElement('canvas'); hatch.width = hatch.height = 24; const hg = hatch.getContext('2d'); hg.fillStyle = 'rgba(124,58,237,.18)'; hg.fillRect(0, 0, 24, 24); hg.strokeStyle = 'rgba(124,58,237,.8)'; hg.lineWidth = 5; hg.beginPath(); hg.moveTo(-6, 30); hg.lineTo(30, -6); hg.stroke();
  spec.nogo.forEach((r) => poly(r.map(P), g.createPattern(hatch, 'repeat'), '#7c3aed', 5));
  dunes.forEach((r) => poly(r, 'rgba(165,100,42,.18)', 'rgba(122,69,19,.8)', 4));
  spec.tracks.forEach((t) => path(t.map(P), 'rgba(110,90,70,.55)', 10, [26, 18]));
  if (spec.field) poly(spec.field.map(P), null, 'rgba(255,255,255,.95)', 7, [36, 26]);
  const athSel = spec.athar.length && spec.option === 'athar';
  spec.orig.forEach((l) => { path(l.map(P), 'rgba(40,40,45,.55)', athSel ? 10 : 16); path(l.map(P), athSel ? '#d1d1d6' : '#ffffff', athSel ? 5 : 8); });
  spec.red.forEach((l) => path(l.map(P), '#e5484d', athSel ? 8 : 12));
  spec.athar.forEach((l) => { path(l.map(P), 'rgba(11,87,208,.9)', athSel ? 18 : 10); path(l.map(P), '#1a73e8', athSel ? 11 : 6); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const rip = T.ripN.clone(); rip.needsUpdate = true; rip.wrapS = rip.wrapT = THREE.RepeatWrapping; rip.repeat.set(H / 6, H / 6);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, normalMap: rip, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.97 }));
  ground.receiveShadow = true; root.add(ground);
  // a skirt so the block reads as a diorama
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(H * 2, H * 0.12, H * 2), new THREE.MeshStandardMaterial({ color: 0xc49a62, roughness: 1 }));
  skirt.position.y = -H * 0.06 - 0.5; root.add(skirt);

  // plants and animals
  const r = rng(Math.round(Math.abs(spec.center[0] * 1e4 + spec.center[1] * 1e3)));
  const inst = (model, items, matOverride, geoKey) => {
    if (!items.length) return;
    const m = new THREE.InstancedMesh(geoKey ? model[geoKey] : model.geo, matOverride || model.mat, items.length);
    const o = new THREE.Object3D();
    items.forEach((it, i) => { o.position.set(it.x, height(it.x, it.z) - 0.05 * S, it.z); o.rotation.set(0, it.rot, 0); o.scale.setScalar(it.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  };
  const scatter = (ring, n) => { const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]); const b = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; const out = []; let tries = 0; while (out.length < n && tries++ < n * 30) { const x = b[0] + r() * (b[2] - b[0]), z = b[1] + r() * (b[3] - b[1]); if (Math.abs(x) < H && Math.abs(z) < H && inRing(x, z, ring)) out.push({ x, z, rot: r() * 7 }); } return out; };
  const shrubsHi = [], shrubsMid = [], shrubsLo = [], trees = [], oryxes = [], birds = [];
  const totalArea = habitat.reduce((a, h) => a + ringArea(h.ring), 0) || 1;
  const budget = spec.mode === 'walking' ? 260 : 900;
  for (const h of habitat) {
    const area = ringArea(h.ring), n = Math.max(spec.mode === 'walking' ? 6 : 1, Math.round(budget * area / totalArea));
    scatter(h.ring, n).forEach((p, i) => {
      p.s = S * (0.8 + r() * 0.7);
      if ((h.kind === 'habitat' && r() < 0.06) || (h.kind === 'shrub' && i === 0)) { p.s = S * (0.7 + r() * 0.3); trees.push(p); }
      else (spec.mode === 'walking' ? (i % 3 ? shrubsMid : shrubsHi) : (i % 4 ? shrubsLo : shrubsMid)).push(p);
    });
  }
  // a few lone shrubs outside habitat, so the desert is not empty
  for (let i = 0; i < (spec.mode === 'walking' ? 30 : 60); i++) { const x = (r() * 2 - 1) * H * 0.95, z = (r() * 2 - 1) * H * 0.95; if (!habitat.some((h) => inRing(x, z, h.ring))) shrubsLo.push({ x, z, rot: r() * 7, s: S * (0.5 + r() * 0.4) }); }
  inst(shrub(2, 3), shrubsHi); inst(shrub(1, 5), shrubsMid); inst(shrub(0, 9), shrubsLo);
  const gh = ghaf(); inst(gh, trees); inst(gh, trees, gh.mat2, 'geo2');
  inst(oryx(), oryxes); inst(houbara(), birds);
  // fences around no-go areas, with a sign
  const post = fencePost(), posts = [], wires = [];
  for (const ring of spec.nogo.map((rr) => rr.map(P))) {
    const step = Math.max(2.5, S * 2.4);
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[i + 1], d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.floor(d / step));
      for (let k = 0; k < n; k++) { const t = k / n; posts.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, rot: 0, s: S }); }
    }
    for (const lvl of [0.45, 0.85, 1.2]) {
      const pts = [];
      for (let i = 0; i < ring.length - 1; i++) { const [ax, az] = ring[i], [bx, bz] = ring[i + 1]; for (let k = 0; k < 8; k++) { const t = k / 8, x = ax + (bx - ax) * t, z = az + (bz - az) * t; pts.push(new THREE.Vector3(x, height(x, z) + lvl * S, z)); } }
      pts.push(pts[0].clone());
      wires.push(new THREE.BufferGeometry().setFromPoints(pts));
    }
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(1.1 * S, 1.1 * S), new THREE.MeshStandardMaterial({ map: T.sign, side: THREE.DoubleSide, roughness: 0.6 }));
    const [sx, sz] = ring[0]; sgn.position.set(sx, height(sx, sz) + 1.9 * S, sz); sgn.lookAt(0, sgn.position.y, 0); root.add(sgn);
  }
  inst(post, posts);
  wires.forEach((w) => root.add(new THREE.Line(w, new THREE.LineBasicMaterial({ color: 0x55504a }))));
  // a raised ribbon for the selected route, so it reads in 3D
  const ribbon = (ll, color, rad) => {
    if (ll.length < 2) return;
    const pts = []; const P2 = ll.map(P);
    for (let i = 0; i < P2.length - 1; i++) { const [ax, az] = P2[i], [bx, bz] = P2[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (H / 90))); for (let k = 0; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (Math.abs(x) <= H && Math.abs(z) <= H) pts.push(new THREE.Vector3(x, height(x, z) + rad * 1.2, z)); } }
    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(1500, pts.length * 2), rad, 8, false), new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.15 }));
    m.castShadow = true; root.add(m);
  };
  const rr = Math.max(0.6, S * 0.45);
  if (athSel) spec.athar.forEach((l) => ribbon(l, 0x1a73e8, rr));
  else spec.orig.forEach((l) => ribbon(l, 0xf2f2f2, rr * 0.8));
  // the vehicle marker (moved by setMarker)
  const car = new THREE.Mesh(vehicle().geo, vehicle().mat); car.scale.setScalar(S * 0.9); car.castShadow = true; car.visible = false; root.add(car); V.car = car;
  return root;
}

function setupRenderer(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256;
  const sg = sky.getContext('2d'), gr = sg.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#8fbbe0'); gr.addColorStop(0.62, '#d8e6ee'); gr.addColorStop(1, '#f1e4cc'); sg.fillStyle = gr; sg.fillRect(0, 0, 4, 256);
  const skyT = new THREE.CanvasTexture(sky); skyT.colorSpace = THREE.SRGBColorSpace; scene.background = skyT;
  scene.add(new THREE.HemisphereLight(0xdcecff, 0xc9a57a, 1.15));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun); scene.add(sun.target);
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 100000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = 1.38; controls.autoRotate = !RM; controls.autoRotateSpeed = 0.5;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  Object.assign(V, { renderer, scene, camera, controls, sun });
}
function frame() {
  if (!V.running) return;
  V.raf = requestAnimationFrame(frame);
  V.controls.update();
  V.renderer.render(V.scene, V.camera);
}
function resize() {
  if (!V.renderer || !V.el) return;
  const w = V.el.clientWidth || 360, h = V.el.clientHeight || 220;
  V.renderer.setSize(w, h, false); V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
}

const api = {
  mount(el) {
    if (!V.renderer) setupRenderer(el);
    if (V.el !== el) { V.el = el; el.innerHTML = ''; el.appendChild(V.renderer.domElement); const tag = document.createElement('div'); tag.className = 'v3tag'; el.appendChild(tag); V.tag = tag; new ResizeObserver(resize).observe(el); }
    resize();
    if (!V.running) { V.running = true; frame(); }
  },
  pause() { V.running = false; cancelAnimationFrame(V.raf); },
  resize,
  update(spec) {
    if (!V.renderer) return;
    const sig = JSON.stringify(spec);
    if (sig === V.sig) return;
    const sameView = V.spec && V.spec.center[0] === spec.center[0] && V.spec.center[1] === spec.center[1] && V.spec.half === spec.half;
    V.sig = sig; V.spec = spec;
    if (V.root) { V.scene.remove(V.root); V.root.traverse((o) => { if (o.geometry && !Object.values(MODELS).some((m) => m.geo === o.geometry || m.geo2 === o.geometry)) o.geometry.dispose(); if (o.material && o.material.map && o.material.map.isCanvasTexture && o.material.map.image && o.material.map.image.width === 2048) o.material.map.dispose(); }); }
    V.root = build(spec); V.scene.add(V.root);
    const H = spec.half;
    V.sun.position.set(-H * 0.9, H * 1.3, H * 0.6); V.sun.target.position.set(0, 0, 0);
    const sc = V.sun.shadow.camera; sc.left = sc.bottom = -H * 1.2; sc.right = sc.top = H * 1.2; sc.near = 1; sc.far = H * 5; sc.updateProjectionMatrix();
    V.scene.fog = new THREE.Fog(0xe9e1cf, H * 3.2, H * 7);
    V.controls.minDistance = H * 0.25; V.controls.maxDistance = H * 4;
    if (!sameView) { V.camera.position.set(H * 0.75, H * 0.72, H * 1.05); V.controls.target.set(0, 0, 0); V.controls.autoRotate = !RM; }
    V.controls.update();
    if (V.tag) {
      const k = spec.mode === 'walking';
      V.tag.innerHTML = `<span>${spec.title.replace(/[<>&]/g, '')}</span>` + (spec.habitat.length ? `<span><i style="background:#d6962a"></i>${k ? 'Test areas' : 'Habitat'}</span>` : '') + (spec.nogo.length ? '<span><i style="background:#7c3aed"></i>Fenced no-go</span>' : '') + (spec.dunes.length ? '<span><i style="background:#a5642a"></i>Dunes</span>' : '') + (spec.athar.length ? '<span><i style="background:#1a73e8"></i>Athar route</span>' : '');
    }
  },
  setMarker(ll, heading) {
    if (!V.car || !V.project) return;
    if (!ll) { V.car.visible = false; return; }
    const [x, z] = V.project(ll), H = V.spec ? V.spec.half : 1000;
    if (Math.abs(x) > H || Math.abs(z) > H) { V.car.visible = false; return; }
    V.car.visible = true; V.car.position.set(x, V.height(x, z), z); V.car.rotation.y = -((heading || 0) - 90) * Math.PI / 180;
  },
  // render one model on its own, for palette buttons, hover cards and the legend
  thumbnails(size = 160) {
    const out = {};
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1); r.setSize(size, size, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const T = textures();
    const shot = (key, make, cam, look, bg) => {
      const s = new THREE.Scene();
      s.background = new THREE.Color(bg || 0xf3e6cd);
      s.add(new THREE.HemisphereLight(0xe8f2ff, 0xb88c5a, 1.3));
      const d = new THREE.DirectionalLight(0xfff0d8, 2.6); d.position.set(-3, 6, 4); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); const sc = d.shadow.camera; sc.left = sc.bottom = -6; sc.right = sc.top = 6; s.add(d);
      const gnd = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.sand, roughness: 1 })); gnd.receiveShadow = true; s.add(gnd);
      make(s);
      const c = new THREE.PerspectiveCamera(34, 1, 0.05, 200); c.position.set(...cam); c.lookAt(...look);
      r.render(s, c); out[key] = r.domElement.toDataURL('image/png');
    };
    const add = (s, m, p = [0, 0, 0], sc = 1, ry = 0, g2) => { const o = new THREE.Mesh(g2 ? m.geo2 : m.geo, g2 ? m.mat2 : m.mat); o.position.set(...p); o.scale.setScalar(sc); o.rotation.y = ry; o.castShadow = true; s.add(o); return o; };
    shot('shrub', (s) => { add(s, shrub(2, 3), [0, 0, 0], 1.25); add(s, shrub(1, 5), [0.9, 0, -0.6], 0.8); }, [1.6, 1.4, 2.4], [0.3, 0.45, 0]);
    shot('habitat', (s) => { const gh = ghaf(); add(s, gh, [-1, 0, -2], 0.75); add(s, gh, [-1, 0, -2], 0.75, 0, true); add(s, shrub(2, 3), [0.9, 0, 0.6]); add(s, shrub(1, 5), [-0.6, 0, 1.0], 0.9); add(s, shrub(1, 7), [1.8, 0, -0.9], 0.8); }, [3.6, 3.0, 6.0], [0, 1.4, -0.4]);
    shot('fence', (s) => {
      const p = fencePost(); for (let i = -2; i <= 2; i++) add(s, p, [i * 1.1, 0, -i * 0.25]);
      for (const y of [0.45, 0.85, 1.2]) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2.2, y, 0.5), new THREE.Vector3(2.2, y, -0.5)]), new THREE.LineBasicMaterial({ color: 0x3a3530 })); s.add(l); }
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshStandardMaterial({ map: T.sign, side: THREE.DoubleSide })); sg.position.set(0, 1.0, 0.05); s.add(sg);
    }, [0.6, 1.3, 4.2], [0, 0.75, 0]);
    shot('dune', (s) => {
      const g = new THREE.PlaneGeometry(14, 14, 140, 140); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), u = x * 0.8 + z * 0.6, v = -x * 0.6 + z * 0.8; const hu = u + 1.2 - Math.abs(v) * 0.55, bu = u < 0 ? u / 3.2 : u / 1.1; const horn = 0.9 * Math.exp(-(hu * hu) / 1.2); const body = Math.exp(-(bu * bu) - (v / 2.6) * (v / 2.6)); p.setY(i, 2.6 * Math.max(body, horn * Math.exp(-(v / 3.8) * (v / 3.8)))); }
      g.computeVertexNormals();
      const rp = T.ripN.clone(); rp.needsUpdate = true; rp.wrapS = rp.wrapT = THREE.RepeatWrapping; rp.repeat.set(9, 9);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: T.sand, normalMap: rp, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 1, color: 0xf3d6a6 })); m.receiveShadow = m.castShadow = true; s.add(m);
    }, [-6.5, 4.0, -5.0], [0, 1.0, 0], 0xcfe0ee);
    shot('track', (s) => {
      for (const zz of [-0.55, 0.55]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb0875a, roughness: 1 })); t.position.set(0, 0.01, zz); t.rotation.y = 0.5; s.add(t); }
      add(s, shrub(1, 5), [1.5, 0, -1.6], 0.8); add(s, shrub(1, 7), [-1.8, 0, 1.6], 0.7);
    }, [0, 4.6, 4.2], [0, 0, 0]);
    shot('field', (s) => { const f = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.15, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff })); f.position.y = 0.02; s.add(f); add(s, shrub(1, 5), [0.4, 0, 0.2], 0.8); }, [0, 4.8, 3.6], [0, 0, 0]);
    r.dispose(); r.forceContextLoss();
    return out;
  },
};
A.view3d = api;
try { A.thumbs = api.thumbnails(); } catch (e) { console.warn('3D thumbnails unavailable:', e); A.thumbs = {}; }
document.dispatchEvent(new CustomEvent('athar:3d-ready'));
